import { SupabaseCardRepository } from '@sellio/db/repositories';

import { updateCardForUser } from '@/lib/cards/card-service';
import {
  cashierResponse,
  loadCardDTO,
  lockedDesignResponse,
  serviceErrorResponse,
} from '@/lib/cards/mobile-cards';
import { getMobileContext } from '@/lib/mobile/context';
import { mobileError, mobileJson } from '@/lib/mobile/http';

interface RouteContext {
  params: Promise<{ id: string }>;
}

const NOT_FOUND = 'No encontramos esa tarjeta.';

export async function GET(request: Request, { params }: RouteContext) {
  try {
    const result = await getMobileContext(request);
    if (!result.ok) return result.response;
    const { id } = await params;

    const dto = await loadCardDTO(result.ctx, id);
    if (!dto) return mobileError('not_found', NOT_FOUND, 404);
    return mobileJson(dto);
  } catch (err) {
    console.error('[mobile GET /cards/[id]]', err);
    return mobileError('server_error', 'No pudimos cargar la tarjeta. Intenta de nuevo.', 500);
  }
}

export async function PATCH(request: Request, { params }: RouteContext) {
  try {
    const result = await getMobileContext(request);
    if (!result.ok) return result.response;
    const { ctx } = result;
    const { id } = await params;

    const denied = cashierResponse(ctx);
    if (denied) return denied;

    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || typeof body !== 'object') {
      return mobileError('invalid_input', 'Los datos de la tarjeta no son válidos.', 422);
    }

    const stored = await new SupabaseCardRepository().findById(id, ctx.db);
    if (!stored || stored.orgId !== ctx.org.id) return mobileError('not_found', NOT_FOUND, 404);

    const locked = lockedDesignResponse(ctx, body.design, stored.design);
    if (locked) return locked;

    const updated = await updateCardForUser(ctx.db, ctx.user.id, id, body, {
      mergeDesign: true,
      surface: 'app',
    });
    if (!updated.ok) return serviceErrorResponse(updated);

    const dto = await loadCardDTO(ctx, id);
    if (!dto) return mobileError('not_found', NOT_FOUND, 404);
    return mobileJson(dto);
  } catch (err) {
    console.error('[mobile PATCH /cards/[id]]', err);
    return mobileError('server_error', 'No pudimos guardar los cambios. Intenta de nuevo.', 500);
  }
}
