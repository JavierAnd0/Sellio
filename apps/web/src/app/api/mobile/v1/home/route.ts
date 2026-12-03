import { SupabaseCardRepository } from '@sellio/db/repositories';

import { loadHomeData } from '@/lib/dashboard/home-data';
import { getMobileContext } from '@/lib/mobile/context';
import { mobileError, mobileJson } from '@/lib/mobile/http';

export async function GET(request: Request) {
  try {
    const result = await getMobileContext(request);
    if (!result.ok) return result.response;
    const { ctx } = result;

    if (ctx.role === 'cashier') {
      return mobileError('forbidden', 'Tu rol no tiene acceso a estas cifras.', 403);
    }

    const cards = await new SupabaseCardRepository().findByOrg(ctx.org.id, ctx.db);
    const data = await loadHomeData(ctx.db, {
      orgId: ctx.org.id,
      cardIds: cards.map((c) => c.id),
      timeZone: 'America/Bogota',
      now: new Date(),
    });
    return mobileJson(data);
  } catch (err) {
    console.error('[mobile GET /home]', err);
    return mobileError('server_error', 'No pudimos cargar tu inicio. Intenta de nuevo.', 500);
  }
}
