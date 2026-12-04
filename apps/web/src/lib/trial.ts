import { effectiveTier, isTrialActive, type Organization } from '@sellio/domain';
import type { Tier } from '@/components/cards/card-renderer';

export const TRIAL_DAYS = 20;

/** Fin de la prueba gratis para una organización nueva creada en `now`. */
export function trialEndDate(now: Date = new Date()): Date {
  return new Date(now.getTime() + TRIAL_DAYS * 24 * 60 * 60 * 1000);
}

/** Tier de funciones: Elite durante la prueba vigente (prueba inversa), después el del plan. */
export function getEffectiveTier(org: Organization): Tier {
  return effectiveTier(org);
}

export function isTrialRunning(org: Organization): boolean {
  return isTrialActive(org);
}

export function getTrialDaysLeft(org: Organization): number | null {
  if (org.plan !== 'free' || !org.trialEndsAt) return null;
  const msLeft = org.trialEndsAt.getTime() - Date.now();
  if (msLeft <= 0) return 0;
  return Math.ceil(msLeft / (1000 * 60 * 60 * 24));
}

/** La prueba terminó y el plan es free. Ya no bloquea nada: solo cambia textos. */
export function isTrialExpired(org: Organization): boolean {
  if (org.plan !== 'free') return false;
  if (!org.trialEndsAt) return false;
  return new Date() >= org.trialEndsAt;
}
