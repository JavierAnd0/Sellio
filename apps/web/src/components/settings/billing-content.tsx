'use client';

import { useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Alert, cn } from '@sellio/ui';
import { Check, Loader2 } from 'lucide-react';

import { createCheckoutSessionAction } from '@/actions/billing/billing.actions';
import { PLAN_FEATURES, TRIAL_ENDED_MESSAGE, formatPlanPrice } from '@/lib/plans';

interface BillingContentProps {
  currentPlan: string;
  /** El plan lo cobra App Store: no se ofrece pagar con Wompi para no cobrar dos veces. */
  managedByAppStore?: boolean;
  /** La prueba de Elite terminó y el negocio sigue en el plan Gratis. */
  trialEnded?: boolean;
}

export function BillingContent({ currentPlan, managedByAppStore = false, trialEnded = false }: BillingContentProps) {
  const [activeTab, setActiveTab] = useState('plan');
  const [loadingPlan, setLoadingPlan] = useState<'basic' | 'elite' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const searchParams = useSearchParams();
  const sessionSuccess = searchParams.get('session') === 'success';
  const sessionCancel = searchParams.get('session') === 'cancel';

  const handleUpgrade = async (planId: 'basic' | 'elite') => {
    setLoadingPlan(planId);
    setError(null);

    try {
      const result = await createCheckoutSessionAction(planId);
      if (result.ok) {
        window.location.href = result.url;
      } else {
        setError(result.error);
        setLoadingPlan(null);
      }
    } catch (err: any) {
      setError(err?.message || 'Error al iniciar el checkout de Wompi.');
      setLoadingPlan(null);
    }
  };

  return (
    <div className="rounded-2xl bg-surface border border-border/10 p-5 sm:p-8">
      <div className="mb-8">
        <h2 className="font-display text-2xl font-extrabold tracking-tight text-fg mb-1">
          Facturación
        </h2>
        <p className="text-base text-muted">
          Gestiona tu plan, método de pago y facturas.
        </p>
      </div>

      {sessionSuccess && (
        <Alert variant="success" className="mb-6">
          ¡Pago realizado con éxito! Tu suscripción se actualizará en unos instantes.
        </Alert>
      )}

      {sessionCancel && (
        <Alert variant="error" className="mb-6">
          El proceso de pago fue cancelado. No se realizaron cobros.
        </Alert>
      )}

      {trialEnded && (
        <Alert variant="info" className="mb-6">
          {TRIAL_ENDED_MESSAGE}
        </Alert>
      )}

      {error && (
        <Alert variant="error" className="mb-6">
          {error}
        </Alert>
      )}

      {/* Tabs */}
      <div className="inline-flex max-w-full overflow-x-auto bg-surface-2 rounded-xl p-1.5 mb-8 sm:mb-10">
        <button
          onClick={() => setActiveTab('plan')}
          className={cn(
            "whitespace-nowrap px-3 py-2.5 text-sm font-semibold rounded-lg transition-colors sm:px-4 sm:text-base xl:px-6",
            activeTab === 'plan' 
              ? "bg-surface text-fg"
              : "text-muted hover:text-fg"
          )}
        >
          Plan
        </button>
        <button
          onClick={() => setActiveTab('payment')}
          className={cn(
            "whitespace-nowrap px-3 py-2.5 text-sm font-semibold rounded-lg transition-colors sm:px-4 sm:text-base xl:px-6",
            activeTab === 'payment' 
              ? "bg-surface text-fg"
              : "text-muted hover:text-fg"
          )}
        >
          Método de pago
        </button>
        <button
          onClick={() => setActiveTab('invoices')}
          className={cn(
            "whitespace-nowrap px-3 py-2.5 text-sm font-semibold rounded-lg transition-colors sm:px-4 sm:text-base xl:px-6",
            activeTab === 'invoices' 
              ? "bg-surface text-fg"
              : "text-muted hover:text-fg"
          )}
        >
          Facturas
        </button>
      </div>

      {activeTab === 'plan' && (
        <div>
          {managedByAppStore && (
            <Alert variant="info" className="mb-6">
              Tu plan se paga con App Store. Para cambiarlo o cancelarlo, ve a Ajustes → Apple ID → Suscripciones en tu iPhone.
            </Alert>
          )}
          {/* Planes en filas: el panel deja ~640 px y tres columnas no caben. Precio y ventajas van lado a lado solo desde xl; antes las ventajas quedaban de una palabra por línea. */}
          <div className="flex flex-col gap-4">
            {PLANS.map((plan) => {
              const isCurrent = currentPlan === plan.id;
              const paid = plan.id !== 'free';
              return (
                <section
                  key={plan.id}
                  aria-label={`Plan ${plan.name}`}
                  className={cn(
                    'grid gap-6 rounded-2xl border p-6 xl:grid-cols-[minmax(0,15rem)_1fr]',
                    isCurrent ? 'border-2 border-fg bg-surface' : 'border-border/20',
                  )}
                >
                  <div className="flex flex-col">
                    <div className="flex items-center gap-3">
                      <h3 className="font-display text-lg font-bold text-fg">{plan.name}</h3>
                      {isCurrent && (
                        <span className="rounded-full bg-fg px-2 py-0.5 text-xs font-semibold text-bg">Actual</span>
                      )}
                    </div>
                    <p className="mt-3 flex flex-wrap items-baseline gap-x-1">
                      <span className="text-lg font-bold text-muted">$</span>
                      <span className="text-4xl font-black leading-none tracking-tight text-fg tabular-nums">
                        {plan.price}
                      </span>
                      <span className="font-medium text-muted">/mes</span>
                    </p>

                    {paid ? (
                      <button
                        type="button"
                        onClick={() => handleUpgrade(plan.id as 'basic' | 'elite')}
                        disabled={isCurrent || loadingPlan !== null || managedByAppStore}
                        className={cn(
                          'mt-5 flex w-full items-center justify-center gap-2 rounded-xl py-3 text-base font-bold transition-colors',
                          isCurrent || managedByAppStore
                            ? 'cursor-not-allowed bg-surface-2 text-muted'
                            : 'bg-coral-deep text-white hover:bg-coral-deeper active:scale-[0.98]',
                        )}
                      >
                        {loadingPlan === plan.id && <Loader2 size={16} className="animate-spin" />}
                        {isCurrent ? 'Plan actual' : managedByAppStore ? 'Se cambia en tu iPhone' : 'Pagar con Wompi'}
                      </button>
                    ) : (
                      !isCurrent && <p className="mt-5 text-sm text-muted">Incluido sin pagar</p>
                    )}
                  </div>

                  <ul className="space-y-3 xl:pt-1">
                    {PLAN_FEATURES[plan.id].map((f) => (
                      <FeatureItem key={f} text={f} />
                    ))}
                  </ul>
                </section>
              );
            })}
          </div>
        </div>
      )}

      {activeTab === 'payment' && (
        <div className="py-10 text-center text-muted">
          <p>Configuración de método de pago automático administrado directamente por Wompi al realizar tu pago.</p>
        </div>
      )}

      {activeTab === 'invoices' && (
        <div className="py-10 text-center text-muted">
          <p>No tienes facturas generadas. Tus facturas se mostrarán aquí una vez realices tu primer pago.</p>
        </div>
      )}
    </div>
  );
}

const PLANS = [
  { id: 'free', name: 'Gratis', price: formatPlanPrice('free') },
  { id: 'basic', name: 'Basic', price: formatPlanPrice('basic') },
  { id: 'elite', name: 'Elite', price: formatPlanPrice('elite') },
] as const;

function FeatureItem({ text }: { text: string }) {
  return (
    <li className="flex items-start gap-2.5">
      <Check size={16} strokeWidth={2.5} className="mt-0.5 shrink-0 text-coral" aria-hidden />
      <span className="text-base leading-snug text-fg">{text}</span>
    </li>
  );
}
