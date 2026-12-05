'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { User, Lock, CreditCard, Trash2, Users } from 'lucide-react';
import { cn } from '@sellio/ui';

export function SettingsNav({ isOwner = true }: { isOwner?: boolean }) {
  const pathname = usePathname();
  const t = useTranslations('settings.nav');

  const NAV_ITEMS = [
    { label: t('general'),  href: '/app/settings/profile', icon: User      },
    { label: t('password'), href: '/app/settings/security', icon: Lock     },
    // Facturación y equipo son del dueño (RLS de subscriptions y organization_members).
    ...(isOwner
      ? [
          { label: t('billing'), href: '/app/settings/billing', icon: CreditCard },
          { label: t('team'), href: '/app/settings/team', icon: Users },
        ]
      : []),
  ];

  return (
    <nav className="flex flex-col rounded-2xl bg-surface border border-border/10 overflow-hidden">
      {NAV_ITEMS.map((item) => {
        const isActive = pathname === item.href;
        const Icon = item.icon;

        return (
          <div key={item.href} className={cn(
            "border-b border-border/10 last:border-0",
            isActive && "bg-[#E8341A]/10"
          )}>
            <Link
              href={item.href}
              aria-current={isActive ? 'page' : undefined}
              className={cn(
                'flex items-center gap-4 px-6 py-4 text-base font-medium transition-colors',
                isActive
                  ? 'text-coral font-bold'
                  : 'text-fg hover:bg-surface-2'
              )}
            >
              <Icon
                size={18}
                className={cn(isActive ? "text-coral" : "text-muted")}
              />
              {item.label}
            </Link>
          </div>
        );
      })}

      <div className="border-t border-border/10">
        <Link
          href="/app/settings/account"
          aria-current={pathname === '/app/settings/account' ? 'page' : undefined}
          className={cn(
            'flex w-full items-center gap-4 px-6 py-4 text-base font-medium text-coral transition-colors hover:bg-coral/10',
            pathname === '/app/settings/account' && 'bg-[#E8341A]/10 font-bold',
          )}
        >
          <Trash2 size={18} className="text-coral" />
          {t('deleteAccount')}
        </Link>
      </div>
    </nav>
  );
}
