/**
 * Reglas de los planes: fuente única para la web, la app de tarjetas y la API
 * móvil. Ningún otro archivo debe repetir estos números.
 *
 * Modelo: los primeros días (prueba) el negocio usa Elite; después queda en el
 * plan Gratis para siempre, con tope de clientes. El panel nunca se bloquea.
 */

export type PlanId = 'free' | 'basic' | 'elite' | 'enterprise';
/** Nivel de funciones (diseños, estadísticas, campañas). */
export type PlanTier = PlanId;

/** Tarjetas que permite cada plan (null = sin límite). Se rige por el plan, no por el tier: la prueba también tiene 1. */
/**
 * Precio mensual en pesos colombianos. Es la única fuente: lo que se cobra
 * (packages/payments, Wompi) y lo que se muestra (web) salen de aquí.
 */
export const PLAN_PRICE_COP = { free: 0, basic: 35_000, elite: 95_000 } as const;

export type PaidPlanId = 'basic' | 'elite';

/** Monto para el cobro, en centavos (así lo pide Wompi). */
export function planAmountInCents(plan: PaidPlanId): number {
  return PLAN_PRICE_COP[plan] * 100;
}

export const PLAN_CARD_LIMIT: Record<PlanId, number | null> = {
  free: 1,
  basic: 3,
  elite: null,
  enterprise: null,
};

/** Clientes registrados por negocio (tabla `customers` de la org). null = sin límite. */
export const PLAN_CUSTOMER_LIMIT: Record<PlanId, number | null> = {
  free: 50,
  basic: 500,
  elite: null,
  enterprise: null,
};

/** Margen sobre el tope antes del corte duro (free: corte en 60; basic: en 550). */
export const PLAN_CUSTOMER_GRACE: Record<PlanId, number | null> = {
  free: 10,
  basic: 50,
  elite: null,
  enterprise: null,
};

/** Desde qué fracción del tope se avisa al dueño. */
export const CUSTOMER_NEAR_RATIO = 0.8;

export type CustomerCapState = 'ok' | 'near' | 'over' | 'blocked';

export function cardLimit(plan: PlanId): number | null {
  return PLAN_CARD_LIMIT[plan];
}

/** Corte duro: con este número de clientes ya no entra ninguno nuevo. null = sin límite. */
export function customerHardCap(plan: PlanId): number | null {
  const limit = PLAN_CUSTOMER_LIMIT[plan];
  if (limit === null) return null;
  return limit + (PLAN_CUSTOMER_GRACE[plan] ?? 0);
}

/**
 * Estado del cupo de clientes con `count` clientes registrados:
 * `near` desde el 80 % del tope, `over` del tope al final del margen,
 * `blocked` desde el corte duro (tope + margen).
 */
export function customerCapState(plan: PlanId, count: number): CustomerCapState {
  const limit = PLAN_CUSTOMER_LIMIT[plan];
  const hardCap = customerHardCap(plan);
  if (limit === null || hardCap === null) return 'ok';
  if (count >= hardCap) return 'blocked';
  if (count >= limit) return 'over';
  if (count >= Math.ceil(limit * CUSTOMER_NEAR_RATIO)) return 'near';
  return 'ok';
}

/**
 * ¿Puede entrar un cliente nuevo cuando hay `count`? Entra si con él el negocio
 * no llega al corte duro (free: hasta 59; el 60 se rechaza). Los clientes ya
 * registrados nunca pasan por aquí.
 */
export function canEnrollNewCustomer(plan: PlanId, count: number): boolean {
  return customerCapState(plan, count + 1) !== 'blocked';
}

/**
 * Máximo de clientes que puede llegar a tener el negocio tras inscribir uno
 * nuevo uno por uno (QR del local o panel): el corte duro menos uno.
 * null = sin límite. Es lo que recibe la RPC `enroll_customer`.
 */
export function maxCustomersForEnrollment(plan: PlanId): number | null {
  const hardCap = customerHardCap(plan);
  return hardCap === null ? null : hardCap - 1;
}

/**
 * Freno a las inscripciones NUEVAS por el QR público (los clientes ya
 * inscritos nunca se frenan). Evita que un script llene el cupo de un negocio.
 * Ambas son ventanas fijas de `windowSeconds`.
 * - por negocio: como mucho `max` clientes nuevos. Solo en planes con tope de
 *   clientes (ver checkInOrgThrottle): en un plan ilimitado no protege ningún
 *   cupo y le daría a un atacante una forma de frenar altas reales;
 * - por IP: como mucho `max` clientes nuevos, en todos los planes
 *   (alto a propósito: en un local muchos clientes comparten el wifi).
 */
export const CHECKIN_NEW_CUSTOMER_THROTTLE = {
  perOrg: { max: 20, windowSeconds: 10 * 60 },
  perIp: { max: 30, windowSeconds: 60 * 60 },
} as const;

/** Freno por negocio del check-in: solo si el plan tiene tope de clientes. */
export function checkInOrgThrottle(plan: PlanId): { max: number; windowSeconds: number } | null {
  return PLAN_CUSTOMER_LIMIT[plan] === null ? null : CHECKIN_NEW_CUSTOMER_THROTTLE.perOrg;
}

export interface TrialInfo {
  plan: PlanId;
  trialEndsAt?: Date | null;
}

export function isTrialActive(org: TrialInfo, now: Date = new Date()): boolean {
  return org.plan === 'free' && !!org.trialEndsAt && now < org.trialEndsAt;
}

/** Durante la prueba vigente el negocio usa Elite; después, el tier de su plan. */
export function effectiveTier(org: TrialInfo, now: Date = new Date()): PlanTier {
  if (org.plan !== 'free') return org.plan;
  return isTrialActive(org, now) ? 'elite' : 'free';
}

/** La marca "Hecho con Sellio" se muestra solo en el plan Gratis (sin prueba vigente). */
export function showsSellioBrand(tier: PlanTier): boolean {
  return tier === 'free';
}

/** Estadísticas avanzadas y campañas. */
export function hasEliteFeatures(tier: PlanTier): boolean {
  return tier === 'elite' || tier === 'enterprise';
}

export const SELLIO_BRAND_TEXT = 'Hecho con Sellio';
export const SELLIO_LANDING_URL = 'https://sellio.co';
