import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { createClient } from '@sellio/db/server';
import { SupabaseOrganizationRepository } from '@sellio/db/repositories';

import { DeleteAccountForm } from '@/components/settings/delete-account-form';

export const metadata: Metadata = { title: 'Eliminar cuenta | Configuración' };

export default async function DeleteAccountPage() {
  const db = await createClient();
  const {
    data: { user },
  } = await db.auth.getUser();
  if (!user) redirect('/login');

  const member = await new SupabaseOrganizationRepository().findForMember(user.id);
  if (!member) redirect('/app/dashboard');

  return <DeleteAccountForm orgName={member.org.name} isOwner={member.role === 'owner'} />;
}
