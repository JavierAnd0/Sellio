import { createAdminClient } from '@sellio/db/admin';
import { z } from 'zod';

import { deleteAccount } from '@/lib/account/delete-account';
import { getMobileContext } from '@/lib/mobile/context';
import { mobileError } from '@/lib/mobile/http';

const bodySchema = z.object({ confirmName: z.string() });

export async function DELETE(request: Request) {
  try {
    const result = await getMobileContext(request);
    if (!result.ok) return result.response;

    const body = bodySchema.safeParse(await request.json().catch(() => null));
    if (!body.success) {
      return mobileError(
        'invalid_input',
        'Escribe el nombre de tu negocio tal cual para confirmar.',
        422,
        'confirmName',
      );
    }

    const outcome = await deleteAccount(createAdminClient(), result.ctx, body.data.confirmName);
    if (!outcome.ok) return mobileError(outcome.code, outcome.error, 422, 'confirmName');

    return new Response(null, { status: 204 });
  } catch (err) {
    console.error('[mobile DELETE /account]', err);
    return mobileError('server_error', 'No pudimos borrar tu cuenta. Intenta de nuevo.', 500);
  }
}
