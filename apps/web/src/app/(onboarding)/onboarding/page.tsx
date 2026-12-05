import { redirect } from 'next/navigation';
import type { Metadata } from 'next';

import { createClient } from '@sellio/db/server';
import { SupabaseOrganizationRepository } from '@sellio/db/repositories';

import { OnboardingWizard } from '@/components/onboarding/onboarding-wizard';
import { TRIAL_DAYS, getEffectiveTier, getTrialDaysLeft } from '@/lib/trial';

export const metadata: Metadata = { title: 'Configura tu negocio' };

export default async function OnboardingPage() {
  const db = await createClient();
  const {
    data: { user },
  } = await db.auth.getUser();

  if (!user) redirect('/login');

  const org = await new SupabaseOrganizationRepository().findByOwner(user.id);

  // Sin organización todavía: el paso 1 la crea con la prueba Elite completa.
  const tier = org ? getEffectiveTier(org) : 'elite';
  const trialDaysLeft = org ? getTrialDaysLeft(org) : TRIAL_DAYS;

  return <OnboardingWizard orgName={org?.name ?? ''} tier={tier} trialDaysLeft={trialDaysLeft} />;
}
