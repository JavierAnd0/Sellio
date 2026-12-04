import type { Metadata } from 'next';
import { Suspense } from 'react';

import { createAdminClient } from '@sellio/db/admin';
import { createClient } from '@sellio/db/server';
import { SupabaseOrganizationRepository } from '@sellio/db/repositories';
import { BillingContent } from '@/components/settings/billing-content';
import { getActiveBilling } from '@/lib/billing/billing-guard';
import { PLAN_LABEL } from '@/lib/plans';
import { isTrialExpired } from '@/lib/trial';

export const metadata: Metadata = { title: 'Facturación | Configuración' };

export default async function BillingPage() {
  const db = await createClient();
  const {
    data: { user },
  } = await db.auth.getUser();

  let currentPlan = 'free';
  let managedByAppStore = false;
  let trialEnded = false;
  if (user) {
    const member = await new SupabaseOrganizationRepository().findForMember(user.id);
    if (member && member.role !== 'owner') {
      return (
        <div className="rounded-2xl bg-surface border border-border/10 p-8 max-w-[700px]">
          <h2 className="font-display text-2xl font-extrabold tracking-tight text-fg mb-2">
            La facturación la maneja el dueño
          </h2>
          <p className="text-base text-muted">
            Tu plan actual es {PLAN_LABEL[member.org.plan]}. Para cambiarlo o pagar, pídeselo al propietario de {member.org.name}.
          </p>
        </div>
      );
    }
    if (member) {
      currentPlan = member.org.plan;
      trialEnded = isTrialExpired(member.org);
      const active = await getActiveBilling(createAdminClient(), member.org.id, new Date());
      managedByAppStore = active?.provider === 'apple';
    }
  }

  return (
    <Suspense fallback={<div className="p-8 text-center text-muted">Cargando facturación...</div>}>
      <BillingContent currentPlan={currentPlan} managedByAppStore={managedByAppStore} trialEnded={trialEnded} />
    </Suspense>
  );
}
