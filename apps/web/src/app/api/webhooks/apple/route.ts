import { NextResponse } from 'next/server';
import * as Sentry from '@sentry/nextjs';

import { createAdminClient } from '@sellio/db/admin';
import { AppleVerificationError, verifyAppleNotification, type AppleTx } from '@sellio/payments/apple';

import { applyAppleTransaction, type AppleBillingEvent } from '@/lib/billing/apple-sync';

type AdminDb = ReturnType<typeof createAdminClient>;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Tipos de App Store Server Notifications V2 que cambian el plan, y lo que imponen. */
function eventFor(
  type: string,
  subtype: string | null,
): { event?: AppleBillingEvent; cancelAtPeriodEnd?: boolean } | null {
  switch (type) {
    case 'SUBSCRIBED':
    case 'DID_RENEW':
      // Una compra o una renovación implican renovación automática encendida.
      return { cancelAtPeriodEnd: false };
    case 'DID_CHANGE_RENEWAL_STATUS':
      // Apagar la renovación no quita el plan: sigue activo hasta el fin del periodo.
      if (subtype === 'AUTO_RENEW_DISABLED') return { cancelAtPeriodEnd: true };
      if (subtype === 'AUTO_RENEW_ENABLED') return { cancelAtPeriodEnd: false };
      return null;
    case 'DID_CHANGE_RENEWAL_PREF':
    case 'REFUND':
    case 'REVOKE':
      return {};
    case 'EXPIRED':
      return { event: 'expired' };
    case 'DID_FAIL_TO_RENEW':
      return { event: subtype === 'GRACE_PERIOD' ? 'grace_period' : 'billing_retry' };
    case 'GRACE_PERIOD_EXPIRED':
      return { event: 'billing_retry' };
    default:
      return null;
  }
}

async function findOrgId(db: AdminDb, tx: AppleTx): Promise<string | null> {
  const { data: sub, error: subErr } = await db
    .from('subscriptions')
    .select('org_id')
    .eq('provider', 'apple')
    .eq('provider_subscription_id', tx.originalTransactionId)
    .limit(1)
    .maybeSingle();
  if (subErr) throw new Error(subErr.message);
  if (sub) return (sub as { org_id: string }).org_id;

  if (!tx.appAccountToken || !UUID_RE.test(tx.appAccountToken)) return null;
  const { data: org, error: orgErr } = await db
    .from('organizations')
    .select('id')
    .eq('id', tx.appAccountToken)
    .maybeSingle();
  if (orgErr) throw new Error(orgErr.message);
  return org ? (org as { id: string }).id : null;
}

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => null)) as { signedPayload?: unknown } | null;
    if (typeof body?.signedPayload !== 'string' || body.signedPayload.length === 0) {
      return NextResponse.json({ error: 'Missing signedPayload' }, { status: 400 });
    }

    let notification;
    try {
      notification = await verifyAppleNotification(body.signedPayload);
    } catch (err) {
      if (err instanceof AppleVerificationError) {
        console.warn('[Apple Webhook] Signature verification failed:', err.message);
        Sentry.addBreadcrumb({ category: 'apple.webhook', level: 'warning', message: err.message });
        return NextResponse.json({ error: 'Invalid signature' }, { status: 401 });
      }
      throw err;
    }

    const { notificationUUID, type, subtype, transaction } = notification;
    const db = createAdminClient();

    // 1. Idempotencia (igual que Wompi): registrar sin procesar, procesar, marcar processed_at.
    const { data: existingEvent, error: findEventErr } = await db
      .from('webhook_events')
      .select('id, processed_at')
      .eq('provider', 'apple')
      .eq('event_id', notificationUUID)
      .maybeSingle();
    if (findEventErr) throw new Error(findEventErr.message);

    if (existingEvent) {
      if ((existingEvent as { processed_at: string | null }).processed_at) {
        console.log('[Apple Webhook] Notification already processed:', notificationUUID);
        return NextResponse.json({ ok: true, message: 'Already processed' });
      }
      console.log('[Apple Webhook] Retrying unprocessed notification:', notificationUUID);
    } else {
      const { error: insertErr } = await db.from('webhook_events').insert({
        provider: 'apple',
        event_id: notificationUUID,
        event_type: subtype ? `${type}:${subtype}` : type,
        payload: JSON.parse(JSON.stringify({ type, subtype, transaction })),
        processed_at: null,
      });
      if (insertErr) {
        if (insertErr.code !== '23505') throw new Error(insertErr.message);
        const { data: concurrent } = await db
          .from('webhook_events')
          .select('processed_at')
          .eq('provider', 'apple')
          .eq('event_id', notificationUUID)
          .maybeSingle();
        if ((concurrent as { processed_at: string | null } | null)?.processed_at) {
          return NextResponse.json({ ok: true, message: 'Already processed' });
        }
      }
    }

    // 2. Aplicar al plan
    const now = new Date();
    try {
      const options = eventFor(type, subtype);
      if (!options || !transaction) {
        console.log(`[Apple Webhook] Notification ${type} logged without plan changes`);
      } else {
        const orgId = await findOrgId(db, transaction);
        if (!orgId) {
          console.warn('[Apple Webhook] No org for transaction', {
            notificationUUID,
            originalTransactionId: transaction.originalTransactionId,
          });
        } else {
          await applyAppleTransaction(db, orgId, transaction, now, options);
        }
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error('[Apple Webhook] Business processing failed:', err);
      Sentry.captureException(err, { tags: { provider: 'apple' }, extra: { notificationUUID, type } });
      await db
        .from('webhook_events')
        .update({ error: message })
        .eq('provider', 'apple')
        .eq('event_id', notificationUUID);
      return NextResponse.json({ error: 'Business logic failure' }, { status: 500 });
    }

    // 3. Marcar procesada
    const { error: updateErr } = await db
      .from('webhook_events')
      .update({ processed_at: now.toISOString(), error: null })
      .eq('provider', 'apple')
      .eq('event_id', notificationUUID);
    if (updateErr) {
      console.error('[Apple Webhook] Error updating webhook event status:', updateErr);
      Sentry.captureException(updateErr, { tags: { provider: 'apple' }, extra: { notificationUUID } });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('[Apple Webhook] Fatal error:', err);
    Sentry.captureException(err, { tags: { provider: 'apple' } });
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
