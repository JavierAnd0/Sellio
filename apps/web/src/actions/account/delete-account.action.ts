'use server';

import { redirect } from 'next/navigation';
import { createAdminClient } from '@sellio/db/admin';
import { createClient } from '@sellio/db/server';
import { SupabaseOrganizationRepository } from '@sellio/db/repositories';

import { deleteAccount } from '@/lib/account/delete-account';

export type DeleteAccountActionResult = { ok: false; error: string };

/** Web: mismo borrado que la app iOS (lib/account/delete-account.ts), con la sesión de cookies. */
export async function deleteAccountAction(confirmName: string): Promise<DeleteAccountActionResult> {
  const db = await createClient();
  const {
    data: { user },
  } = await db.auth.getUser();
  if (!user) return { ok: false, error: 'Tu sesión venció. Ingresa de nuevo.' };

  const membership = await new SupabaseOrganizationRepository().findForMember(user.id);
  if (!membership) return { ok: false, error: 'No encontramos tu negocio.' };

  try {
    const outcome = await deleteAccount(
      createAdminClient(),
      {
        db,
        user: { id: user.id, email: user.email ?? '', fullName: null },
        org: membership.org,
        role: membership.role,
      },
      confirmName,
    );
    if (!outcome.ok) return { ok: false, error: outcome.error };
  } catch (err) {
    console.error('[deleteAccountAction]', err);
    return { ok: false, error: 'No pudimos borrar tu cuenta. Intenta de nuevo; si sigue fallando, escríbenos.' };
  }

  await db.auth.signOut().catch(() => undefined);
  redirect('/');
}
