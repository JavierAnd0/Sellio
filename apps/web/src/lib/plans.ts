import type { OrgPlan } from '@sellio/db';

import { TRIAL_DAYS } from './trial';

/**
 * Clientes registrados que permite cada plan (null = sin límite). Úsala en vez
 * de repetir números: el menú lateral decía 500 para el plan gratis y Clientes, 50.
 */
export const PLAN_CUSTOMER_LIMIT: Record<OrgPlan, number | null> = {
  free: 50,
  basic: 500,
  elite: null,
  enterprise: null,
};

/**
 * Tarjetas activas que permite cada plan (null = sin límite). La misma cifra
 * la usan el servidor al crear tarjetas, el menú lateral y las páginas de precios.
 */
export const PLAN_CARD_LIMIT: Record<OrgPlan, number | null> = {
  free: 1,
  basic: 3,
  elite: null,
  enterprise: null,
};

/**
 * Lo que incluye cada plan, tal como lo leen el comercio en la landing y en
 * Ajustes → Facturación. Solo lo que el producto hace hoy: nada de sucursales,
 * API ni soporte 24/7 mientras no existan.
 */
export const PLAN_FEATURES: Record<'free' | 'basic' | 'elite', string[]> = {
  free: [
    `${PLAN_CARD_LIMIT.free} tarjeta de puntos`,
    `Hasta ${PLAN_CUSTOMER_LIMIT.free} clientes registrados`,
    `Diseños del plan Basic durante ${TRIAL_DAYS} días`,
    'Soporte por correo',
  ],
  basic: [
    `${PLAN_CARD_LIMIT.basic} tarjetas de puntos`,
    `Hasta ${PLAN_CUSTOMER_LIMIT.basic} clientes registrados`,
    'Resumen de clientes y visitas en el inicio',
    'Soporte por correo prioritario',
  ],
  elite: [
    'Tarjetas de puntos ilimitadas',
    'Clientes registrados ilimitados',
    'Analytics con cohortes de retención',
    'Campañas que llegan al Wallet de tus clientes',
    'Soporte por correo prioritario',
  ],
};
