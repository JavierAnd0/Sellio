import type { SupabaseClient } from '@supabase/supabase-js';

import { SupabaseCardRepository, SupabaseMembershipRepository } from '@sellio/db/repositories';
import type { Database } from '@sellio/db/types';

import { mobileError, type MobileErrorCode } from '@/lib/mobile/http';
import type { MobileContext } from '@/lib/mobile/context';

import { toCardDTO, type CardDTO, type CardStats } from './card-dto';
import type { CardServiceErrorCode } from './card-service';

export const CASHIER_MESSAGE = 'Tu rol no puede editar tarjetas.';

const STATUS: Record<CardServiceErrorCode, { code: MobileErrorCode; status: number }> = {
  trial_expired: { code: 'trial_expired', status: 402 },
  plan_limit: { code: 'plan_limit', status: 402 },
  locked_option: { code: 'locked_option', status: 403 },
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

/**
 * Clientes, puntos y scans de varias tarjetas (lo mismo que muestra la lista de
 * la web), en una sola consulta agregada en la base.
 */
export async function loadCardStatsMap(
  cardIds: string[],
  db: SupabaseClient<Database>,
): Promise<Map<string, CardStats>> {
  const rows = await new SupabaseMembershipRepository().statsByCards(cardIds, db);
  const out = new Map<string, CardStats>();
  for (const id of cardIds) {
    const row = rows.get(id);
    out.set(id, { activeMembers: row?.members ?? 0, totalPoints: row?.totalPoints ?? 0, totalScans: row?.totalScans ?? 0 });
  }
  return out;
}

export async function loadCardStats(cardId: string, db: SupabaseClient<Database>): Promise<CardStats> {
  return (await loadCardStatsMap([cardId], db)).get(cardId)!;
}

export async function loadCardDTO(ctx: MobileContext, cardId: string): Promise<CardDTO | null> {
  const card = await new SupabaseCardRepository().findById(cardId, ctx.db);
  if (!card || card.orgId !== ctx.org.id) return null;
  return toCardDTO(card, ctx.org.slug, await loadCardStats(card.id, ctx.db));
}
