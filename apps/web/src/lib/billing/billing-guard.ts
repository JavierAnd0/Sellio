import type { Database } from '@sellio/db/types';
import type { SupabaseClient } from '@supabase/supabase-js';

export interface ActiveBilling {
  provider: 'wompi' | 'apple';
  currentPeriodEnd: Date;
  providerSubscriptionId: string | null;
}

/** Ventana máxima en que Apple sigue reintentando el cobro de una suscripción vencida. */
export const APPLE_BILLING_RETRY_DAYS = 60;
const DAY_MS = 86_400_000;

/**
 * Única regla de "quién maneja el plan". La usan `/me`, el checkout y la página
 * de facturación de Wompi, el webhook de Wompi y el cobro por App Store, para
 * que nunca se contradigan.
 * - Wompi: `active` y el periodo pagado no ha terminado.
 * - App Store: `active` o `past_due` (Apple sigue intentando cobrar) y el periodo
 *   terminó hace menos de 60 días. Mientras tanto no se ofrece pagar por Wompi.
 */
export function billingManagedBy(
  row: { provider: string; status: string | null; current_period_end: string | null },
  now: Date,
): 'wompi' | 'apple' | null {
  if (!row.current_period_end) return null;
  const end = new Date(row.current_period_end).getTime();
  if (row.provider === 'wompi') {
    return row.status === 'active' && end > now.getTime() ? 'wompi' : null;
  }
  if (row.provider === 'apple') {
    const managed =
      (row.status === 'active' || row.status === 'past_due') &&
      end > now.getTime() - APPLE_BILLING_RETRY_DAYS * DAY_MS;
    return managed ? 'apple' : null;
  }
  return null;
}

/** Quién cobra hoy el plan de la org (Wompi o App Store), o `null` si nadie. */
export async function getActiveBilling(
  db: SupabaseClient<Database>,
  orgId: string,
  now: Date,
): Promise<ActiveBilling | null> {
  const { data, error } = await db
    .from('subscriptions')
    .select('provider, provider_subscription_id, status, current_period_end')
    .eq('org_id', orgId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;

  const row = data as {
    provider: string;
    provider_subscription_id: string | null;
    status: string;
    current_period_end: string | null;
  };
  const provider = billingManagedBy(row, now);
  if (!provider) return null;
  return {
    provider,
    currentPeriodEnd: new Date(row.current_period_end!),
    providerSubscriptionId: row.provider_subscription_id ?? null,
  };
}
