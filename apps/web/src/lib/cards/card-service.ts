import { z } from 'zod';
import type { SupabaseClient } from '@supabase/supabase-js';

import {
  SupabaseCardRepository,
  SupabaseMembershipRepository,
  SupabaseOrganizationRepository,
} from '@sellio/db/repositories';
import type { Database } from '@sellio/db/types';
import type { Organization } from '@sellio/domain';
import { PLAN_LABEL, cardLimit } from '@/lib/plans';
import { getEffectiveTier } from '@/lib/trial';

import { findLockedDesignOption, planNameForTier } from './design-gate';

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
});

export type CardInput = z.infer<typeof cardInputSchema>;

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

  const locked = lockedDesignFailure(org, parsed.data.design, null);
  if (locked) return locked;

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

  const { name, description, pointsPerCheckin, pointsForReward, rewardDescription, maxMembers, design } =
    parsed.data;

  try {
    const card = await cardRepo.create(
      {
        orgId: org.id,
        name,
        description: description ?? null,
        pointsPerCheckin,
        pointsForReward,
        rewardDescription,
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

  const { name, description, pointsPerCheckin, pointsForReward, rewardDescription, maxMembers, design } =
    parsed.data;

  // El tipo (sellos o puntos) se fija al crear la tarjeta: los sellos y puntos
  // ya ganados no tendrían sentido con el otro tipo.
  const storedType = card.design.cardType === 'points' ? 'points' : 'stamps';
  if (design && 'cardType' in design && design.cardType !== storedType) {
    return {
      ok: false,
      error: 'El tipo de tarjeta no se puede cambiar después de crearla.',
      field: 'cardType',
      code: 'invalid_input',
    };
  }

  const locked = lockedDesignFailure(org, design, card.design);
  if (locked) return locked;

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

  const incoming = design ?? {};
  try {
    await cardRepo.update(
      cardId,
      {
        name,
        description: description ?? null,
        pointsPerCheckin,
        pointsForReward,
        rewardDescription,
        maxMembers: maxMembers ?? null,
        design: opts.mergeDesign ? mergeDesign(card.design, incoming) : incoming,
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
): Promise<{ ok: true } | { ok: false; code: 'not_found' }> {
  const cardRepo = new SupabaseCardRepository();
  const card = await cardRepo.findById(cardId, db);
  if (!card || card.orgId !== orgId) return { ok: false, code: 'not_found' };
  await cardRepo.delete(cardId, db);
  return { ok: true };
}
