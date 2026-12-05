import Link from 'next/link';
import type { ReactNode } from 'react';
import { Check, ChevronRight, QrCode } from 'lucide-react';
import type { OrgRole } from '@sellio/db';

import { n, pts, relativeDate, splitPhone } from '@/components/cards/customer-ui';
import { HelpTourButton } from '@/components/dashboard/help-tour-button';
import { NpsSurvey } from '@/components/dashboard/nps-survey';
import { RecentLink } from '@/components/dashboard/recent-link';
import { ReloadButton } from '@/components/dashboard/reload-button';
import { TillPanel, type TillCard } from '@/components/dashboard/till-panel';
import type { Figure, HomeData, RecentMovement } from '@/lib/dashboard/home-data';
import { todayLabel } from '@/lib/dashboard/time';

const focusRing =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral focus-visible:ring-offset-2 focus-visible:ring-offset-bg';

const panel = 'rounded-xl border border-border/10 bg-surface p-5 md:p-7';

interface HomeViewProps {
  org: { name: string; timezone: string | null };
  role: OrgRole;
  cards: TillCard[];
  data: HomeData;
  /** Aviso de cupo de clientes (lo arma la página; solo para dueño y admin). */
  banner?: ReactNode;
}

/** Inicio del panel: la caja primero, tres cifras reales y lo último que pasó. */
export function HomeView({ org, role, cards, data, banner }: HomeViewProps) {
  const hasCards = cards.length > 0;
  const activeCard = cards[0];

  const customersHref = activeCard ? `/app/cards/${activeCard.id}/customers` : '/app/cards';
  const posterHref = cards.length === 1 && activeCard ? `/app/cards/${activeCard.id}/qr-poster` : '/app/cards';

  const steps: Step[] = [
    { label: 'Crea tu tarjeta', href: '/app/cards/new', done: hasCards },
    {
      label: 'Pon el QR en el mostrador',
      hint: 'Se marca cuando se registre tu primer cliente.',
      href: posterHref,
      locked: !hasCards,
      // Si la cifra no cargó, no reabrimos un paso que probablemente ya está hecho.
      done: hasCards && (data.totalCustomers === null || data.totalCustomers > 0),
    },
    {
      label: 'Suma los primeros puntos',
      hint: hasCards ? 'Busca al cliente en la caja y suma desde su fila.' : 'Cuando tengas tu tarjeta, desde la caja del inicio.',
      href: customersHref,
      locked: !hasCards,
      // En el inicio, este paso lleva a la caja de arriba en vez de salir a Clientes.
      till: activeCard ? { cardId: activeCard.id, q: '' } : undefined,
      done: hasCards && data.hasEarnedPoints !== false,
    },
  ];
  const stepsDone = steps.filter((s) => s.done).length;
  const cardNameById = new Map(cards.map((c) => [c.id, c.name]));

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-5 pb-12 md:gap-6">
      {/* En el celular el encabezado cabe en una línea: la caja tiene que verse sin bajar. */}
      <header className="flex items-center justify-between gap-3 sm:items-end sm:gap-4">
        <div className="min-w-0">
          <h1 className="line-clamp-2 text-balance font-display text-2xl font-extrabold leading-tight tracking-tight text-fg sm:line-clamp-none sm:text-4xl">
            {org.name}
          </h1>
          <p className="mt-0.5 truncate text-sm font-medium text-muted sm:mt-1">{todayLabel(org.timezone)}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <HelpTourButton />
          {hasCards && (
            <Link
              href={posterHref}
              aria-label={cards.length === 1 ? 'Póster QR' : 'Pósters QR'}
              className={`inline-flex h-11 min-w-11 items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-border/15 text-sm font-semibold text-fg transition-colors hover:border-border/30 hover:bg-surface-2 sm:px-4 md:h-10 ${focusRing}`}
            >
              <QrCode size={16} aria-hidden />
              <span className="hidden sm:inline">{cards.length === 1 ? 'Póster QR' : 'Pósters QR'}</span>
            </Link>
          )}
        </div>
      </header>

      {banner}

      {hasCards ? (
        <section id="tour-card-banner" aria-labelledby="till-heading" className={`${panel} max-sm:p-4`}>
          <h2
            id="till-heading"
            className="mb-3 font-display text-lg font-extrabold tracking-tight text-fg sm:mb-0 md:text-2xl"
          >
            Atender a un cliente
          </h2>
          <p className="mb-4 mt-1 hidden text-pretty text-sm text-muted sm:block">
            Búscalo por nombre o por los últimos dígitos del teléfono y suma o canjea aquí mismo.
          </p>
          <TillPanel cards={cards} timeZone={org.timezone} />
        </section>
      ) : (
        <Onboarding steps={steps} done={stepsDone} primary />
      )}

      {hasCards && (
        <section
          id="tour-stats"
          aria-label="Cifras del negocio"
          className="flex flex-col divide-y divide-border/10 rounded-xl border border-border/10 bg-surface md:grid md:grid-cols-3 md:divide-x md:divide-y-0"
        >
          <Stat value={data.visitsToday} label="Visitas hoy" />
          <Stat value={data.pointsLast7Days} label="Puntos dados en 7 días" />
          <Stat
            value={data.returningLast30Days}
            label="Volvieron en 30 días"
            detail={
              data.totalCustomers !== null
                ? `2 visitas o más · de ${n(data.totalCustomers)} clientes`
                : '2 visitas o más'
            }
          />
        </section>
      )}

      {/* Con tarjeta ya no hay lista de pasos: la caja está arriba y el póster en el encabezado. */}
      {hasCards && (
        <Recent
          items={data.recent}
          cardName={cards.length > 1 ? (id) => cardNameById.get(id) : undefined}
          timeZone={org.timezone}
          posterHref={data.totalCustomers === 0 ? posterHref : null}
        />
      )}

      {/* La encuesta la responde el dueño (RLS de nps_responses). */}
      {role === 'owner' && <NpsSurvey />}
    </div>
  );
}

// ─── Piezas ─────────────────────────────────────────────────────────────────

interface Step {
  label: string;
  hint?: string;
  href: string;
  done: boolean;
  /** Aún no se puede hacer (falta un paso anterior). */
  locked?: boolean;
  till?: { cardId: string; q: string };
}

function Stat({ value, label, detail }: { value: Figure; label: string; detail?: string }) {
  return (
    // Móvil: filas (etiqueta a la izquierda, cifra a la derecha). Escritorio: tres columnas.
    <div className="flex items-center justify-between gap-4 px-5 py-3.5 md:flex-col-reverse md:items-start md:justify-end md:gap-2 md:px-6 md:py-6">
      <div className="min-w-0">
        <p className="text-pretty text-sm font-medium text-fg md:text-muted">{label}</p>
        {value === null ? (
          <p className="flex items-center gap-1 text-xs text-muted">
            No cargó. <ReloadButton />
          </p>
        ) : (
          detail && <p className="text-xs text-muted">{detail}</p>
        )}
      </div>
      <p className="shrink-0 font-display text-2xl font-extrabold tabular-nums leading-none tracking-tight text-fg md:text-4xl">
        {value === null ? (
          <>
            <span aria-hidden>—</span>
            <span className="sr-only">No pudimos cargar esta cifra</span>
          </>
        ) : (
          n(value)
        )}
      </p>
    </div>
  );
}

function Onboarding({ steps, done, primary = false }: { steps: Step[]; done: number; primary?: boolean }) {
  return (
    <section id="tour-checklist" aria-labelledby="steps-heading" className={panel}>
      <div className="flex items-baseline justify-between gap-4">
        <h2 id="steps-heading" className="font-display text-lg font-extrabold tracking-tight text-fg md:text-2xl">
          {primary ? 'Empieza tu programa' : 'Primeros pasos'}
        </h2>
        <p className="shrink-0 text-sm font-semibold tabular-nums text-muted">
          {done} de {steps.length}
        </p>
      </div>
      {primary && (
        <p className="mt-1 max-w-prose text-pretty text-sm text-muted">
          Diseña la tarjeta con tu marca, pon el QR en el mostrador y empieza a sumar puntos. Te toma unos minutos.
        </p>
      )}
      <ol className="mt-4 flex flex-col">
        {steps.map((step, i) => {
          const isNext = !step.done && steps.slice(0, i).every((s) => s.done);
          return (
            <li key={step.label} className="border-t border-border/10 first:border-t-0">
              {step.done ? (
                <div className="flex min-h-12 items-center gap-3 py-2">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-success/15 text-fg">
                    <Check size={14} strokeWidth={3} aria-hidden />
                  </span>
                  <span className="text-sm text-muted line-through decoration-muted/50">{step.label}</span>
                  <span className="sr-only">(hecho)</span>
                </div>
              ) : step.locked ? (
                // Sin tarjeta todavía no hay nada que hacer aquí: se ve, pero no se toca.
                <div className="flex min-h-12 items-center gap-3 py-2">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-border/15 text-xs font-bold tabular-nums text-muted">
                    {i + 1}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-muted">{step.label}</span>
                    {step.hint && <span className="block text-xs text-muted">{step.hint}</span>}
                  </span>
                </div>
              ) : (
                <RecentLink
                  href={step.href}
                  till={step.till ?? null}
                  className={`group -mx-2 flex min-h-12 items-center gap-3 rounded-lg px-2 py-2 transition-colors hover:bg-surface-2 ${focusRing}`}
                >
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-border/25 text-xs font-bold tabular-nums text-muted">
                    {i + 1}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={`block text-sm font-semibold ${isNext ? 'text-fg' : 'text-fg/80'}`}>
                      {step.label}
                    </span>
                    {step.hint && <span className="block text-xs text-muted">{step.hint}</span>}
                  </span>
                  {primary && isNext ? (
                    <span className="inline-flex min-h-10 items-center rounded-xl bg-coral-deep px-4 text-sm font-bold text-white transition-colors group-hover:bg-coral-deeper">
                      Empezar
                    </span>
                  ) : (
                    <ChevronRight size={18} className="shrink-0 text-muted group-hover:text-fg" aria-hidden />
                  )}
                </RecentLink>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** El teléfono como se ve en la caja ("300 123 4528"). */
function showPhone(phone: string): string {
  const { lead, tail } = splitPhone(phone);
  return lead + tail;
}

function movementText(m: RecentMovement): string {
  if (m.isUndo) {
    return m.points > 0
      ? `Canje deshecho · +${pts(m.points)}`
      : `Suma deshecha · −${pts(Math.abs(m.points))}`;
  }
  if (m.type === 'earn') return `+${pts(m.points)}`;
  if (m.type === 'redeem') return `Canjeó ${m.reward ?? 'el premio'} · −${pts(Math.abs(m.points))}`;
  return m.points < 0 ? `Ajuste · −${pts(Math.abs(m.points))}` : `Ajuste · +${pts(m.points)}`;
}

/** Lo que se busca para encontrar a ese cliente: sus últimos dígitos o su nombre. */
function movementQuery(m: RecentMovement): string | null {
  return m.customerPhone?.replace(/\D/g, '').slice(-4) || m.customerName || null;
}

/** Sin caja en pantalla: abre Clientes de esa tarjeta con el cliente ya buscado. */
function movementHref(m: RecentMovement): string {
  const base = `/app/cards/${m.cardId}/customers`;
  const q = movementQuery(m);
  return q ? `${base}?q=${encodeURIComponent(q)}` : base;
}

function Recent({
  items,
  cardName,
  timeZone,
  posterHref,
}: {
  items: RecentMovement[] | null;
  cardName?: (cardId: string) => string | undefined;
  timeZone: string | null;
  /** Sin clientes todavía: el siguiente paso real es poner el QR. */
  posterHref: string | null;
}) {
  return (
    <section id="tour-activity" aria-labelledby="recent-heading" className={panel}>
      <h2 id="recent-heading" className="font-display text-lg font-extrabold tracking-tight text-fg md:text-2xl">
        Últimos movimientos
      </h2>
      {items === null ? (
        <p className="mt-3 flex flex-wrap items-center gap-x-1 text-sm text-muted">
          No pudimos cargar los movimientos. <ReloadButton />
        </p>
      ) : items.length === 0 ? (
        <p className="mt-3 max-w-prose text-pretty text-sm text-muted">
          {posterHref ? (
            <>
              Todavía no tienes clientes. Imprime el póster, ponlo en el mostrador y aquí verás cada visita.{' '}
              <Link href={posterHref} className={`font-semibold text-fg underline underline-offset-2 ${focusRing}`}>
                Ver el póster QR
              </Link>
            </>
          ) : (
            'Aún no hay movimientos. Cuando sumes o canjees, aparecen aquí.'
          )}
        </p>
      ) : (
        <ul className="mt-3 flex flex-col">
          {items.map((m) => (
            <li key={m.id} className="border-t border-border/10 first:border-t-0">
              <RecentLink
                href={movementHref(m)}
                till={movementQuery(m) ? { cardId: m.cardId, q: movementQuery(m)! } : null}
                className={`group -mx-2 flex min-h-12 items-center justify-between gap-4 rounded-lg px-2 py-2 transition-colors hover:bg-surface-2 ${focusRing}`}
              >
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold text-fg">
                    {m.customerName ?? (m.customerPhone ? showPhone(m.customerPhone) : 'Cliente')}
                  </span>
                  <span className="block text-xs text-muted">
                    <span className={m.undone ? 'line-through decoration-muted/60' : undefined}>{movementText(m)}</span>
                    {m.undone && ' · deshecho'}
                    {cardName?.(m.cardId) ? ` · ${cardName(m.cardId)}` : ''}
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-1 text-xs tabular-nums text-muted">
                  {relativeDate(m.createdAt, new Date(), timeZone)}
                  <ChevronRight size={16} className="text-muted group-hover:text-fg" aria-hidden />
                </span>
              </RecentLink>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
