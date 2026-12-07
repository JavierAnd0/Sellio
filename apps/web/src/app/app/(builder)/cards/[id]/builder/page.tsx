import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';

import { createClient } from '@sellio/db/server';
import { SupabaseCardRepository, SupabaseOrganizationRepository, SupabaseMembershipRepository } from '@sellio/db/repositories';

import { CardForm } from '@/components/cards/card-form';
import { BuilderNav } from '@/components/cards/builder-nav';
import { buildCheckInUrl } from '@/lib/cards/public-url';
import { getEffectiveTier } from '@/lib/trial';

export const metadata: Metadata = { title: 'Card Builder' };

interface CardBuilderPageProps {
  params: Promise<{ id: string }>;
}

export default async function CardBuilderPage({ params }: CardBuilderPageProps) {
  const { id } = await params;

  const db = await createClient();
  const {
    data: { user },
  } = await db.auth.getUser();

  if (!user) redirect('/login');

  const [org, card, activeUserCount] = await Promise.all([
    new SupabaseOrganizationRepository().findManagedBy(user.id),
    new SupabaseCardRepository().findById(id),
    new SupabaseMembershipRepository().countByCard(id).catch(() => 0),
  ]);

  if (!org) redirect('/app/dashboard');
  if (!card || card.orgId !== org.id) notFound();

  const primaryColor =
    typeof card.design === 'object' &&
    card.design !== null &&
    'primaryColor' in card.design &&
    typeof card.design.primaryColor === 'string'
      ? card.design.primaryColor
      : org.primaryColor;

  return (
    <>
      <BuilderNav orgName={org.name} />
      <div className="fixed inset-0 z-[99]">
        <CardForm
          card={card}
          primaryColor={primaryColor}
          autoSave
          exitHref={`/app/cards/${id}`}
          orgTier={getEffectiveTier(org)}
          cardActiveUserCount={activeUserCount}
          orgName={org.name}
          logoUrl={org.logoUrl}
          publicUrl={buildCheckInUrl(org.slug)}
        />
      </div>
    </>
  );
}
