import type { Metadata } from 'next';
import { redirect } from 'next/navigation';

import { createClient } from '@sellio/db/server';
import { SupabaseCardRepository, SupabaseOrganizationRepository } from '@sellio/db/repositories';

export const metadata: Metadata = { title: 'Caja' };

/** Entrada de los cajeros: los lleva directo a los Clientes de la primera tarjeta. */
export default async function CajaPage() {
  const db = await createClient();
  const {
    data: { user },
  } = await db.auth.getUser();
  if (!user) redirect('/login');

  const member = await new SupabaseOrganizationRepository().findForMember(user.id);
  if (!member) redirect('/onboarding');
  if (member.role !== 'cashier') redirect('/app/dashboard');

  const cards = await new SupabaseCardRepository().findByOrg(member.org.id);
  if (cards[0]) redirect(`/app/cards/${cards[0].id}/customers`);

  return (
    <div className="mx-auto flex w-full max-w-md flex-col items-center justify-center rounded-xl border border-dashed border-border/15 bg-surface p-12 text-center">
      <h1 className="mb-3 font-display text-2xl font-extrabold tracking-tight text-fg sm:text-4xl">Aún no hay tarjetas</h1>
      <p className="text-pretty font-medium leading-relaxed text-muted">
        Cuando {member.org.name} cree su tarjeta de puntos, aquí podrás sumar y canjear puntos a los clientes.
      </p>
    </div>
  );
}
