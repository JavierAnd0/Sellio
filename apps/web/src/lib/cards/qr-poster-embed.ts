import { SupabaseCardRepository } from '@sellio/db/repositories';
import type { Card, Organization } from '@sellio/domain';

import { getMobileContext } from '@/lib/mobile/context';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type PosterEmbedAccess =
  | { ok: true; card: Card; org: Organization }
  | { ok: false; status: 401 | 403 | 404 };

/**
 * Quién puede ver `/embed/qr-poster/[cardId]`: la app manda el token de
 * Supabase en `Authorization: Bearer` (la misma validación que la API móvil).
 * Owner/admin del negocio dueño de la tarjeta; el cajero no ve el póster
 * (en la web tampoco entra a las tarjetas).
 */
export async function authorizePosterEmbed(authorization: string | null, cardId: string): Promise<PosterEmbedAccess> {
  const request = new Request('https://embed.invalid/qr-poster', {
    headers: authorization ? { authorization } : {},
  });
  const result = await getMobileContext(request);
  if (!result.ok) return { ok: false, status: result.response.status === 403 ? 403 : 401 };
  const { ctx } = result;
  if (ctx.role === 'cashier') return { ok: false, status: 403 };
  if (!UUID_REGEX.test(cardId)) return { ok: false, status: 404 };

  const card = await new SupabaseCardRepository().findById(cardId, ctx.db);
  if (!card || card.orgId !== ctx.org.id) return { ok: false, status: 404 };
  return { ok: true, card, org: ctx.org };
}
