import { z } from 'zod';
import type { SupabaseClient } from '@supabase/supabase-js';

import {
  SupabaseCardRepository,
  SupabaseMembershipRepository,
  SupabaseOrganizationRepository,
} from '@sellio/db/repositories';
import type { Database } from '@sellio/db/types';
import { MAX_EXTRA_REWARDS } from '@sellio/domain';
import type { Organization } from '@sellio/domain';
import { isAllowedLogoUrl } from '@sellio/wallet-render';
import { PLAN_LABEL, cardLimit } from '@/lib/plans';
import { getEffectiveTier } from '@/lib/trial';

import { findLockedDesignOption, planNameForTier } from './design-gate';
import { CARD_ASSETS_BUCKET } from './stamp-image';

export const cardInputSchema = z.object({
  name: z.string().min(1, 'El nombre es obligatorio').max(60, 'Máximo 60 caracteres'),
  description: z.string().max(200).nullish(),
  pointsPerCheckin: z.coerce
    .number()
    .int()
    .min(1, 'Mínimo 1 punto por visita'),
  pointsForReward: z.coerce
    .number()
    .int()
    .min(1, 'Mínimo 1 punto para recompensa'),
  rewardDescription: z.string().min(1, 'La descripción de la recompensa es obligatoria'),
  maxMembers: z
    .union([z.string(), z.number(), z.null()])
    .optional()
    .transform((val) => {
      if (val === undefined || val === null || val === '') return null;
      return typeof val === 'number' ? val : parseInt(val, 10);
    })
    .pipe(z.number().int().positive().nullable()),
  design: z.record(z.unknown()).optional(),
  /**
   * Premios además del base, cada uno más caro que el anterior. Sin el campo
   * (p. ej. la app de iPhone) se conservan los que ya tenía la tarjeta.
   */
  rewardTiers: z
    .array(
      z.object({
        points: z.coerce.number().int('Los puntos del premio deben ser un número entero').positive('Los puntos del premio deben ser mayores que 0'),
        description: z.string().trim().min(1, 'Escribe qué se lleva en cada premio').max(80, 'Máximo 80 caracteres por premio'),
      }),
    )
    .max(MAX_EXTRA_REWARDS, `Máximo ${MAX_EXTRA_REWARDS} premios adicionales`)
    .optional(),
}).superRefine((card, ctx) => {
  if (!card.rewardTiers) return;
  const seen = new Set([card.pointsForReward]);
  for (const t of card.rewardTiers) {
    if (t.points <= card.pointsForReward) {
      ctx.addIssue({ code: 'custom', path: ['rewardTiers'], message: 'Cada premio adicional debe costar más que el premio principal' });
      return;
    }
    if (seen.has(t.points)) {
      ctx.addIssue({ code: 'custom', path: ['rewardTiers'], message: 'Dos premios no pueden costar lo mismo' });
      return;
    }
    seen.add(t.points);
  }
});

export type CardInput = z.infer<typeof cardInputSchema>;

/** Solo las tarjetas de puntos tienen premios por nivel (sin cardType, es de sellos). */
function tiersForType(
  design: Record<string, unknown> | undefined,
  tiers: { points: number; description: string }[] | undefined,
) {
  if (!tiers) return undefined;
  if (design?.cardType !== 'points') return [];
  return [...tiers].sort((x, y) => x.points - y.points);
}

/**
 * `trial_expired` ya no se emite (la prueba vencida no bloquea); se deja en la
 * unión por compatibilidad con clientes que todavía lo manejan.
 */
export type CardServiceErrorCode =
  | 'trial_expired'
  | 'plan_limit'
  | 'locked_option'
  | 'invalid_input'
  | 'not_found'
  | 'server_error';

export type CardActionResult =
  | { ok: true }
  | { ok: false; error: string; field?: string; code?: CardServiceErrorCode };

export type CreateCardResult =
  | { ok: true; cardId: string }
  | { ok: false; error: string; field?: string; code?: CardServiceErrorCode };

type Surface = 'web' | 'app';

/**
 * Merge superficial: manda `incoming`; las claves que no vienen se conservan y
 * las que vienen en `null` se borran (así la app quita, p. ej., un color propio).
 */
export function mergeDesign(
  stored: Record<string, unknown>,
  incoming: Record<string, unknown>,
): Record<string, unknown> {
  const merged: Record<string, unknown> = { ...stored, ...incoming };
  for (const [key, value] of Object.entries(incoming)) {
    if (value === null) delete merged[key];
  }
  return merged;
}

/**
 * Regla única de planes para el diseño (web y app): el tier efectivo
 * (`getEffectiveTier`: Elite en la prueba, el del plan después) y solo las
 * claves que cambian respecto a lo guardado.
 */
export function lockedDesignFailure(
  org: Pick<Organization, 'plan' | 'trialEndsAt'>,
  design: Record<string, unknown> | undefined,
  previous: Record<string, unknown> | null,
): { ok: false; error: string; field: string; code: 'locked_option' } | null {
  if (!design) return null;
  const locked = findLockedDesignOption(design, previous, getEffectiveTier(org as Organization));
  if (!locked) return null;
  return {
    ok: false,
    error: `«${locked.label}» es del plan ${planNameForTier(locked.tier)}.`,
    field: 'design',
    code: 'locked_option',
  };
}

export const STAMPS_MIN = 2;
export const STAMPS_MAX = 20;
export const STAMPS_RANGE_ERROR = `La tarjeta puede tener de ${STAMPS_MIN} a ${STAMPS_MAX} sellos.`;

/** Tipo de la tarjeta según el diseño: sin `cardType` es de sellos (como el resto del sistema). */
export function cardTypeOf(design: Record<string, unknown> | null | undefined): 'stamps' | 'points' {
  return design?.cardType === 'points' ? 'points' : 'stamps';
}

/**
 * Regla única de las tarjetas de sellos (web, app y onboarding): de 2 a 20
 * sellos. Al editar solo se aplica si la meta cambia.
 */
export function stampsRangeFailure(
  cardType: 'stamps' | 'points',
  pointsForReward: number,
): { ok: false; error: string; field: 'pointsForReward'; code: 'invalid_input' } | null {
  if (cardType !== 'stamps') return null;
  if (pointsForReward >= STAMPS_MIN && pointsForReward <= STAMPS_MAX) return null;
  return { ok: false, error: STAMPS_RANGE_ERROR, field: 'pointsForReward', code: 'invalid_input' };
}

/**
 * El sello propio solo puede ser una imagen subida por este negocio (Storage del
 * proyecto, `card-assets/<org.id>/`). Se revisa solo si cambia: lo ya guardado
 * sigue valiendo, y `null` lo quita.
 */
export function customStampUrlFailure(
  orgId: string,
  design: Record<string, unknown> | undefined,
  previous: Record<string, unknown> | null,
): { ok: false; error: string; field: 'design'; code: 'invalid_input' } | null {
  if (!design || !('customStampUrl' in design)) return null;
  const value = design.customStampUrl;
  if (value === null || value === undefined || value === previous?.customStampUrl) return null;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const prefix = `/storage/v1/object/public/${CARD_ASSETS_BUCKET}/${orgId}/`;
  if (typeof value === 'string' && isAllowedLogoUrl(value, supabaseUrl) && new URL(value).pathname.startsWith(prefix)) {
    return null;
  }
  return { ok: false, error: 'La imagen del sello no es válida. Vuelve a subirla.', field: 'design', code: 'invalid_input' };
}

function invalid(error: z.ZodError): { ok: false; error: string; field: string; code: 'invalid_input' } {
  const first = error.errors[0];
  return {
    ok: false,
    error: first?.message ?? 'Datos inválidos',
    field: String(first?.path[0] ?? ''),
    code: 'invalid_input',
  };
}

export async function createCardForUser(
  db: SupabaseClient<Database>,
  userId: string,
  input: unknown,
  opts: { surface: Surface },
): Promise<CreateCardResult> {
  const parsed = cardInputSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);

  const org = await new SupabaseOrganizationRepository().findManagedBy(userId, db);
  if (!org) return { ok: false, error: 'Organización no encontrada.', code: 'not_found' };

  const cardType = cardTypeOf(parsed.data.design);
  const outOfRange = stampsRangeFailure(cardType, parsed.data.pointsForReward);
  if (outOfRange) return outOfRange;

  const locked = lockedDesignFailure(org, parsed.data.design, null);
  if (locked) return locked;
  const badStamp = customStampUrlFailure(org.id, parsed.data.design, null);
  if (badStamp) return badStamp;

  const cardRepo = new SupabaseCardRepository();

  // Límite de tarjetas por plan (no por tier: la prueba Elite sigue con 1).
  const limit = cardLimit(org.plan);
  if (limit !== null) {
    const cards = await cardRepo.findByOrg(org.id, db);
    if (cards.length >= limit) {
      const base = `Has alcanzado el límite de ${limit} ${limit === 1 ? 'tarjeta' : 'tarjetas'} del plan ${PLAN_LABEL[org.plan]}.`;
      const tail = opts.surface === 'app' ? 'Mejora tu plan en la pestaña Plan.' : 'Mejora tu plan en Facturación.';
      return { ok: false, error: `${base} ${tail}`, code: 'plan_limit' };
    }
  }

  const { name, description, pointsForReward, rewardDescription, rewardTiers, maxMembers, design } = parsed.data;
  // En sellos cada visita es un sello, lo mande quien lo mande.
  const pointsPerCheckin = cardType === 'stamps' ? 1 : parsed.data.pointsPerCheckin;

  try {
    const card = await cardRepo.create(
      {
        orgId: org.id,
        name,
        description: description ?? null,
        pointsPerCheckin,
        pointsForReward,
        rewardDescription,
        rewardTiers: tiersForType(design, rewardTiers) ?? [],
        maxMembers: maxMembers ?? null,
        design: { primaryColor: org.primaryColor, ...(design ?? {}) },
      },
      db,
    );

    // Track onboarding completion on first card creation
    const existingCards = await cardRepo.findByOrg(org.id, db);
    if (existingCards.length === 1) {
      await db
        .from('organizations')
        .update({ onboarding_completed_at: new Date().toISOString() })
        .eq('id', org.id)
        .is('onboarding_completed_at', null);
    }

    return { ok: true, cardId: card.id };
  } catch (err) {
    console.error('[createCardForUser]', err);
    return { ok: false, error: 'Error al crear la tarjeta. Intenta de nuevo.', code: 'server_error' };
  }
}

export async function updateCardForUser(
  db: SupabaseClient<Database>,
  userId: string,
  cardId: string,
  input: unknown,
  opts: { mergeDesign: boolean; surface: Surface },
): Promise<CardActionResult> {
  const parsed = cardInputSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);

  const cardRepo = new SupabaseCardRepository();
  const card = await cardRepo.findById(cardId, db);
  if (!card) return { ok: false, error: 'Tarjeta no encontrada.', code: 'not_found' };

  const org = await new SupabaseOrganizationRepository().findManagedBy(userId, db);
  if (!org || card.orgId !== org.id) return { ok: false, error: 'Sin permisos.', code: 'not_found' };

  const { name, description, pointsForReward, rewardDescription, rewardTiers, maxMembers, design } = parsed.data;

  // El tipo (sellos o puntos) se fija al crear la tarjeta: los sellos y puntos
  // ya ganados no tendrían sentido con el otro tipo.
  const storedType = cardTypeOf(card.design);
  if (design && 'cardType' in design && design.cardType !== storedType) {
    return {
      ok: false,
      error: 'El tipo de tarjeta no se puede cambiar después de crearla.',
      field: 'cardType',
      code: 'invalid_input',
    };
  }

  // La meta solo se valida si cambia: una tarjeta antigua fuera de rango se sigue pudiendo editar.
  if (pointsForReward !== card.pointsForReward) {
    const outOfRange = stampsRangeFailure(storedType, pointsForReward);
    if (outOfRange) return outOfRange;
  }
  const pointsPerCheckin = storedType === 'stamps' ? 1 : parsed.data.pointsPerCheckin;

  const locked = lockedDesignFailure(org, design, card.design);
  if (locked) return locked;
  const badStamp = customStampUrlFailure(org.id, design, card.design);
  if (badStamp) return badStamp;

  // Block changing stamp/points goal if card already has active members
  if (pointsForReward !== card.pointsForReward) {
    const activeCount = await new SupabaseMembershipRepository().countByCard(cardId, db);
    if (activeCount > 0) {
      return {
        ok: false,
        error: 'No puedes cambiar el número de sellos mientras la tarjeta tenga usuarios activos.',
        field: 'pointsForReward',
        code: 'invalid_input',
      };
    }
  }

  // Sin premios en el pedido (la app de iPhone) se conservan los guardados:
  // la meta nueva no puede quedar igual o por encima de alguno de ellos.
  if (!rewardTiers && (card.rewardTiers ?? []).some((t) => t.points <= pointsForReward)) {
    return {
      ok: false,
      error: 'La meta debe costar menos que los premios adicionales. Cámbialos desde el panel web.',
      field: 'pointsForReward',
      code: 'invalid_input',
    };
  }

  const incoming = design ?? {};
  const savedDesign = opts.mergeDesign ? mergeDesign(card.design, incoming) : incoming;
  const tiers = tiersForType(savedDesign, rewardTiers);
  try {
    await cardRepo.update(
      cardId,
      {
        name,
        description: description ?? null,
        pointsPerCheckin,
        pointsForReward,
        rewardDescription,
        ...(tiers ? { rewardTiers: tiers } : {}),
        maxMembers: maxMembers ?? null,
        design: savedDesign,
      },
      db,
    );
  } catch (err) {
    console.error('[updateCardForUser]', err);
    return { ok: false, error: 'Error al guardar los cambios. Intenta de nuevo.', code: 'server_error' };
  }

  return { ok: true };
}

/**
 * Borra la tarjeta del negocio: igual que en la web, si ya tuvo clientes se
 * desactiva para conservar el historial; si no, se borra del todo.
 */
export async function deleteCardOfOrg(
  db: SupabaseClient<Database>,
  orgId: string,
  cardId: string,
): Promise<{ ok: true; result: 'deleted' | 'deactivated' } | { ok: false; code: 'not_found' }> {
  const cardRepo = new SupabaseCardRepository();
  const card = await cardRepo.findById(cardId, db);
  if (!card || card.orgId !== orgId) return { ok: false, code: 'not_found' };
  return { ok: true, result: await cardRepo.delete(cardId, db) };
}
