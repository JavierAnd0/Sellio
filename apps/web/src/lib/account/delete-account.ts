import * as Sentry from '@sentry/nextjs';
import type { createAdminClient } from '@sellio/db/admin';

import type { MobileContext } from '@/lib/mobile/context';

type AdminDb = ReturnType<typeof createAdminClient>;

export type DeleteAccountResult =
  | { ok: true }
  | { ok: false; code: 'invalid_input'; error: string };

/**
 * Borra la cuenta de quien llama (Apple 5.1.1(v)). Destructivo e irreversible.
 *
 * - owner: borra la organización (cards, customers, memberships, puntos,
 *   suscripción, etc. caen en cascada) y DESPUÉS el usuario. Esto borra el
 *   negocio aunque tenga otros miembros.
 * - admin/cashier: solo sale de la organización (borra su fila de
 *   organization_members) y DESPUÉS borra su usuario. La organización no se toca.
 *
 * Si un paso falla lanza el error y NO sigue con el siguiente: si falla el
 * borrado de la organización, el usuario no se borra. Si falla el borrado del
 * usuario cuando la organización/membresía ya se borró, se reporta a Sentry
 * (queda un usuario sin organización) y se lanza.
 */
export async function deleteAccount(
  adminDb: AdminDb,
  ctx: MobileContext,
  confirmName: string,
): Promise<DeleteAccountResult> {
  if (confirmName.trim() !== ctx.org.name) {
    return {
      ok: false,
      code: 'invalid_input',
      error: 'Escribe el nombre de tu negocio tal cual para confirmar.',
    };
  }

  if (ctx.role === 'owner') {
    const { error } = await adminDb.from('organizations').delete().eq('id', ctx.org.id);
    if (error) throw new Error(`delete organization failed: ${error.message}`);
  } else {
    const { error } = await adminDb
      .from('organization_members')
      .delete()
      .eq('org_id', ctx.org.id)
      .eq('user_id', ctx.user.id);
    if (error) throw new Error(`delete membership failed: ${error.message}`);
  }

  const { error: userError } = await adminDb.auth.admin.deleteUser(ctx.user.id);
  if (userError) {
    const err = new Error(`delete user failed after ${ctx.role === 'owner' ? 'organization' : 'membership'} was deleted: ${userError.message}`);
    Sentry.captureException(err, {
      tags: { area: 'account-deletion' },
      extra: { userId: ctx.user.id, orgId: ctx.org.id, role: ctx.role },
    });
    throw err;
  }

  return { ok: true };
}
