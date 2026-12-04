import { loadAnalytics } from '@/lib/analytics/compute';
import { getMobileContext } from '@/lib/mobile/context';
import { mobileError, mobileJson } from '@/lib/mobile/http';
import { hasEliteFeatures } from '@/lib/plans';
import { getEffectiveTier } from '@/lib/trial';

export async function GET(request: Request) {
  try {
    const result = await getMobileContext(request);
    if (!result.ok) return result.response;
    const { ctx } = result;

    if (ctx.role === 'cashier') {
      return mobileError('forbidden', 'Tu rol no tiene acceso a estas cifras.', 403);
    }
    // Misma condición que `hasAnalytics` en la página de analíticas de la web (Elite, o la prueba).
    if (!hasEliteFeatures(getEffectiveTier(ctx.org))) {
      return mobileError('plan_required', 'Las estadísticas avanzadas son del plan Elite.', 403);
    }

    return mobileJson(await loadAnalytics(ctx.db, ctx.org.id, new Date()));
  } catch (err) {
    console.error('[mobile GET /analytics]', err);
    return mobileError('server_error', 'No pudimos cargar tus estadísticas. Intenta de nuevo.', 500);
  }
}
