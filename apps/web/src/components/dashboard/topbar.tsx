'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Menu, User } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';

import { cn } from '@sellio/ui';

import { signoutAction } from '@/actions/auth/signout.action';
import { useUiStore } from '@/lib/stores/ui.store';

interface TopbarProps {
  userEmail?: string;
  userFullName?: string | null;
}

export function Topbar({ userEmail, userFullName }: TopbarProps) {
  const { sidebarOpen, setSidebarOpen } = useUiStore();
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  // Esc cierra el menú y devuelve el foco al botón que lo abrió.
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setMenuOpen(false);
      menuButtonRef.current?.focus();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [menuOpen]);
  const t = useTranslations('topbar');
  const tRoutes = useTranslations('topbar.routes');

  const ROUTE_TITLES: Record<string, string> = {
    '/app/dashboard':        tRoutes('dashboard'),
    '/app/campaigns':        tRoutes('campaigns'),
    '/app/settings/profile': tRoutes('profile'),
    '/app/settings':         tRoutes('settings'),
    '/app/cards':            tRoutes('cards'),
    '/app/analytics':        tRoutes('analytics'),
    '/app':                  tRoutes('dashboard'),
  };

  function getPageTitle(p: string): string {
    // Clientes vive dentro de una tarjeta, pero en el menú es su propia sección.
    if (/^\/app\/cards\/[^/]+\/customers(\/|$)/.test(p)) return tRoutes('customers');
    for (const [route, title] of Object.entries(ROUTE_TITLES)) {
      if (p === route || p.startsWith(`${route}/`)) return title;
    }
    return tRoutes('default');
  }

  const initials = userFullName
    ? userFullName.split(' ').map((n) => n[0]).slice(0, 2).join('').toUpperCase()
    : userEmail?.[0]?.toUpperCase() ?? 'U';

  return (
    <header className="flex h-16 shrink-0 items-center gap-4 border-b border-border/20 bg-surface px-4">
      <button
        type="button"
        id="open-nav"
        aria-expanded={sidebarOpen}
        aria-controls="tour-sidebar"
        className="-ml-2 flex h-11 w-11 items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface-2 hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral md:hidden"
        onClick={() => setSidebarOpen(true)}
        aria-label={t('openMenu')}
      >
        <Menu size={20} />
      </button>

      {/* Título de sección, no de página: cada página tiene su propio h1. */}
      <p className="flex-1 font-display text-base font-bold text-fg">
        {getPageTitle(pathname)}
      </p>

      {/* User menu */}
      <div className="relative">
        <button
          ref={menuButtonRef}
          type="button"
          onClick={() => setMenuOpen((v) => !v)}
          className="flex h-11 w-11 items-center justify-center rounded-full border border-border/15 bg-surface-2 font-display text-sm font-bold text-fg transition-colors hover:border-border/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral md:h-9 md:w-9"
          aria-label={userFullName ? `Cuenta de ${userFullName}` : 'Tu cuenta'}
          aria-expanded={menuOpen}
        >
          {initials}
        </button>

        {menuOpen && (
          <>
            <div aria-hidden className="fixed inset-0 z-10" onClick={() => setMenuOpen(false)} />
            <div className="absolute right-0 top-12 z-20 md:top-10 min-w-[200px] overflow-hidden rounded-xl border border-border/15 bg-surface">
              <div className="px-4 py-3">
                {userFullName && (
                  <p className="text-sm font-medium text-fg">{userFullName}</p>
                )}
                {userEmail && (
                  <p className={cn('text-xs text-muted', !userFullName && 'text-sm')}>{userEmail}</p>
                )}
              </div>
              <div className="border-t border-border/10">
                <Link
                  href="/app/settings/profile"
                  className="flex min-h-11 items-center gap-2 px-4 text-sm text-fg transition-colors hover:bg-surface-2 focus-visible:bg-surface-2 focus-visible:outline-none"
                  onClick={() => setMenuOpen(false)}
                >
                  <User size={14} className="text-muted" aria-hidden />
                  {t('myProfile')}
                </Link>
                <form action={signoutAction}>
                  <button
                    type="submit"
                    className="flex min-h-11 w-full items-center gap-2 px-4 text-sm text-fg transition-colors hover:bg-surface-2 focus-visible:bg-surface-2 focus-visible:outline-none"
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="text-muted">
                      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                      <polyline points="16 17 21 12 16 7" />
                      <line x1="21" y1="12" x2="9" y2="12" />
                    </svg>
                    {t('signOut')}
                  </button>
                </form>
              </div>
            </div>
          </>
        )}
      </div>
    </header>
  );
}
