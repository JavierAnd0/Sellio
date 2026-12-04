import { createAdminClient } from '@sellio/db/admin';
import { AppleVerificationError, planForProduct, verifyAppleTransaction } from '@sellio/payments/apple';

import { applyAppleTransaction } from '@/lib/billing/apple-sync';
import { getActiveBilling } from '@/lib/billing/billing-guard';
import { getMobileContext } from '@/lib/mobile/context';
import { mobileError, mobileJson } from '@/lib/mobile/http';
import { loadBillingSummary } from '@/lib/mobile/me';

const NOT_YOURS = 'Esta compra no pertenece a tu negocio.';
const INVALID = 'No pudimos confirmar la compra con Apple. Intenta de nuevo.';

export async function POST(request: Request) {
  try {
    const result = await getMobileContext(request);
    if (!result.ok) return result.response;
    const { ctx } = result;

    if (ctx.role !== 'owner') {
      return mobileError('forbidden', 'Solo el dueño del negocio puede cambiar el plan.', 403);
    }

    const body = (await request.json().catch(() => null)) as { signedTransaction?: unknown } | null;
    const signed = body?.signedTransaction;
    if (typeof signed !== 'string' || signed.length === 0) {
      return mobileError('invalid_input', INVALID, 422, 'signedTransaction');
    }

    let tx;
    try {
      tx = await verifyAppleTransaction(signed);
    } catch (err) {
      if (err instanceof AppleVerificationError) {
        console.warn('[mobile /billing/apple] Apple signature rejected:', err.message);
        return mobileError('invalid_input', INVALID, 422, 'signedTransaction');
      }
      throw err;
    }

    // El iPhone compra con appAccountToken = id de la org: así una compra no se puede usar en otro negocio.
    if (!tx.appAccountToken || tx.appAccountToken.toLowerCase() !== ctx.org.id.toLowerCase()) {
      return mobileError('forbidden', NOT_YOURS, 403);
    }
    if (!planForProduct(tx.productId)) {
      return mobileError('invalid_input', 'No reconocemos ese plan.', 422);
    }

    const admin = createAdminClient();

    // Una misma suscripción de Apple no puede pagar el plan de dos negocios.
    const { data: linked, error: linkedErr } = await admin
      .from('subscriptions')
      .select('org_id')
      .eq('provider', 'apple')
      .eq('provider_subscription_id', tx.originalTransactionId)
      .neq('org_id', ctx.org.id)
      .limit(1)
      .maybeSingle();
    if (linkedErr) throw new Error(linkedErr.message);
    if (linked) return mobileError('forbidden', NOT_YOURS, 403);

    const now = new Date();
    const active = await getActiveBilling(admin, ctx.org.id, now);
    if (active?.provider === 'wompi') {
      return mobileError(
        'managed_elsewhere',
        'Tu plan ya se paga desde la web. Puedes seguir usándolo aquí.',
        409,
      );
    }
    if (active?.provider === 'apple' && active.providerSubscriptionId !== tx.originalTransactionId) {
      return mobileError(
        'managed_elsewhere',
        'Tu negocio ya tiene una suscripción activa con otra cuenta de Apple.',
        409,
      );
    }

    await applyAppleTransaction(admin, ctx.org.id, tx, now);
    return mobileJson(await loadBillingSummary(ctx.org.id, now));
  } catch (err) {
    console.error('[mobile /billing/apple]', err);
    return mobileError('server_error', 'No pudimos activar tu plan. Intenta de nuevo.', 500);
  }
}
