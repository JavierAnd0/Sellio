import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { headers } from 'next/headers';

import { createAdminClient } from '@sellio/db/admin';
import { effectiveTier, showsSellioBrand, type PlanId } from '@sellio/domain';

import { walletColor } from '@sellio/wallet-render';

import { MembershipCardView } from '@/components/membership-card-view';

interface SlugPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: SlugPageProps): Promise<Metadata> {
  const { slug } = await params;
  return {
    title: `Tarjeta ${slug} · Sellio`,
  };
}

export default async function MembershipSlugPage({ params }: SlugPageProps) {
  const { slug } = await params;

  const db = createAdminClient();

  // Fetch membership with related card, customer, and org data in one query
  const { data: membership, error } = await db
    .from('memberships')
    .select(
      `
      id,
      slug,
      points,
      joined_at,
      last_activity_at,
      cards (
        id,
        name,
        points_for_reward,
        reward_description,
        design,
        active,
        org_id,
        organizations (
          name,
          slug,
          primary_color,
          plan,
          trial_ends_at
        )
      ),
      customers (
        id,
        name,
        phone
      )
    `,
    )
    .eq('slug', slug)
    .maybeSingle();

  if (error || !membership) {
    notFound();
  }

  const card = membership.cards as {
    id: string;
    name: string;
    points_for_reward: number;
    reward_description: string;
    design: Record<string, unknown> | null;
    active: boolean;
    org_id: string;
    organizations: {
      name: string;
      slug: string;
      primary_color: string;
      plan: PlanId;
      trial_ends_at: string | null;
    } | null;
  } | null;

  const customer = membership.customers as {
    id: string;
    name: string | null;
    phone: string;
  } | null;

  if (!card || !card.active) {
    notFound();
  }

  const org = card.organizations;
  // El mismo color que el pase de Wallet (paleta, color propio o el del comercio).
  const primaryColor = walletColor(card.design, org?.primary_color ?? '#E8341A');

  const h = await headers();
  const origin =
    process.env.NEXT_PUBLIC_CARDS_URL ??
    (h.get('x-forwarded-proto') && h.get('x-forwarded-host')
      ? `${h.get('x-forwarded-proto')}://${h.get('x-forwarded-host')}`
      : 'http://localhost:3001');

  const checkInUrl = org?.slug ? `${origin}/check-in/${org.slug}` : null;

  return (
    <MembershipCardView
      businessName={org?.name ?? ''}
      cardName={card.name}
      points={membership.points}
      pointsForReward={card.points_for_reward}
      rewardDescription={card.reward_description}
      customerName={customer?.name ?? null}
      primaryColor={primaryColor}
      checkInUrl={checkInUrl}
      membershipSlug={membership.slug}
      showSellioBrand={
        !!org &&
        showsSellioBrand(
          effectiveTier({ plan: org.plan, trialEndsAt: org.trial_ends_at ? new Date(org.trial_ends_at) : null }),
        )
      }
    />
  );
}
