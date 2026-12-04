import Link from 'next/link';
import type { OrgPlan } from '@sellio/db';

import { PLAN_CUSTOMER_LIMIT, PLAN_LABEL, customerCapState } from '@/lib/plans';

/**
 * Texto del aviso de cupo de clientes, o null si no hay que avisar. Mismo
 * texto en la app iOS (`HomeViewModel.capBanner`).
 */
export function customerCapMessage(plan: OrgPlan, count: number): { tone: 'near' | 'over'; text: string } | null {
  const state = customerCapState(plan, count);
  const limit = PLAN_CUSTOMER_LIMIT[plan];
  if (state === 'near' && limit !== null) {
    return {
      tone: 'near',
      text: `Llevas ${count.toLocaleString('es-CO')} de ${limit.toLocaleString('es-CO')} clientes del plan ${PLAN_LABEL[plan]}.`,
    };
  }
  if (state === 'over' || state === 'blocked') {
    return { tone: 'over', text: 'Llegaste al tope: los próximos clientes nuevos no podrán inscribirse. Mejora tu plan.' };
  }
  return null;
}

/** Aviso al dueño o admin cuando se acerca o pasa el tope de clientes del plan. */
export function CustomerCapBanner({ plan, count }: { plan: OrgPlan; count: number }) {
  const message = customerCapMessage(plan, count);
  if (!message) return null;
  const strong = message.tone === 'over';
  return (
    <div
      role={strong ? 'alert' : 'status'}
      className={`flex flex-col items-start justify-between gap-3 rounded-xl border bg-surface p-4 sm:flex-row sm:items-center md:px-6 ${
        strong ? 'border-coral/40' : 'border-border/10'
      }`}
    >
      <p className={`text-pretty text-sm font-semibold ${strong ? 'text-fg' : 'text-muted'}`}>{message.text}</p>
      <Link
        href="/app/settings/billing"
        className={`inline-flex min-h-11 shrink-0 items-center rounded-xl px-4 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral md:min-h-10 ${
          strong ? 'bg-coral-deep text-white hover:bg-coral-deeper' : 'border border-border/20 text-fg hover:bg-surface-2'
        }`}
      >
        Ver planes
      </Link>
    </div>
  );
}
