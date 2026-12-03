import type { Database } from '@sellio/db/types';
import type { SupabaseClient } from '@supabase/supabase-js';

export interface ActiveBilling {
  provider: 'wompi' | 'apple';
  currentPeriodEnd: Date;
}

/**
 * Única regla de "esta suscripción maneja el plan": estado `active` y el
 * periodo pagado todavía no termina. La usan `/me`, el checkout de Wompi y el
 * cobro por App Store para que nunca se contradigan.
 */
export function isActiveSubscription(
  row: { status: string | null; current_period_end: string | null },
  now: Date,
): boolean {
  if (row.status !== 'active' || !row.current_period_end) return false;
  return new Date(row.current_period_end).getTime() > now.getTime();
}

/** Quién cobra hoy el plan de la org (Wompi o App Store), o `null` si nadie. */
export async function getActiveBilling(
  db: SupabaseClient<Database>,
  orgId: string,
  now: Date,
): Promise<ActiveBilling | null> {
  const { data, error } = await db
    .from('subscriptions')
    .select('provider, status, current_period_end')
    .eq('org_id', orgId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;

  const row = data as { provider: string; status: string; current_period_end: string | null };
  if (row.provider !== 'wompi' && row.provider !== 'apple') return null;
  if (!isActiveSubscription(row, now)) return null;
  return { provider: row.provider, currentPeriodEnd: new Date(row.current_period_end!) };
}
