import { z } from 'zod';
import type { SupabaseClient } from '@supabase/supabase-js';

import {
  SupabaseCardRepository,
  SupabaseMembershipRepository,
  SupabaseOrganizationRepository,
} from '@sellio/db/repositories';
import type { Database } from '@sellio/db/types';
import { isTrialExpired } from '@/lib/trial';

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

export type CardServiceErrorCode =
  | 'trial_expired'
  | 'plan_limit'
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

/** Merge superficial: manda `incoming`; las claves que no vienen se conservan. */
export function mergeDesign(
  stored: Record<string, unknown>,
  incoming: Record<string, unknown>,
): Record<string, unknown> {
  return { ...stored, ...incoming };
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

  if (isTrialExpired(org)) {
    return {
      ok: false,
      error: 'Tu prueba gratuita ha expirado. Actualiza tu plan para crear tarjetas.',
      code: 'trial_expired',
    };
  }

  const cardRepo = new SupabaseCardRepository();

  // Enforce card limits based on organization plan
  if (org.plan === 'free' || org.plan === 'basic') {
    const cards = await cardRepo.findByOrg(org.id, db);
    const limit = org.plan === 'free' ? 1 : 3;
    if (cards.length >= limit) {
      const base = `Has alcanzado el límite de ${limit} ${limit === 1 ? 'tarjeta' : 'tarjetas'} en el plan ${org.plan === 'free' ? 'Gratuito' : 'Basic'}.`;
      const tail =
        opts.surface === 'app'
          ? 'Mejora tu plan en la pestaña Plan.'
          : 'Por favor, actualiza tu plan en Facturación.';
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

  if (isTrialExpired(org)) {
    return {
      ok: false,
      error: 'Tu prueba gratuita ha expirado. Actualiza tu plan para editar tarjetas.',
      code: 'trial_expired',
    };
  }

  const { name, description, pointsPerCheckin, pointsForReward, rewardDescription, maxMembers, design } =
    parsed.data;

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
