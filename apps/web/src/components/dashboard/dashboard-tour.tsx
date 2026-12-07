'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { ChevronLeft, X } from 'lucide-react';

interface DashboardTourProps {
  orgName: string;
}

interface TourStep {
  title: string;
  body: string;
  /** Atajos de teclado: solo se muestran en computador. */
  keys?: [string, string][];
  /** Elemento a resaltar. Sin selector, el paso se muestra centrado. */
  selector?: string;
}

const ALL_STEPS = (orgName: string): TourStep[] => [
  {
    title: orgName ? `Así funciona el panel de ${orgName}` : 'Así funciona tu panel',
    body: 'Un recorrido corto por lo que vas a usar todos los días. Lo puedes cerrar cuando quieras y volver a abrirlo desde “Ayuda”.',
  },
  {
    selector: '#tour-card-banner',
    title: 'Atender a un cliente',
    body: 'Escribe el nombre o los últimos dígitos del teléfono. Desde la fila sumas puntos, canjeas el premio o deshaces un movimiento hecho por error.',
    keys: [
      ['/', 'abre el buscador'],
      ['Enter', 'suma al único resultado o abre su canje'],
      ['↑ ↓', 'pasan de fila en fila'],
      ['Esc', 'cancela un canje o borra la búsqueda'],
    ],
  },
  {
    selector: '#tour-stats',
    title: 'Tus cifras',
    body: 'Visitas de hoy, puntos sumados en la última semana y cuántos clientes volvieron dos veces o más en el último mes.',
  },
  {
    selector: '#tour-activity',
    title: 'Últimos movimientos',
    body: 'Lo último que pasó en la caja. Toca un movimiento y la caja busca a ese cliente.',
  },
  {
    selector: '#tour-sidebar',
    title: 'El menú',
    body: 'Tus tarjetas, la lista completa de clientes, las campañas y la analítica.',
  },
  {
    // En el celular el menú está cerrado: se señala el botón que lo abre.
    selector: '#open-nav',
    title: 'El menú',
    body: 'Tócalo para ver tus tarjetas, la lista completa de clientes, las campañas y la analítica.',
  },
];

/** Sin clientes la caja no muestra el buscador: no se explican atajos que no hay. */
const EMPTY_TILL_STEP: TourStep = {
  selector: '#tour-card-banner',
  title: 'Atender a un cliente',
  body: 'Aquí atiendes en el mostrador. Cuando tu primer cliente escanee el QR del póster, aparece un buscador: lo encuentras por nombre o por los últimos dígitos del teléfono y le sumas o canjeas desde su fila.',
};

function hasCustomerSearch(): boolean {
  return document.querySelector('#tour-card-banner input[type="search"]') !== null;
}

const GAP = 12;
const PAD = 8;

const focusRing =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral focus-visible:ring-offset-2 focus-visible:ring-offset-surface';

function visibleTarget(selector: string): Element | null {
  const el = document.querySelector(selector);
  if (!el) return null;
  const rect = el.getBoundingClientRect();
  // Con tamaño, dentro de la pantalla y visible (el menú cerrado del celular queda fuera).
  const onScreen = rect.right > 0 && rect.left < window.innerWidth;
  return rect.width > 0 && rect.height > 0 && onScreen && getComputedStyle(el).visibility !== 'hidden'
    ? el
    : null;
}

/**
 * Recorrido guiado del inicio. Solo se abre con el botón "Ayuda"; nunca tapa
 * la caja por su cuenta. Se salta los pasos cuyo elemento no está en pantalla.
 */
export function DashboardTour({ orgName }: DashboardTourProps) {
  const [steps, setSteps] = useState<TourStep[] | null>(null);
  const [index, setIndex] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const [placement, setPlacement] = useState<CSSProperties>({});
  const [isMobile, setIsMobile] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);

  const open = steps !== null;
  const step = steps?.[index];

  const close = useCallback(() => {
    setSteps(null);
    setRect(null);
    returnFocus.current?.focus();
  }, []);

  // Se abre solo a pedido (botón "Ayuda").
  useEffect(() => {
    const start = () => {
      returnFocus.current = document.activeElement as HTMLElement | null;
      setSteps(
        ALL_STEPS(orgName)
          .filter((s) => !s.selector || visibleTarget(s.selector))
          .map((s) => (s.selector === '#tour-card-banner' && !hasCustomerSearch() ? EMPTY_TILL_STEP : s)),
      );
      setIndex(0);
    };
    window.addEventListener('start-sellio-tour', start);
    return () => window.removeEventListener('start-sellio-tour', start);
  }, [orgName]);

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 768);
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  // Lleva el elemento a la vista y sigue su posición (también si el panel tiene su propio scroll).
  useEffect(() => {
    if (!step) return;
    if (!step.selector) {
      setRect(null);
      return;
    }
    const el = visibleTarget(step.selector);
    if (!el) {
      setRect(null);
      return;
    }
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    // En el celular, arriba: la hoja del recorrido va abajo y no tapa el comienzo del elemento.
    el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: window.innerWidth < 768 ? 'start' : 'center' });

    let frame = 0;
    const measure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setRect(el.getBoundingClientRect()));
    };
    measure();
    const settle = setTimeout(measure, 400);
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, { capture: true, passive: true });
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(settle);
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, { capture: true });
    };
  }, [step]);

  // Coloca la tarjeta debajo o encima del elemento, sin taparlo cuando cabe.
  useLayoutEffect(() => {
    const box = dialogRef.current;
    if (!box || !rect || isMobile) {
      setPlacement({});
      return;
    }
    const h = box.offsetHeight;
    const w = box.offsetWidth;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const left = Math.min(Math.max(16, rect.left), vw - w - 16);
    if (rect.bottom + PAD + GAP + h <= vh - 16) {
      setPlacement({ top: rect.bottom + PAD + GAP, left });
    } else if (rect.top - PAD - GAP - h >= 16) {
      setPlacement({ top: rect.top - PAD - GAP - h, left });
    } else {
      setPlacement({ bottom: 24, right: 24 });
    }
  }, [rect, isMobile, index]);

  // Foco en el título de cada paso, para que el lector de pantalla lo anuncie.
  useEffect(() => {
    if (open) headingRef.current?.focus();
  }, [open, index]);

  // Teclado: Esc cierra, flechas avanzan y retroceden, Tab no sale del diálogo.
  useEffect(() => {
    if (!open || !steps) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        close();
      } else if (e.key === 'ArrowRight') {
        setIndex((i) => Math.min(i + 1, steps.length - 1));
      } else if (e.key === 'ArrowLeft') {
        setIndex((i) => Math.max(i - 1, 0));
      } else if (e.key === 'Tab' && dialogRef.current) {
        const items = dialogRef.current.querySelectorAll<HTMLElement>('button, [href], [tabindex]:not([tabindex="-1"])');
        const first = items[0];
        const last = items[items.length - 1];
        if (!first || !last) return;
        if (e.shiftKey && (document.activeElement === first || document.activeElement === headingRef.current)) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, steps, close]);

  if (!open || !steps || !step) return null;

  const isLast = index === steps.length - 1;
  const centered = !rect;

  return (
    <>
      {/* Fondo: oscurece todo menos el elemento del paso. Tocarlo cierra el recorrido. */}
      <div className="fixed inset-0 z-40" onClick={close} aria-hidden>
        {rect ? (
          <svg className="h-full w-full">
            <defs>
              <mask id="tour-mask">
                <rect width="100%" height="100%" fill="white" />
                <rect
                  x={rect.left - PAD}
                  y={rect.top - PAD}
                  width={rect.width + PAD * 2}
                  height={rect.height + PAD * 2}
                  rx="14"
                  fill="black"
                />
              </mask>
            </defs>
            <rect width="100%" height="100%" fill="rgba(13, 11, 9, 0.72)" mask="url(#tour-mask)" />
          </svg>
        ) : (
          <div className="h-full w-full bg-[rgba(13,11,9,0.72)]" />
        )}
      </div>
      {rect && (
        <div
          aria-hidden
          className="pointer-events-none fixed z-40 rounded-[14px] ring-2 ring-fg/70"
          style={{
            top: rect.top - PAD,
            left: rect.left - PAD,
            width: rect.width + PAD * 2,
            height: rect.height + PAD * 2,
          }}
        />
      )}

      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-title"
        aria-describedby="tour-body"
        style={centered || isMobile ? undefined : placement}
        className={[
          'fixed z-50 flex flex-col gap-4 rounded-2xl border border-border/15 bg-surface p-5',
          isMobile
            ? rect && rect.top > window.innerHeight * 0.4
              ? // El elemento quedó en la mitad de abajo: la hoja va arriba.
                'inset-x-3 top-3'
              : 'inset-x-3 bottom-3 pb-[max(1.25rem,env(safe-area-inset-bottom))]'
            : centered
              ? 'left-1/2 top-1/2 w-[400px] -translate-x-1/2 -translate-y-1/2'
              : 'w-[360px]',
        ].join(' ')}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold tabular-nums text-muted">
              Paso {index + 1} de {steps.length}
            </p>
            <h2
              id="tour-title"
              ref={headingRef}
              tabIndex={-1}
              className="mt-1 text-balance font-display text-lg font-extrabold tracking-tight text-fg focus:outline-none"
            >
              {step.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={close}
            aria-label="Cerrar recorrido"
            className={`-mr-2 -mt-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface-2 hover:text-fg ${focusRing}`}
          >
            <X size={18} aria-hidden />
          </button>
        </div>

        <p id="tour-body" className="text-pretty text-sm leading-relaxed text-muted">
          {step.body}
        </p>
        {step.keys && (
          // Solo con teclado y mouse: en el celular estos atajos no existen.
          <ul className="hidden flex-col gap-1.5 text-sm text-muted [@media(pointer:fine)]:flex">
            {step.keys.map(([key, what]) => (
              <li key={key} className="flex items-baseline gap-2">
                <kbd className="min-w-9 rounded-md border border-border/20 px-1.5 text-center font-sans text-xs font-semibold text-fg">
                  {key}
                </kbd>
                {what}
              </li>
            ))}
          </ul>
        )}

        <div className="flex items-center justify-between gap-3">
          {/* En el último paso basta con "Listo" (y la X de arriba). */}
          {isLast ? (
            <span />
          ) : (
          <button
            type="button"
            onClick={close}
            className={`-ml-2 inline-flex min-h-11 items-center rounded-lg px-2 text-sm font-semibold text-muted transition-colors hover:text-fg ${focusRing}`}
          >
            Omitir
          </button>
          )}
          <div className="flex items-center gap-2">
            {index > 0 && (
              <button
                type="button"
                onClick={() => setIndex(index - 1)}
                aria-label="Paso anterior"
                className={`flex h-11 w-11 items-center justify-center rounded-xl border border-border/15 text-fg transition-colors hover:border-border/30 hover:bg-surface-2 ${focusRing}`}
              >
                <ChevronLeft size={18} aria-hidden />
              </button>
            )}
            <button
              type="button"
              onClick={() => (isLast ? close() : setIndex(index + 1))}
              className={`inline-flex min-h-11 items-center rounded-xl bg-coral-deep px-5 text-sm font-bold text-white transition-colors hover:bg-coral-deeper ${focusRing}`}
            >
              {isLast ? 'Listo' : 'Siguiente'}
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
