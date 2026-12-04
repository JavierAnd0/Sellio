import { createAdminClient } from '@sellio/db/admin';
import type { OrgPlan, OrgRole } from '@sellio/db/types';

import type { Tier } from '@/components/cards/card-renderer';
import { billingManagedBy } from '@/lib/billing/billing-guard';
import { getEffectiveTier, getTrialDaysLeft, isTrialExpired } from '@/lib/trial';

import type { MobileContext } from './context';

export interface BillingSummary {
  provider: 'wompi' | 'apple' | null;
  status: 'trialing' | 'active' | 'past_due' | 'canceled' | 'incomplete' | null;
  currentPeriodEnd: string | null;
  /** La renovación está apagada: el plan sigue activo hasta `currentPeriodEnd` y no se renueva. */
  cancelAtPeriodEnd: boolean;
  managedIn: 'web' | 'app_store' | null;
}

export interface MeResponse {
  user: { id: string; email: string; fullName: string | null };
  org: { id: string; name: string; slug: string; primaryColor: string };
  role: OrgRole;
  plan: OrgPlan;
  tier: Tier;
  trialDaysLeft: number | null;
  trialExpired: boolean;
  billing: BillingSummary;
}

const NO_BILLING: BillingSummary = {
  provider: null,
  status: null,
  currentPeriodEnd: null,
  cancelAtPeriodEnd: false,
  managedIn: null,
};

/**
 * Resumen de cobro de una org. `managedIn` usa la misma regla que
 * `getActiveBilling` (`billingManagedBy`) para que `/me`, el cobro por App
 * Store y el checkout de Wompi nunca se contradigan.
 */
export async function loadBillingSummary(orgId: string, now: Date = new Date()): Promise<BillingSummary> {
  // Service role: la RLS solo deja leer `subscriptions` al owner, pero un admin
  // también debe ver que el negocio ya paga. Se filtra siempre por la org pedida.
  const { data, error } = await createAdminClient()
    .from('subscriptions')
    .select('provider, status, current_period_end, cancel_at_period_end')
    .eq('org_id', orgId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return NO_BILLING;

  const row = data as {
    provider: string;
    status: BillingSummary['status'];
    current_period_end: string | null;
    cancel_at_period_end: boolean | null;
  };
  const provider = row.provider === 'wompi' || row.provider === 'apple' ? row.provider : null;
  const managedBy = billingManagedBy(row, now);
  const managedIn = managedBy === 'apple' ? 'app_store' : managedBy === 'wompi' ? 'web' : null;

  return {
    provider,
    status: row.status,
    currentPeriodEnd: row.current_period_end,
    cancelAtPeriodEnd: row.cancel_at_period_end === true,
    managedIn,
  };
}

export async function buildMeResponse(ctx: MobileContext): Promise<MeResponse> {
  const { org, user, role } = ctx;
  return {
    user: { id: user.id, email: user.email, fullName: user.fullName },
    org: { id: org.id, name: org.name, slug: org.slug, primaryColor: org.primaryColor },
    role,
    plan: org.plan,
    tier: getEffectiveTier(org),
    trialDaysLeft: getTrialDaysLeft(org),
    trialExpired: isTrialExpired(org),
    billing: await loadBillingSummary(org.id),
  };
}
