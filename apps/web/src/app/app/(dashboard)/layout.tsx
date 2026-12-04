import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';

import { createClient } from '@sellio/db/server';
import { SupabaseCardRepository, SupabaseCustomerRepository, SupabaseOrganizationRepository } from '@sellio/db/repositories';

import { Sidebar } from '@/components/dashboard/sidebar';
import { Topbar } from '@/components/dashboard/topbar';
import { getEffectiveTier, getTrialDaysLeft } from '@/lib/trial';

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  const db = await createClient();
  const { data: { user } } = await db.auth.getUser();

  if (!user) {
    redirect('/login');
  }

  const orgRepo = new SupabaseOrganizationRepository();
  const member = await orgRepo.findForMember(user.id);

  if (!member) {
    redirect('/onboarding');
  }
  const { org, role } = member;

  const cards = await new SupabaseCardRepository().findByOrg(org.id);

  const customerRepo = new SupabaseCustomerRepository();
  const totalCustomers = await customerRepo.countByOrg(org.id);

  const userMeta = user.user_metadata as { full_name?: string } | undefined;
  const effectiveTier = getEffectiveTier(org);
  const trialDaysLeft = getTrialDaysLeft(org);

  return (
    <div className="flex h-screen overflow-hidden bg-bg">
      {/* Con teclado: salta el menú y va directo al contenido. */}
      <a
        href="#contenido"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-lg focus:bg-surface focus:px-4 focus:py-3 focus:text-sm focus:font-semibold focus:text-fg focus:outline-none focus:ring-2 focus:ring-coral"
      >
        Saltar al contenido
      </a>
      <Sidebar
        plan={org.plan}
        tier={effectiveTier}
        trialDaysLeft={trialDaysLeft}
        totalCards={cards.length}
        totalCustomers={totalCustomers}
        firstCardId={cards[0]?.id}
        orgName={org.name}
        userEmail={user.email}
        role={role}
        cards={cards.map((c) => ({ id: c.id, name: c.name }))}
      />

      <div className="flex min-w-0 flex-1 flex-col overflow-y-auto">
        <Topbar
          userEmail={user.email}
          userFullName={userMeta?.full_name ?? null}
        />
        <main id="contenido" tabIndex={-1} className="flex-1 p-6 focus:outline-none">
          {children}
        </main>
      </div>
    </div>
  );
}
