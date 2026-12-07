import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { createAdminClient } from '@sellio/db/admin';
import { SELLIO_BRAND_TEXT, SELLIO_LANDING_URL, effectiveTier, showsSellioBrand, type PlanId } from '@sellio/domain';

import { resolveWalletDesign } from '@sellio/wallet-render';

import { turnstileSiteKey } from '@/lib/turnstile';

import { CheckInForm } from './check-in-form';

interface CheckInPageProps {
  params: Promise<{ orgSlug: string }>;
}

export async function generateMetadata({ params }: CheckInPageProps): Promise<Metadata> {
  const { orgSlug } = await params;
  const db = createAdminClient();
  const { data: org } = await db.from('organizations').select('name').eq('slug', orgSlug).maybeSingle();
  return { title: org ? `Check-in · ${org.name}` : 'Check-in · Sellio' };
}

export default async function CheckInPage({ params }: CheckInPageProps) {
  const { orgSlug } = await params;

  const db = createAdminClient();
  const { data: org } = await db
    .from('organizations')
    .select('id, name, primary_color, plan, trial_ends_at')
    .eq('slug', orgSlug)
    .maybeSingle();

  if (!org) notFound();

  const { data: card } = await db
    .from('cards')
    .select('name, points_per_checkin, points_for_reward, reward_description, design')
    .eq('org_id', org.id)
    .eq('active', true)
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle();

  if (!card) notFound();

  // El mismo color que el pase de Wallet.
  const wallet = resolveWalletDesign(card.design as Record<string, unknown> | null, org.primary_color ?? '#E8341A');
  const primaryColor = wallet.background;

  return (
    <CheckInForm
      orgSlug={orgSlug}
      orgName={org.name}
      cardName={card.name}
      cardType={wallet.cardType}
      pointsPerCheckin={card.points_per_checkin}
      pointsForReward={card.points_for_reward}
      rewardDescription={card.reward_description}
      primaryColor={primaryColor}
      turnstileSiteKey={turnstileSiteKey()}
      sellioBrand={
        showsSellioBrand(
          effectiveTier({ plan: org.plan as PlanId, trialEndsAt: org.trial_ends_at ? new Date(org.trial_ends_at) : null }),
        )
          ? { text: SELLIO_BRAND_TEXT, url: SELLIO_LANDING_URL }
          : null
      }
    />
  );
}
