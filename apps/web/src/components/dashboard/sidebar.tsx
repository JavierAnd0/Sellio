'use client';

import { X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { Logo, cn } from '@sellio/ui';
import { useUiStore } from '@/lib/stores/ui.store';

import type { OrgPlan, OrgRole } from '@sellio/db';
import { PLAN_CARD_LIMIT, PLAN_CUSTOMER_LIMIT } from '@/lib/plans';
import { TRIAL_DAYS } from '@/lib/trial';
// Carga normal (no diferida): así "Ayuda" responde desde el primer toque.
import { DashboardTour } from './dashboard-tour';

const PLAN_CONFIG: Record<OrgPlan, { label: string; maxCards: number | null; maxCustomers: number | null }> = {
  free:       { label: 'Prueba gratuita', maxCards: PLAN_CARD_LIMIT.free, maxCustomers: PLAN_CUSTOMER_LIMIT.free },
  basic:      { label: 'Plan Basic',      maxCards: PLAN_CARD_LIMIT.basic, maxCustomers: PLAN_CUSTOMER_LIMIT.basic },
  elite:      { label: 'Plan Elite',      maxCards: PLAN_CARD_LIMIT.elite, maxCustomers: PLAN_CUSTOMER_LIMIT.elite },
  enterprise: { label: 'Enterprise',      maxCards: PLAN_CARD_LIMIT.enterprise, maxCustomers: PLAN_CUSTOMER_LIMIT.enterprise },
};

interface SidebarProps {
  plan?: OrgPlan;
  trialDaysLeft?: number | null;
  totalCards?: number;
  totalCustomers?: number;
  firstCardId?: string;
  orgName?: string;
  userEmail?: string;
  role?: OrgRole;
  /** Tarjetas de la org; los cajeros ven un acceso a Clientes por tarjeta. */
  cards?: { id: string; name: string }[];
}

// User Profile Icon
const UserIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
    <circle cx="12" cy="7" r="4" />
  </svg>
);

// Custom icons based on the screenshots
const HexIcon = ({ active }: { active?: boolean }) => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill={active ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
  </svg>
);

const DiamondIcon = ({ filled }: { filled?: boolean }) => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 2L2 12l10 10 10-10Z" />
  </svg>
);

const DotCircleIcon = ({ active }: { active?: boolean }) => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="10" />
    {active && <circle cx="12" cy="12" r="4" fill="currentColor" />}
  </svg>
);

const GearIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="3" />
    <path d="M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1L7 17M17 7l2.1-2.1" />
  </svg>
);

const StarIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" stroke="none">
    <path d="M12 2l2.4 7.4H22l-6 4.6 2.3 7.6L12 17.6l-6.3 4 2.3-7.6-6-4.6h7.6Z" />
  </svg>
);

const MegaphoneIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M3 11l19-9-9 19-2-8-8-2z" />
  </svg>
);


function SidebarItem({ href, icon: Icon, children, badge, activeIcon: ActiveIcon, activePattern }: any) {
  const pathname = usePathname();
  // match exact or subpaths unless a pattern is provided
  const isActive = activePattern
    ? activePattern.test(pathname)
    : pathname === href || pathname.startsWith(`${href}/`);
  const RenderIcon = isActive && ActiveIcon ? ActiveIcon : Icon;

  return (
    <Link
      href={href}
      aria-current={isActive ? 'page' : undefined}
      className={cn(
        'group flex min-h-11 items-center justify-between rounded-xl px-4 py-2.5 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral',
        isActive
          ? 'bg-coral/10 text-fg font-bold'
          : 'text-muted hover:bg-surface-2 hover:text-fg font-medium'
      )}
    >
      <div className="flex items-center gap-4">
        <div className={cn(
          "flex items-center justify-center",
          isActive ? "text-coral" : "text-muted group-hover:text-fg"
        )}>
          <RenderIcon active={isActive} filled={isActive} />
        </div>
        <span>{children}</span>
      </div>
      {badge && (
        <span className="rounded-full border border-border/15 px-2 py-0.5 text-xs font-semibold text-fg">
          <span className="sr-only">: disponible en el plan </span>
          {badge}
        </span>
      )}
    </Link>
  );
}

export function Sidebar({ plan = 'free', trialDaysLeft, totalCards = 0, totalCustomers = 0, firstCardId, orgName, userEmail, role = 'owner', cards = [] }: SidebarProps) {
  const pathname = usePathname();
  const { sidebarOpen, setSidebarOpen } = useUiStore();
  // Al ir a otra página desde el menú del celular, el menú se cierra.
  useEffect(() => {
    setSidebarOpen(false);
  }, [pathname, setSidebarOpen]);
  const tNav = useTranslations('nav');
  const tSidebar = useTranslations('sidebar');
  const config = PLAN_CONFIG[plan];
  const isElite = plan === 'elite' || plan === 'enterprise';
  const hasAnalytics = plan === 'elite' || plan === 'enterprise';
  const isTrial = plan === 'free' && trialDaysLeft !== null && trialDaysLeft !== undefined && trialDaysLeft > 0;
  const isTrialExpired = plan === 'free' && trialDaysLeft === 0;

  const progressPercent = isElite || !config.maxCustomers
    ? 0
    : Math.min(100, Math.max(0, (totalCustomers / config.maxCustomers) * 100));

  const clientesHref = firstCardId ? `/app/cards/${firstCardId}/customers` : '/app/cards';
  const isCashier = role === 'cashier';
  const closeRef = useRef<HTMLButtonElement>(null);
  const asideRef = useRef<HTMLElement>(null);

  // Menú abierto en el celular: el foco entra al menú y Esc lo cierra.
  useEffect(() => {
    if (!sidebarOpen || !window.matchMedia('(max-width: 767px)').matches) return;
    // Tras el cambio de clase: mientras el menú sigue oculto no acepta el foco.
    const raf = requestAnimationFrame(() => closeRef.current?.focus());
    // Detrás del menú abierto: el contenido y la barra superior no se enfocan ni se desplazan.
    const aside = asideRef.current;
    const behind: Element[] = [];
    for (const el of [document.querySelector('main'), document.querySelector('header')]) {
      if (el && !asideRef.current?.contains(el)) behind.push(el);
    }
    behind.forEach((el) => el.setAttribute('inert', ''));
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Tab' && asideRef.current) {
        const items = asideRef.current.querySelectorAll<HTMLElement>('a[href], button:not([disabled])');
        const first = items[0];
        const last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last?.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first?.focus();
        }
        return;
      }
      if (e.key !== 'Escape') return;
      setSidebarOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      cancelAnimationFrame(raf);
      behind.forEach((el) => el.removeAttribute('inert'));
      // Al cerrarse, el foco vuelve al botón que abrió el menú (ya sin inert).
      const active = document.activeElement;
      if (!active || active === document.body || aside?.contains(active)) {
        document.getElementById('open-nav')?.focus();
      }
      document.body.style.overflow = prevOverflow;
    };
  }, [sidebarOpen, setSidebarOpen]);

  return (
    <>
      {/* Overlay mobile */}
      {sidebarOpen && (
        // Fondo: tocarlo cierra el menú; para teclado ya están Esc y "Cerrar menú".
        <div
          aria-hidden
          className="fixed inset-0 z-40 bg-bg/80 backdrop-blur-sm md:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        ref={asideRef}
        id="tour-sidebar"
        // Abierto en el celular es un diálogo: el foco no sale de él hasta cerrarlo.
        role={sidebarOpen ? 'dialog' : undefined}
        aria-modal={sidebarOpen || undefined}
        aria-label={sidebarOpen ? 'Menú' : undefined}
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex h-screen w-[260px] flex-col border-r border-border/20 bg-surface duration-300',
          'md:visible md:sticky md:top-0 md:inset-auto md:z-auto md:shrink-0 md:translate-x-0',
          // Cerrado en el celular: fuera de pantalla y fuera del orden de tabulación.
          // Al abrir se hace visible de inmediato (para poder enfocarlo); al cerrar se oculta al final del deslizamiento.
          sidebarOpen
            ? 'visible translate-x-0 transition-transform'
            : 'invisible -translate-x-full transition-[transform,visibility]',
        )}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-6 pb-2">
          <Logo />
          <button
            type="button"
            ref={closeRef}
            className="-mr-3 flex h-11 w-11 items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface-2 hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral md:hidden"
            onClick={() => setSidebarOpen(false)}
            aria-label={tSidebar('closeMenu')}
          >
            <X size={20} />
          </button>
        </div>

        {/* Nav */}
        <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-6">
          <div>
            <p className="mb-2 px-4 text-xs font-semibold text-muted">
              {tNav('menu')}
            </p>
            {isCashier ? (
              <nav className="flex flex-col gap-1">
                {cards.length === 0 ? (
                  <SidebarItem href="/app/caja" icon={DotCircleIcon} activeIcon={DotCircleIcon}>
                    {tNav('customers')}
                  </SidebarItem>
                ) : (
                  cards.map((card) => (
                    <SidebarItem
                      key={card.id}
                      href={`/app/cards/${card.id}/customers`}
                      icon={DotCircleIcon}
                      activeIcon={DotCircleIcon}
                    >
                      {cards.length === 1 ? tNav('customers') : card.name}
                    </SidebarItem>
                  ))
                )}
              </nav>
            ) : (
            <nav className="flex flex-col gap-1">
              <SidebarItem href="/app/dashboard" icon={HexIcon}>
                {tNav('dashboard')}
              </SidebarItem>
              <SidebarItem
                href="/app/cards"
                icon={DiamondIcon}
                activeIcon={DiamondIcon}
                activePattern={/^\/app\/cards(\/[^/]+)?$/}
              >
                {tNav('cards')}
              </SidebarItem>
              <SidebarItem
                href={clientesHref}
                icon={DotCircleIcon}
                activeIcon={DotCircleIcon}
                activePattern={/^\/app\/cards\/[^/]+\/customers/}
              >
                {tNav('customers')}
              </SidebarItem>

              {hasAnalytics ? (
                <div className="mt-2 flex flex-col gap-1">
                  <SidebarItem href="/app/analytics" icon={StarIcon}>
                    {tNav('analytics')}
                  </SidebarItem>
                  <SidebarItem href="/app/campaigns" icon={MegaphoneIcon}>
                    {tNav('campaigns')}
                  </SidebarItem>
                </div>
              ) : (
                // Sin el plan: llevan a mejorar el plan, legibles y con la etiqueta del plan que las incluye.
                <div className="mt-2 flex flex-col gap-1">
                  <SidebarItem href="/app/settings/billing" icon={StarIcon} badge="Elite" activePattern={/^$/}>
                    {tNav('analytics')}
                  </SidebarItem>
                  <SidebarItem href="/app/settings/billing" icon={MegaphoneIcon} badge="Elite" activePattern={/^$/}>
                    {tNav('campaigns')}
                  </SidebarItem>
                </div>
              )}
              <SidebarItem
                href="/app/settings/profile"
                icon={GearIcon}
                activePattern={/^\/app\/settings(\/.*)?$/}
              >
                {tNav('settings')}
              </SidebarItem>
            </nav>
            )}
          </div>
        </div>

        {/* User Profile & Footer Widget */}
        <div className="border-t border-border/20 pt-4 pb-4">
          
          {/* User Profile Info */}
          <div className="flex items-center gap-3 px-6 mb-4">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-surface-2 text-muted">
              <UserIcon />
            </div>
            <div className="flex flex-col min-w-0">
              <span className="truncate text-sm font-bold text-fg">{orgName || 'Mi Negocio'}</span>
              {userEmail && <span className="truncate text-xs text-muted">{userEmail}</span>}
            </div>
          </div>

          {/* Plan Widget (solo para quien administra el negocio) */}
          {!isCashier && (
          <div className={`mx-4 rounded-[20px] border p-5 ${isTrialExpired ? 'border-coral/30 bg-surface-2' : 'border-border/10 bg-surface-2'}`}>
            <div className="mb-2">
              <p className={`mb-1 text-xs font-semibold ${isTrialExpired ? 'text-fg' : 'text-muted'}`}>
                {isTrial ? tSidebar('freeTrial') : isTrialExpired ? tSidebar('trialExpired') : config.label}
              </p>
              {isTrial ? (
                <p className="text-xs font-semibold text-muted">
                  {trialDaysLeft === 1 ? tSidebar('oneDay') : tSidebar('daysLeft', { days: trialDaysLeft })}
                </p>
              ) : isTrialExpired ? (
                <p className="text-xs font-semibold text-fg">
                  {tSidebar('readOnly')}
                </p>
              ) : isElite ? (
                <p className="text-xs font-semibold text-muted">
                  {tSidebar('clients', { count: totalCustomers })} · {totalCards !== 1 ? tSidebar('cardsPlural', { count: totalCards }) : tSidebar('cards', { count: totalCards })}
                </p>
              ) : (
                <p className="text-xs font-semibold text-muted">
                  {totalCustomers}/{tSidebar('clients', { count: config.maxCustomers ?? 0 })} · {totalCards !== 1 ? tSidebar('cardsPlural', { count: totalCards }) : tSidebar('cards', { count: totalCards })}
                </p>
              )}
            </div>

            {isTrial && (
              <>
                <div className="h-1.5 w-full bg-border/15 rounded-full mb-3 overflow-hidden relative">
                  <div
                    className="absolute top-0 left-0 h-full bg-fg/60 rounded-full transition-all duration-1000"
                    style={{ width: `${Math.round(((TRIAL_DAYS - (trialDaysLeft ?? 0)) / TRIAL_DAYS) * 100)}%` }}
                  />
                </div>
                <p className="text-xs font-semibold text-muted">
                  {trialDaysLeft! <= 3 ? tSidebar('aboutToExpire') : tSidebar('upgradeWhenReady')}
                </p>
                <Link
                  href="/app/settings/billing"
                  className="-ml-1 mt-1 inline-flex min-h-11 items-center rounded-lg px-1 text-xs font-semibold text-fg underline decoration-border/30 underline-offset-4 hover:decoration-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral md:min-h-8"
                >
                  {tSidebar('upgradeButton')}
                </Link>
              </>
            )}

            {isTrialExpired && (
              <Link
                href="/app/settings/billing"
                className="mt-3 flex min-h-11 w-full items-center justify-center rounded-xl bg-coral-deep text-sm font-bold text-white transition-colors hover:bg-coral-deeper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral focus-visible:ring-offset-2 focus-visible:ring-offset-surface md:min-h-10"
              >
                {tSidebar('upgradeButton')}
              </Link>
            )}

            {!isTrial && !isTrialExpired && !isElite && (
              <div className="h-1.5 w-full bg-border/15 rounded-full mb-3 overflow-hidden relative">
                <div
                  className="absolute top-0 left-0 h-full bg-fg/60 rounded-full transition-all duration-1000"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            )}

            {isElite && (
              <p className="text-xs font-semibold text-muted">
                {tSidebar('noLimits')}
              </p>
            )}
          </div>
          )}
        </div>
      </aside>
      {pathname === '/app/dashboard' && <DashboardTour orgName={orgName ?? ''} />}
    </>
  );
}
