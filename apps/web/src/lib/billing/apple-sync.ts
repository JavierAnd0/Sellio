import type { Database } from '@sellio/db/types';
import { planForProduct, type AppleTx } from '@sellio/payments/apple';
import type { SupabaseClient } from '@supabase/supabase-js';

import { billingManagedBy } from './billing-guard';

export interface ApplePlanDecision {
  plan: 'basic' | 'elite' | 'free';
  status: 'active' | 'canceled';
}

/**
 * Lo que impone una notificación de Apple por encima de la transacción:
 * - `expired`: la suscripción terminó (EXPIRED).
 * - `grace_period`: falló el cobro pero Apple da periodo de gracia → `past_due` sin bajar el plan.
 * - `billing_retry`: falló el cobro sin gracia (o la gracia terminó) → `past_due` y plan free.
 */
export type AppleBillingEvent = 'expired' | 'grace_period' | 'billing_retry';

export function decideApplePlan(tx: AppleTx, now: Date): ApplePlanDecision {
  const plan = planForProduct(tx.productId);
  if (!plan || tx.revocationDate) return { plan: 'free', status: 'canceled' };
  if (!tx.expiresDate || tx.expiresDate.getTime() <= now.getTime()) {
    return { plan: 'free', status: 'canceled' };
  }
  return { plan, status: 'active' };
}

interface ExistingSubscription {
  provider: string;
  provider_subscription_id: string | null;
  provider_latest_transaction_id?: string | null;
  status: string;
  current_period_end: string | null;
  cancel_at_period_end?: boolean | null;
}

/**
 * Sincroniza una transacción verificada de Apple con `subscriptions`,
 * `organizations.plan` e `invoices`. Es idempotente: se puede repetir con la
 * misma transacción sin duplicar nada.
 *
 * Reglas de protección:
 * - Si la org tiene otra suscripción que maneja el plan (Wompi activa, u otra
 *   cuenta de Apple activa o en reintento de cobro), no se toca nada.
 * - Una transacción vencida o revocada solo cambia algo si es de la misma
 *   suscripción de Apple que ya está guardada: nunca crea filas ni baja el plan
 *   de una org que no pagaba por App Store.
 * - Una transacción más vieja que el periodo guardado (notificación atrasada) se
 *   ignora. Un reembolso solo se aplica si es de la última transacción guardada
 *   o cubre el periodo guardado; el de una transacción vieja solo se registra.
 *
 * El monto lo cobra Apple: la factura se guarda con `amount_cents = 0` y
 * `currency = 'COP'`; el monto real está en App Store Connect.
 */
export async function applyAppleTransaction(
  adminDb: SupabaseClient<Database>,
  orgId: string,
  tx: AppleTx,
  now: Date,
  options: {
    event?: AppleBillingEvent;
    /**
     * Renovación automática apagada (`true`) o encendida (`false`), según
     * DID_CHANGE_RENEWAL_STATUS, SUBSCRIBED o DID_RENEW. Sin definir se conserva
     * lo guardado para esta misma suscripción (una compra repetida desde la app
     * no la vuelve a encender).
     */
    cancelAtPeriodEnd?: boolean;
  } = {},
): Promise<void> {
  const log = { orgId, originalTransactionId: tx.originalTransactionId, transactionId: tx.transactionId };
  const productPlan = planForProduct(tx.productId);
  if (!productPlan) {
    console.warn('[apple-sync] Unknown product, ignoring', { ...log, productId: tx.productId });
    return;
  }

  const { data: existingData, error: findErr } = await adminDb
    .from('subscriptions')
    .select('provider, provider_subscription_id, provider_latest_transaction_id, status, current_period_end, cancel_at_period_end')
    .eq('org_id', orgId)
    .maybeSingle();
  if (findErr) throw new Error(findErr.message);
  const existing = existingData as ExistingSubscription | null;

  const sameSubscription =
    existing?.provider === 'apple' && existing.provider_subscription_id === tx.originalTransactionId;
  const storedEnd = existing?.current_period_end ? new Date(existing.current_period_end).getTime() : null;

  if (existing && !sameSubscription && billingManagedBy(existing, now)) {
    console.warn('[apple-sync] Org already has another subscription managing the plan, not touching it', {
      ...log,
      managingProvider: existing.provider,
    });
    return;
  }

  if (tx.revocationDate) {
    const isLatest = sameSubscription && existing?.provider_latest_transaction_id === tx.transactionId;
    const coversStoredPeriod =
      sameSubscription && storedEnd !== null && tx.expiresDate !== null && tx.expiresDate.getTime() >= storedEnd;
    if (!isLatest && !coversStoredPeriod) {
      console.warn('[apple-sync] Refund/revocation of an older transaction, recorded without plan changes', log);
      return;
    }
  } else if (sameSubscription && storedEnd !== null && tx.expiresDate && tx.expiresDate.getTime() < storedEnd) {
    console.warn('[apple-sync] Stale transaction older than the stored period, ignoring', log);
    return;
  }

  const decided = decideApplePlan(tx, now);
  let status: 'active' | 'canceled' | 'past_due' = decided.status;
  // `null` = no tocar organizations.plan (periodo de gracia).
  let orgPlan: 'basic' | 'elite' | 'free' | null = decided.plan;

  if (!tx.revocationDate) {
    if (options.event === 'expired') {
      status = 'canceled';
      orgPlan = 'free';
    } else if (options.event === 'grace_period') {
      status = 'past_due';
      orgPlan = null;
    } else if (options.event === 'billing_retry') {
      status = 'past_due';
      orgPlan = 'free';
    }
  }

  if (status !== 'active' && !sameSubscription) {
    console.warn('[apple-sync] Inactive transaction for an org without this Apple subscription, ignoring', log);
    return;
  }

  const cancelAtPeriodEnd =
    options.cancelAtPeriodEnd ?? (sameSubscription ? Boolean(existing?.cancel_at_period_end) : false);

  const { data: sub, error: upsertErr } = await adminDb
    .from('subscriptions')
    .upsert(
      {
        org_id: orgId,
        plan: productPlan,
        status,
        provider: 'apple',
        provider_subscription_id: tx.originalTransactionId,
        provider_latest_transaction_id: tx.transactionId,
        current_period_start: tx.purchaseDate ? tx.purchaseDate.toISOString() : null,
        current_period_end: tx.expiresDate ? tx.expiresDate.toISOString() : null,
        cancel_at_period_end: cancelAtPeriodEnd,
      },
      { onConflict: 'org_id' },
    )
    .select('id')
    .single();
  if (upsertErr || !sub) throw new Error(upsertErr?.message ?? 'Failed to upsert apple subscription');

  if (orgPlan) {
    const { error: orgErr } = await adminDb
      .from('organizations')
      .update(status === 'active' ? { plan: orgPlan, trial_ends_at: null } : { plan: orgPlan })
      .eq('id', orgId);
    if (orgErr) throw new Error(orgErr.message);
  }

  if (status === 'active') {
    const { error: invoiceErr } = await adminDb.from('invoices').insert({
      org_id: orgId,
      subscription_id: (sub as { id: string }).id,
      amount_cents: 0, // Apple cobra y liquida; el monto real está en App Store Connect.
      currency: 'COP',
      status: 'paid',
      provider: 'apple',
      provider_invoice_id: `apple_${tx.transactionId}`,
      paid_at: now.toISOString(),
      period_start: tx.purchaseDate ? tx.purchaseDate.toISOString() : null,
      period_end: tx.expiresDate ? tx.expiresDate.toISOString() : null,
    });
    if (invoiceErr && invoiceErr.code !== '23505') throw new Error(invoiceErr.message);
  }
}
