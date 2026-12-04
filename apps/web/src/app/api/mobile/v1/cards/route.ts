import { SupabaseCardRepository, SupabaseMembershipRepository } from '@sellio/db/repositories';

import { createCardForUser } from '@/lib/cards/card-service';
import { toCardDTO } from '@/lib/cards/card-dto';
import {
  cashierResponse,
  loadCardDTO,
  lockedDesignResponse,
  serviceErrorResponse,
} from '@/lib/cards/mobile-cards';
import { getMobileContext } from '@/lib/mobile/context';
import { mobileError, mobileJson } from '@/lib/mobile/http';

export async function GET(request: Request) {
  try {
    const result = await getMobileContext(request);
    if (!result.ok) return result.response;
    const { ctx } = result;

    const cards = await new SupabaseCardRepository().findByOrg(ctx.org.id, ctx.db);
    const memberships = new SupabaseMembershipRepository();
    const dtos = await Promise.all(
      cards.map(async (card) =>
        toCardDTO(card, ctx.org.slug, await memberships.countByCard(card.id, ctx.db)),
      ),
    );
    return mobileJson({ cards: dtos });
  } catch (err) {
    console.error('[mobile GET /cards]', err);
    return mobileError('server_error', 'No pudimos cargar tus tarjetas. Intenta de nuevo.', 500);
  }
}

export async function POST(request: Request) {
  try {
    const result = await getMobileContext(request);
    if (!result.ok) return result.response;
    const { ctx } = result;

    const denied = cashierResponse(ctx);
    if (denied) return denied;

    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || typeof body !== 'object') {
      return mobileError('invalid_input', 'Los datos de la tarjeta no son válidos.', 422);
    }

    const locked = lockedDesignResponse(ctx, body.design, null);
    if (locked) return locked;

    const created = await createCardForUser(ctx.db, ctx.user.id, body, { surface: 'app' });
    if (!created.ok) return serviceErrorResponse(created);

    const dto = await loadCardDTO(ctx, created.cardId);
    if (!dto) throw new Error('Created card not readable');
    return mobileJson(dto, 201);
  } catch (err) {
    console.error('[mobile POST /cards]', err);
    return mobileError('server_error', 'No pudimos crear la tarjeta. Intenta de nuevo.', 500);
  }
}
