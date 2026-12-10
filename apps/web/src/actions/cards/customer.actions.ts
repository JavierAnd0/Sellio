'use server';

import { after } from 'next/server';
import { z } from 'zod';

import { notifyAppleWalletPassUpdated } from '@sellio/db/apple-wallet';
import { updateGoogleWalletPass } from '@sellio/db/google-wallet';
import { createAdminClient } from '@sellio/db/admin';
import { createClient } from '@sellio/db/server';
import {
  DuplicatePointTransactionError,
  InsufficientPointsError,
  SupabaseCardRepository,
  SupabaseCustomerRepository,
  SupabaseMembershipRepository,
  SupabaseOrganizationRepository,
} from '@sellio/db/repositories';
import { rewardTiers, type Membership } from '@sellio/domain';

import { PLAN_CUSTOMER_LIMIT, PLAN_LABEL, maxCustomersForEnrollment, type PlanId } from '@/lib/plans';

const PHONE_RE = /^\+?[0-9\s\-().]{7,20}$/;

const n = (value: number) => value.toLocaleString('es-CO');

/** Error del panel cuando el negocio llegó al corte duro de clientes. */
function customerCapError(plan: PlanId): string {
  const limit = PLAN_CUSTOMER_LIMIT[plan] ?? 0;
  return `Llegaste al tope de ${n(limit)} clientes del plan ${PLAN_LABEL[plan]}. Mejora tu plan para inscribir clientes nuevos.`;
}

const addCustomerSchema = z.object({
  phone: z
    .string()
    .min(7, 'Teléfono inválido')
    .max(20, 'Teléfono inválido')
    .regex(PHONE_RE, 'Teléfono inválido — solo dígitos, espacios, +, - y paréntesis'),
  name: z.string().max(100).optional(),
});

export type AddCustomerResult =
  | { ok: true; membership: Membership }
  | { ok: false; error: string; field?: string };

export type PointsResult =
  | { ok: true; newPoints: number; txId: string }
  | {
      ok: false;
      error: string;
      /** Reintentar puede arreglarlo (red, error temporal). */
      retryable: boolean;
      /** La sesión expiró: hay que volver a iniciar sesión. */
      needsLogin?: boolean;
    };

/** @deprecated alias; usa PointsResult. */
export type AddPointsResult = PointsResult;

/** Ventana en la que se puede deshacer una suma manual. */
const UNDO_WINDOW_MS = 10 * 60_000;

/** Tope de una suma: la caja deja escribir otra cantidad y evita un cero de más. */
const MAX_ADD_POINTS = 10_000;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const fail = (error: string, retryable = false, needsLogin = false): PointsResult => ({
  ok: false,
  error,
  retryable,
  ...(needsLogin ? { needsLogin } : {}),
});

/**
 * Comprueba la sesión y que la membresía es de una tarjeta del negocio del
 * usuario, con cualquier rol (dueño, admin o cajero). Las lecturas van con el
 * cliente de sesión (RLS); las escrituras de puntos, con el de servicio,
 * porque `memberships` no tiene política de UPDATE.
 */
async function authorizeMembership(membershipId: string) {
  const db = await createClient();
  const {
    data: { user },
  } = await db.auth.getUser();
  if (!user) return { ok: false, result: fail('Tu sesión expiró.', false, true) } as const;

  const member = await new SupabaseOrganizationRepository().findForMember(user.id);
  if (!member) return { ok: false, result: fail('No encontramos tu negocio.') } as const;

  const { data: membershipRow } = await db
    .from('memberships')
    .select('card_id, slug')
    .eq('id', membershipId)
    .maybeSingle();
  if (!membershipRow) return { ok: false, result: fail('No encontramos a este cliente.') } as const;

  const card = await new SupabaseCardRepository().findById(membershipRow.card_id);
  if (!card || card.orgId !== member.org.id) {
    return { ok: false, result: fail('Este cliente no es de tu negocio.') } as const;
  }

  return {
    ok: true,
    db,
    writer: createAdminClient(),
    user,
    role: member.role,
    card,
    slug: membershipRow.slug,
  } as const;
}

/**
 * Un reintento con la misma clave que ya se registró no es un error: es el
 * mismo movimiento. Devuelve su resultado (saldo actual) para que el cliente
 * lo trate como éxito.
 */
async function alreadyRecorded(
  auth: Extract<Awaited<ReturnType<typeof authorizeMembership>>, { ok: true }>,
  membershipId: string,
  idempotencyKey: string,
): Promise<PointsResult> {
  const [{ data: tx }, { data: m }] = await Promise.all([
    auth.writer.from('point_transactions').select('id').eq('idempotency_key', idempotencyKey).maybeSingle(),
    auth.writer.from('memberships').select('points').eq('id', membershipId).single(),
  ]);
  if (!tx || !m) return fail('No pudimos confirmar el movimiento. Recarga la página.');
  return { ok: true, txId: tx.id, newPoints: m.points };
}

/** Refresca los pases de Wallet tras mover puntos. Nunca lanza. */
function syncWallets(slug: string | null, newPoints: number, pointsForReward: number) {
  if (!slug) return;
  updateGoogleWalletPass(slug, newPoints, pointsForReward).catch(() => {});
  after(() =>
    notifyAppleWalletPassUpdated(slug).catch((err) => {
      console.warn('[points] Apple Wallet push failed', { membershipSlug: slug, err });
    }),
  );
}

/**
 * Suma puntos. `requestId` lo genera el cliente una vez por toque y lo
 * reutiliza al reintentar: si la primera llamada sí llegó, no se suma dos veces.
 */
export async function addPointsAction(
  membershipId: string,
  points: number,
  requestId: string,
): Promise<PointsResult> {
  if (!Number.isInteger(points) || points <= 0 || points > MAX_ADD_POINTS) return fail('Cantidad de puntos inválida.');
  if (!UUID_RE.test(requestId)) return fail('Solicitud inválida.');

  const auth = await authorizeMembership(membershipId);
  if (!auth.ok) return auth.result;

  const key = `earn:${requestId}`;
  try {
    const { txId, newPoints } = await new SupabaseMembershipRepository().recordPointTransaction(
      membershipId,
      { type: 'earn', points, source: 'manual', createdBy: auth.user.id, idempotencyKey: key },
      auth.writer,
    );
    syncWallets(auth.slug, newPoints, auth.card.pointsForReward);
    return { ok: true, newPoints, txId };
  } catch (err) {
    if (err instanceof DuplicatePointTransactionError) return alreadyRecorded(auth, membershipId, key);
    console.error('[addPointsAction]', err);
    return fail('No pudimos sumar los puntos.', true);
  }
}

/**
 * Deshace una suma manual o un canje recientes con un movimiento 'adjust' de
 * signo contrario (el ledger es append-only). Al deshacer un canje también se
 * borra su fila de `redemptions`, para que no cuente en la analítica. Puede quien la hizo, o el dueño/admin; dentro de
 * UNDO_WINDOW_MS y una sola vez.
 */
export async function undoPointsAction(membershipId: string, txId: string): Promise<PointsResult> {
  if (!UUID_RE.test(txId)) return fail('Solicitud inválida.');

  const auth = await authorizeMembership(membershipId);
  if (!auth.ok) return auth.result;

  const { data: tx } = await auth.writer
    .from('point_transactions')
    .select('id, membership_id, type, source, points, created_by, created_at')
    .eq('id', txId)
    .maybeSingle();

  const mayUndo = tx && (tx.created_by === auth.user.id || auth.role === 'owner' || auth.role === 'admin');
  const undoable =
    tx &&
    mayUndo &&
    tx.membership_id === membershipId &&
    (tx.type === 'earn' || tx.type === 'redeem') &&
    tx.source === 'manual' &&
    Date.now() - new Date(tx.created_at).getTime() <= UNDO_WINDOW_MS;
  const isRedeem = tx?.type === 'redeem';
  if (!undoable) return fail(isRedeem ? 'Ya no se puede deshacer este canje.' : 'Ya no se puede deshacer esta suma.');

  const key = `undo:${tx.id}`;
  try {
    const { txId: adjustId, newPoints } = await new SupabaseMembershipRepository().recordPointTransaction(
      membershipId,
      {
        type: 'adjust',
        points: -tx.points,
        source: 'manual',
        createdBy: auth.user.id,
        idempotencyKey: key,
        metadata: { undo_of: tx.id },
      },
      auth.writer,
    );
    if (isRedeem) {
      const { error } = await auth.writer.from('redemptions').delete().eq('point_tx_id', tx.id);
      // Los puntos ya volvieron en el ledger: registrar y seguir.
      if (error) console.error('[undoPointsAction] redemption delete failed', error);
    }
    syncWallets(auth.slug, newPoints, auth.card.pointsForReward);
    return { ok: true, newPoints, txId: adjustId };
  } catch (err) {
    if (err instanceof DuplicatePointTransactionError) return alreadyRecorded(auth, membershipId, key);
    if (err instanceof InsufficientPointsError) return fail('No se puede deshacer: el cliente ya usó esos puntos.');
    console.error('[undoPointsAction]', err);
    return fail(isRedeem ? 'No pudimos deshacer el canje.' : 'No pudimos deshacer la suma.', true);
  }
}

/**
 * Canjea un premio: descuenta su costo y deja constancia en `redemptions`.
 * `tierPoints` dice cuál de los premios de la tarjeta (sin él, el base).
 * `requestId` se crea al abrir la confirmación y se reutiliza al reintentar,
 * así un doble toque o un reintento nunca canjea dos veces.
 */
export async function redeemRewardAction(
  membershipId: string,
  requestId: string,
  tierPoints?: number,
): Promise<PointsResult> {
  if (!UUID_RE.test(requestId)) return fail('Solicitud inválida.');

  const auth = await authorizeMembership(membershipId);
  if (!auth.ok) return auth.result;

  const tiers = rewardTiers(auth.card);
  const tier = tierPoints === undefined ? tiers[0] : tiers.find((t) => t.points === tierPoints);
  if (!tier) return fail('Ese premio ya no existe en la tarjeta. Recarga la página.');
  const cost = tier.points;
  const key = `redeem:${requestId}`;
  try {
    const { txId, newPoints } = await new SupabaseMembershipRepository().recordPointTransaction(
      membershipId,
      {
        type: 'redeem',
        points: -cost,
        source: 'manual',
        createdBy: auth.user.id,
        idempotencyKey: key,
        metadata: { reward: tier.description },
      },
      auth.writer,
    );

    const { error: redemptionError } = await auth.writer.from('redemptions').insert({
      membership_id: membershipId,
      point_tx_id: txId,
      points_used: cost,
      reward_snapshot: { description: tier.description, points: cost },
      redeemed_by: auth.user.id,
    });
    // Los puntos ya se descontaron en el ledger: registrar y seguir.
    if (redemptionError) console.error('[redeemRewardAction] redemption row failed', redemptionError);

    syncWallets(auth.slug, newPoints, auth.card.pointsForReward);
    return { ok: true, newPoints, txId };
  } catch (err) {
    if (err instanceof DuplicatePointTransactionError) return alreadyRecorded(auth, membershipId, key);
    if (err instanceof InsufficientPointsError) {
      return fail(`Le faltan ${cost - err.currentPoints} puntos para canjear.`);
    }
    console.error('[redeemRewardAction]', err);
    return fail('No pudimos registrar el canje.', true);
  }
}

export async function addCustomerAction(
  cardId: string,
  formData: FormData,
): Promise<AddCustomerResult> {
  const parsed = addCustomerSchema.safeParse({
    phone: formData.get('phone'),
    name: formData.get('name') || undefined,
  });

  if (!parsed.success) {
    const first = parsed.error.errors[0];
    return {
      ok: false,
      error: first?.message ?? 'Datos inválidos',
      field: String(first?.path[0] ?? ''),
    };
  }

  const db = await createClient();
  const {
    data: { user },
  } = await db.auth.getUser();

  if (!user) return { ok: false, error: 'Sesión expirada. Vuelve a iniciar sesión.' };

  const org = await new SupabaseOrganizationRepository().findManagedBy(user.id);
  if (!org) return { ok: false, error: 'Organización no encontrada.' };

  const card = await new SupabaseCardRepository().findById(cardId);
  if (!card || card.orgId !== org.id) return { ok: false, error: 'Tarjeta no encontrada.' };

  const { phone, name } = parsed.data;

  try {
    const customerRepo = new SupabaseCustomerRepository();
    const membershipRepo = new SupabaseMembershipRepository();

    // Alta con la RPC (service role, ya autorizado arriba): busca por teléfono
    // normalizado, aplica el tope solo a clientes nuevos, con lock por negocio,
    // y crea la membresía de esta tarjeta en la misma transacción.
    const enrolled = await customerRepo.enroll(
      { orgId: org.id, phone, name: name ?? null },
      { maxCustomers: maxCustomersForEnrollment(org.plan) },
      createAdminClient(),
      { cardId },
    );
    if (enrolled.status === 'cap' || enrolled.status === 'throttled' || enrolled.status === 'verify') {
      return { ok: false, error: customerCapError(org.plan) };
    }

    const membership = await membershipRepo.findByCardAndCustomer(cardId, enrolled.customerId);
    if (!membership) throw new Error('membership missing after enroll');
    return { ok: true, membership };
  } catch (err) {
    console.error('[addCustomerAction]', err);
    return { ok: false, error: 'Error al agregar el cliente. Intenta de nuevo.' };
  }
}

export interface ImportActionResult {
  ok: boolean;
  imported: number;
  skipped: number;
  /** Clientes nuevos que no entraron por el tope del plan. */
  overCap?: number;
  error?: string;
}

export async function importCustomersAction(
  cardId: string,
  customersList: { name: string; phone: string }[],
): Promise<ImportActionResult> {
  try {
    const db = await createClient();
    const {
      data: { user },
    } = await db.auth.getUser();

    if (!user) {
      return { ok: false, imported: 0, skipped: 0, error: 'Sesión expirada. Vuelve a iniciar sesión.' };
    }

    const org = await new SupabaseOrganizationRepository().findManagedBy(user.id);
    if (!org) {
      return { ok: false, imported: 0, skipped: 0, error: 'Organización no encontrada.' };
    }

    const card = await new SupabaseCardRepository().findById(cardId);
    if (!card || card.orgId !== org.id) {
      return { ok: false, imported: 0, skipped: 0, error: 'Tarjeta no encontrada.' };
    }

    const customerRepo = new SupabaseCustomerRepository();

    // La importación llena hasta el tope del plan (no usa el margen, que es
    // para quien se inscribe en el local) y reporta cuántos quedaron fuera.
    // Cada alta pasa por la RPC, que cuenta e inserta de forma atómica, con la
    // membresía de esta tarjeta en la misma transacción: una fila nunca deja un
    // cliente creado sin tarjeta.
    const limit = PLAN_CUSTOMER_LIMIT[org.plan];
    const admin = createAdminClient();

    let imported = 0;
    let skipped = 0;
    let overCap = 0;

    for (const c of customersList) {
      const phone = c.phone.trim();
      const name = c.name.trim();

      if (!phone || !PHONE_RE.test(phone)) {
        skipped++;
        continue;
      }

      try {
        const enrolled = await customerRepo.enroll(
          { orgId: org.id, phone, name: name || null },
          { maxCustomers: limit },
          admin,
          { cardId },
        );
        if (enrolled.status === 'cap' || enrolled.status === 'throttled' || enrolled.status === 'verify') {
          overCap++;
          continue;
        }

        imported++;
      } catch (err) {
        console.error('[importCustomersAction] Error upserting customer during import:', c, err);
        skipped++;
      }
    }

    if (overCap > 0) {
      const plural = overCap === 1 ? 'cliente quedó' : 'clientes quedaron';
      return {
        ok: true,
        imported,
        skipped,
        overCap,
        error: `${n(overCap)} ${plural} fuera por el tope de ${n(limit ?? 0)} clientes del plan ${PLAN_LABEL[org.plan]}. Mejora tu plan para importarlos.`,
      };
    }
    return { ok: true, imported, skipped, overCap };
  } catch (err: any) {
    console.error('[importCustomersAction] Fatal error:', err);
    return { ok: false, imported: 0, skipped: 0, error: err?.message || 'Error interno del servidor al importar.' };
  }
}

export type DeleteCustomerActionResult =
  | { ok: true; outcome: 'deleted' | 'anonymized' }
  | { ok: false; error: string; needsLogin?: boolean };

/**
 * Borra un cliente del negocio (de todas sus tarjetas) y libera su cupo del
 * plan. Solo dueño o admin; la RPC `delete_customer` lo vuelve a comprobar con
 * la sesión. Si el cliente tiene movimientos de puntos, el ledger no se toca:
 * el cliente queda anónimo y fuera del conteo.
 */
export async function deleteCustomerAction(customerId: string): Promise<DeleteCustomerActionResult> {
  if (!UUID_RE.test(customerId)) return { ok: false, error: 'Solicitud inválida.' };

  const db = await createClient();
  const {
    data: { user },
  } = await db.auth.getUser();
  if (!user) return { ok: false, error: 'Tu sesión expiró.', needsLogin: true };

  const org = await new SupabaseOrganizationRepository().findManagedBy(user.id);
  if (!org) return { ok: false, error: 'Solo el dueño o un administrador puede borrar clientes.' };

  try {
    const outcome = await new SupabaseCustomerRepository().delete(customerId, db);
    return { ok: true, outcome };
  } catch (err) {
    console.error('[deleteCustomerAction]', err);
    return { ok: false, error: 'No pudimos borrar al cliente. Intenta de nuevo.' };
  }
}
