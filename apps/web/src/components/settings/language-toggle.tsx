'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { setLocaleAction } from '@/actions/locale/set-locale.action';

const LOCALES = [
  { value: 'es', label: 'Español' },
  { value: 'en', label: 'English' },
] as const;

export function LanguageToggle() {
  const t = useTranslations('settings.preferences');
  const locale = useLocale();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  function select(value: string) {
    startTransition(async () => {
      await setLocaleAction(value);
      router.refresh();
    });
  }

  return (
    <div className="flex items-center justify-between py-3">
      <span className="text-base text-fg">{t('language')}</span>
      <div className="flex items-center gap-0.5 rounded-xl bg-surface-2 p-1">
        {LOCALES.map(({ value, label }) => (
          <button
            key={value}
            type="button"
            lang={value}
            aria-pressed={locale === value}
            disabled={isPending}
            onClick={() => select(value)}
            className={[
              'h-9 rounded-lg px-3.5 text-sm font-semibold transition-colors disabled:opacity-60',
              locale === value
                ? 'bg-bg text-fg shadow-[0_1px_2px_rgb(0_0_0/0.12)]'
                : 'text-muted hover:text-fg',
            ].join(' ')}
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}
