import { SupabaseCardRepository, SupabaseMembershipRepository } from '@sellio/db/repositories';

import { mobileError, type MobileErrorCode } from '@/lib/mobile/http';
import type { MobileContext } from '@/lib/mobile/context';
import { getEffectiveTier } from '@/lib/trial';

import { toCardDTO, type CardDTO } from './card-dto';
import { findLockedDesignOption, planNameForTier } from './design-gate';
import type { CardServiceErrorCode } from './card-service';

export const CASHIER_MESSAGE = 'Tu rol no puede editar tarjetas.';

const STATUS: Record<CardServiceErrorCode, { code: MobileErrorCode; status: number }> = {
  trial_expired: { code: 'trial_expired', status: 402 },
  plan_limit: { code: 'plan_limit', status: 402 },
  invalid_input: { code: 'invalid_input', status: 422 },
  not_found: { code: 'not_found', status: 404 },
  server_error: { code: 'server_error', status: 500 },
};

/** Convierte el error de card-service en la respuesta de error de la API móvil. */
export function serviceErrorResponse(failure: {
  error: string;
  field?: string;
  code?: CardServiceErrorCode;
}): Response {
  const { code, status } = STATUS[failure.code ?? 'server_error'];
  return mobileError(code, failure.error, status, failure.field);
}

export function cashierResponse(ctx: MobileContext): Response | null {
  return ctx.role === 'cashier' ? mobileError('forbidden', CASHIER_MESSAGE, 403) : null;
}

/** Respuesta 403 si el diseño entrante usa una opción de un plan superior (y cambió). */
export function lockedDesignResponse(
  ctx: MobileContext,
  design: unknown,
  previous: Record<string, unknown> | null,
): Response | null {
  if (!design || typeof design !== 'object' || Array.isArray(design)) return null;
  const locked = findLockedDesignOption(design as Record<string, unknown>, previous, getEffectiveTier(ctx.org));
  if (!locked) return null;
  return mobileError('locked_option', `«${locked.label}» es del plan ${planNameForTier(locked.tier)}.`, 403, 'design');
}

export async function loadCardDTO(ctx: MobileContext, cardId: string): Promise<CardDTO | null> {
  const card = await new SupabaseCardRepository().findById(cardId, ctx.db);
  if (!card || card.orgId !== ctx.org.id) return null;
  const active = await new SupabaseMembershipRepository().countByCard(card.id, ctx.db);
  return toCardDTO(card, ctx.org.slug, active);
}
