import type { Metadata } from 'next';
import { redirect } from 'next/navigation';

import { createClient } from '@sellio/db/server';
import {
  SupabaseCardRepository,
  SupabaseCustomerRepository,
  SupabaseOrganizationRepository,
} from '@sellio/db/repositories';

import { CustomerCapBanner } from '@/components/dashboard/customer-cap-banner';
import { HomeView } from '@/components/dashboard/home-view';
import { loadHomeData } from '@/lib/dashboard/home-data';

export const metadata: Metadata = { title: 'Inicio' };

export default async function DashboardPage() {
  const db = await createClient();
  const {
    data: { user },
  } = await db.auth.getUser();

  if (!user) redirect('/login');

  const member = await new SupabaseOrganizationRepository().findForMember(user.id);
  if (!member) redirect('/onboarding');
  const { org, role } = member;

  const cards = await new SupabaseCardRepository().findByOrg(org.id);
  const customerRepo = new SupabaseCustomerRepository();
  const [data, customersByCard] = await Promise.all([
    loadHomeData(db, { orgId: org.id, cardIds: cards.map((c) => c.id), timeZone: org.timezone }),
    // La caja del inicio necesita los clientes de cada tarjeta; si una falla, solo esa muestra el aviso.
    Promise.all(cards.map((c) => customerRepo.findByCard(c.id).catch(() => null))),
  ]);

  return (
    <HomeView
      org={{ name: org.name, timezone: org.timezone }}
      role={role}
      cards={cards.map((c, i) => ({
        id: c.id,
        name: c.name,
        pointsPerCheckin: c.pointsPerCheckin,
        pointsForReward: c.pointsForReward,
        rewardDescription: c.rewardDescription,
        rewardTiers: c.rewardTiers,
        cardType: c.design.cardType === 'points' ? 'points' : 'stamps',
        customers: customersByCard[i] ?? null,
      }))}
      data={data}
      banner={
        role !== 'cashier' && data.totalCustomers !== null ? (
          <CustomerCapBanner plan={org.plan} count={data.totalCustomers} />
        ) : null
      }
    />
  );
}
