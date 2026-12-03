'use client';

import { useEffect, useState } from 'react';
import { checkNpsEligibility, submitNpsResponse } from '@/actions/nps/nps.actions';
import type { NpsEligibility } from '@/actions/nps/nps.actions';

const DISMISSED_KEY = 'nps_dismissed_until';

export function NpsSurvey() {
  const [eligibility, setEligibility] = useState<NpsEligibility | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let dismissedUntil: string | null = null;
    try {
      dismissedUntil = localStorage.getItem(DISMISSED_KEY);
    } catch {
      /* sin almacenamiento: se pregunta igual */
    }
    if (dismissedUntil && Date.now() < Number(dismissedUntil)) return;
    checkNpsEligibility().then(setEligibility);
  }, []);

  const handleDismiss = () => {
    try {
      localStorage.setItem(DISMISSED_KEY, String(Date.now() + 7 * 24 * 60 * 60 * 1000));
    } catch {
      /* no se recuerda; se oculta igual en esta visita */
    }
    setEligibility({ shouldShow: false });
  };

  const handleSubmit = async () => {
    if (selected === null) return;
    setSubmitting(true);
    setFailed(false);
    const result = await submitNpsResponse(selected).catch(() => ({ ok: false as const }));
    if (!result.ok) setFailed(true);
    if (result.ok) {
      setDone(true);
      setTimeout(() => setEligibility({ shouldShow: false }), 2500);
    }
    setSubmitting(false);
  };

  if (!eligibility?.shouldShow) return null;

  const focusRing =
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral focus-visible:ring-offset-2 focus-visible:ring-offset-surface';

  if (done) {
    return (
      <div
        role="status"
        className="rounded-xl border border-border/10 bg-surface p-5 text-sm font-semibold text-fg md:p-7"
      >
        Gracias por tu respuesta.
      </div>
    );
  }

  return (
    <section
      aria-labelledby="nps-question"
      // Tarjeta al final del inicio, no barra fija: nunca tapa la caja.
      className="rounded-xl border border-border/10 bg-surface p-5 md:p-7"
    >
      <div className="flex flex-col gap-4">
        <div className="shrink-0">
          <p id="nps-question" className="text-sm font-semibold text-fg">
            ¿Qué tan probable es que recomiendes Sellio?
          </p>
          <p className="text-xs text-muted">0 es nada probable, 10 es muy probable.</p>
        </div>

        <div role="radiogroup" aria-labelledby="nps-question" className="grid grid-cols-6 gap-1 sm:flex">
          {Array.from({ length: 11 }, (_, i) => (
            <button
              key={i}
              type="button"
              role="radio"
              aria-checked={selected === i}
              // Grupo de radio: una sola parada de Tab y flechas para moverse.
              tabIndex={selected === i || (selected === null && i === 0) ? 0 : -1}
              onClick={() => setSelected(i)}
              onKeyDown={(e) => {
                const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
                if (!step) return;
                e.preventDefault();
                const next = (i + step + 11) % 11;
                setSelected(next);
                const group = e.currentTarget.parentElement;
                (group?.children[next] as HTMLElement | undefined)?.focus();
              }}
              className={`h-11 min-w-11 rounded-lg border text-sm font-bold tabular-nums transition-colors sm:w-11 md:h-10 md:min-w-10 md:w-10 ${focusRing} ${
                selected === i
                  ? 'border-fg bg-fg text-bg'
                  : 'border-border/15 text-fg hover:border-border/30 hover:bg-surface-2'
              }`}
            >
              {i}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleSubmit}
            disabled={selected === null || submitting}
            className={`inline-flex min-h-11 items-center rounded-xl border border-border/15 px-4 text-sm font-semibold text-fg transition-colors hover:border-border/30 hover:bg-surface-2 disabled:opacity-50 md:min-h-10 ${focusRing}`}
          >
            {submitting ? 'Enviando…' : failed ? 'Reintentar' : 'Enviar'}
          </button>
          <button
            type="button"
            onClick={handleDismiss}
            className={`inline-flex min-h-11 items-center rounded-xl px-3 text-sm font-medium text-muted transition-colors hover:text-fg md:min-h-10 ${focusRing}`}
          >
            Después
          </button>
        </div>
        {failed && (
          <p role="alert" className="text-sm font-medium text-fg">
            No se envió. Revisa la conexión y vuelve a intentar.
          </p>
        )}
      </div>
    </section>
  );
}
