/**
 * Reglas de los planes. Los números viven en `@sellio/domain` (los usa también
 * apps/cards); aquí se reexportan para la web y se arman los textos de venta.
 * No repitas números: usa estas constantes.
 */
import { PLAN_CARD_LIMIT, PLAN_CUSTOMER_LIMIT, PLAN_PRICE_COP, type PlanId } from '@sellio/domain';

import { TRIAL_DAYS } from './trial';

export {
  CUSTOMER_NEAR_RATIO,
  PLAN_CARD_LIMIT,
  PLAN_CUSTOMER_GRACE,
  PLAN_CUSTOMER_LIMIT,
  SELLIO_BRAND_TEXT,
  SELLIO_LANDING_URL,
  CHECKIN_NEW_CUSTOMER_THROTTLE,
  canEnrollNewCustomer,
  cardLimit,
  customerCapState,
  customerHardCap,
  hasEliteFeatures,
  maxCustomersForEnrollment,
  showsSellioBrand,
  type CustomerCapState,
  type PlanId,
} from '@sellio/domain';

const n = (value: number) => value.toLocaleString('es-CO');

/** "35.000" (sin signo, para tipografía grande). */
export function formatPlanPrice(plan: keyof typeof PLAN_PRICE_COP): string {
  return n(PLAN_PRICE_COP[plan]);
}

export const BILLING_PATH = '/app/settings/billing';

/**
 * Aviso cuando una opción del diseño es de un plan superior. Si acepta, abre
 * Facturación en otra pestaña: el diseño a medio hacer no se pierde.
 */
export function askToUpgrade(required: 'basic' | 'elite'): void {
  const name = required === 'basic' ? 'Basic' : 'Elite';
  const ok = window.confirm(`Esta opción es del plan ${name} ($${formatPlanPrice(required)} COP al mes). ¿Ver los planes?`);
  if (ok) window.open(BILLING_PATH, '_blank', 'noopener');
}

/** Nombre del plan para el comerciante. */
export const PLAN_LABEL: Record<PlanId, string> = {
  free: 'Gratis',
  basic: 'Basic',
  elite: 'Elite',
  enterprise: 'Enterprise',
};

function cardsLine(plan: PlanId): string {
  const limit = PLAN_CARD_LIMIT[plan];
  if (limit === null) return 'Tarjetas ilimitadas';
  return limit === 1 ? '1 tarjeta de lealtad' : `${n(limit)} tarjetas de lealtad`;
}

function customersLine(plan: PlanId): string {
  const limit = PLAN_CUSTOMER_LIMIT[plan];
  return limit === null ? 'Clientes ilimitados' : `Hasta ${n(limit)} clientes`;
}

/**
 * Lo que incluye cada plan a la venta. Mismo texto en la landing y en
 * Facturación (y en la app iOS, que lo copia en `PlanView.features`).
 * Solo funciones que existen: Wallet (Apple y Google), diseños por plan,
 * inicio con estadísticas para todos, estadísticas avanzadas y campañas en Elite.
 */
export const PLAN_FEATURES: Record<'free' | 'basic' | 'elite', string[]> = {
  free: [cardsLine('free'), customersLine('free'), 'Apple Wallet y Google Wallet', '“Hecho con Sellio” en la tarjeta'],
  basic: [cardsLine('basic'), customersLine('basic'), 'Más diseños para tu tarjeta', 'Estadísticas del panel', 'Sin la marca Sellio'],
  elite: [
    cardsLine('elite'),
    customersLine('elite'),
    'Todos los diseños, incluidos los Elite',
    'Campañas a Apple Wallet y Google Wallet',
    'Estadísticas avanzadas',
  ],
};

/** Línea sobre los planes (landing). */
export const TRIAL_PITCH = `Empieza con ${TRIAL_DAYS} días de Elite gratis. Sin tarjeta de crédito.`;

/** Aviso al terminar la prueba (Facturación y app iOS). */
export const TRIAL_ENDED_MESSAGE = `Tu prueba de Elite terminó. Sigues en el plan Gratis: ${cardsLine('free').replace(' de lealtad', '')} y ${customersLine('free').toLowerCase()}.`;
