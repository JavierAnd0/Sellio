import type { OrgPlan } from '@sellio/db';

/**
 * Clientes registrados que permite cada plan (null = sin límite). Fuente:
 * la pantalla de facturación (settings/billing-content.tsx). Úsala en vez de
 * repetir números: el menú lateral decía 500 para el plan gratis y Clientes, 50.
 */
export const PLAN_CUSTOMER_LIMIT: Record<OrgPlan, number | null> = {
  free: 50,
  basic: 500,
  elite: null,
  enterprise: null,
};
