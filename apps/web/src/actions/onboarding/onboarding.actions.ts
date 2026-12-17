'use server';

import { redirect } from 'next/navigation';

import { createClient } from '@sellio/db/server';
import { SupabaseCardRepository, SupabaseOrganizationRepository } from '@sellio/db/repositories';
import { deriveSlug } from '@sellio/domain';

import { parseFirstCard, type FirstCardInput } from '@/lib/onboarding/first-card';
import { trialEndDate } from '@/lib/trial';

export type OnboardingActionResult =
  | { ok: true }
  | { ok: false; error: string };

export type CreateFirstCardResult =
  | { ok: true; cardId: string }
  | { ok: false; error: string };

function getErrorCode(error: unknown): string | undefined {
  if (error && typeof error === 'object' && 'code' in error) {
    const value = (error as { code?: unknown }).code;
    if (typeof value === 'string') return value;
  }
  return undefined;
}

/**
 * Updates the organization name during onboarding.
 */
export async function updateBusinessAction(
  businessName: string,
): Promise<OnboardingActionResult> {
  const db = await createClient();
  const {
    data: { user },
  } = await db.auth.getUser();

  if (!user) return { ok: false, error: 'Sesión expirada. Vuelve a iniciar sesión.' };

  const orgRepo = new SupabaseOrganizationRepository();
  const org = await orgRepo.findByOwner(user.id);

  if (!org) return { ok: false, error: 'Organización no encontrada.' };

  const trimmed = businessName.trim();
  if (!trimmed || trimmed.length < 2) {
    return { ok: false, error: 'El nombre debe tener al menos 2 caracteres.' };
  }

  try {
    await orgRepo.update(org.id, { name: trimmed });
    return { ok: true };
  } catch {
    return { ok: false, error: 'Error al actualizar el negocio. Intenta de nuevo.' };
  }
}

/**
 * Creates the first loyalty card during onboarding.
 */
export async function createFirstCardAction(input: FirstCardInput): Promise<CreateFirstCardResult> {
  const first = parseFirstCard(input);
  if (!first.ok) return { ok: false, error: first.error };

  const db = await createClient();
  const {
    data: { user },
  } = await db.auth.getUser();

  if (!user) return { ok: false, error: 'Sesión expirada. Vuelve a iniciar sesión.' };

  const orgRepo = new SupabaseOrganizationRepository();
  let org = await orgRepo.findByOwner(user.id);

  // Orgs creadas sin prueba (registros anteriores o por trigger) la reciben aquí.
  // Si el registro ya la fijó (web o app), no se toca: nunca se extiende.
  if (org && !org.trialEndsAt && org.plan === 'free') {
    const trialEndsAt = trialEndDate();
    await db.from('organizations').update({ trial_ends_at: trialEndsAt.toISOString() }).eq('id', org.id);
    org = { ...org, trialEndsAt };
  }

  // Org creation can silently fail during registration (slug collision edge case).
  // Recover here using the business name the user provided in step 1.
  if (!org) {
    const name = input.businessName?.trim() ||
      (user.user_metadata as { full_name?: string } | undefined)?.full_name ||
      'Mi Negocio';
    const baseSlug = deriveSlug(name);
    try {
      const trialEndsAt = trialEndDate();
      org = await orgRepo.create({ ownerId: user.id, name, slug: baseSlug, trialEndsAt });
    } catch (firstError) {
      // Only retry when the collision is truly caused by a duplicate slug.
      if (getErrorCode(firstError) !== 'slug_taken') {
        console.error('createFirstCardAction org create failed (first attempt)', firstError);
        if (getErrorCode(firstError) === 'org_members_bootstrap_blocked' || getErrorCode(firstError) === 'org_insert_blocked') {
          return { ok: false, error: 'Ocurrió un error interno al configurar tu cuenta. Por favor, contacta a soporte.' };
        }
        return { ok: false, error: 'No se pudo crear el negocio. Intenta de nuevo.' };
      }

      const trialEndsAt = trialEndDate();
      const suffix = Math.random().toString(36).slice(2, 5);
      try {
        org = await orgRepo.create({ ownerId: user.id, name, slug: `${baseSlug.slice(0, 37)}-${suffix}`, trialEndsAt });
      } catch (secondError) {
        console.error('createFirstCardAction org create failed (second attempt)', secondError);
        if (getErrorCode(secondError) === 'org_members_bootstrap_blocked' || getErrorCode(secondError) === 'org_insert_blocked') {
          return { ok: false, error: 'Ocurrió un error interno al configurar tu cuenta. Por favor, contacta a soporte.' };
        }
        return { ok: false, error: 'No se pudo crear el negocio. Intenta de nuevo.' };
      }
    }
  }

  try {
    const cardRepo = new SupabaseCardRepository();
    const { name, description, pointsPerCheckin, pointsForReward, rewardDescription, maxMembers, design } = first.data;
    const fields = {
      name,
      description: description ?? null,
      pointsPerCheckin,
      pointsForReward,
      rewardDescription,
      maxMembers: maxMembers ?? null,
      design: design ?? {},
    };

    // Un doble clic o volver atrás y guardar de nuevo no crea una segunda
    // tarjeta: actualiza la que ya se creó con lo último que eligió.
    const existing = await cardRepo.findByOrg(org.id);
    if (existing[0]) {
      await cardRepo.update(existing[0].id, fields);
      return { ok: true, cardId: existing[0].id };
    }

    const card = await cardRepo.create({ orgId: org.id, ...fields });

    return { ok: true, cardId: card.id };
  } catch {
    return { ok: false, error: 'Error al crear la tarjeta. Intenta de nuevo.' };
  }
}

/**
 * Redirects to dashboard after onboarding (the "done" indicator is having cards).
 */
export async function finishOnboardingAction(): Promise<never> {
  redirect('/app/dashboard');
}
