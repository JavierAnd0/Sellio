import type { ReactNode } from 'react';
import { getTranslations } from 'next-intl/server';
import { createClient } from '@sellio/db/server';
import { SupabaseOrganizationRepository } from '@sellio/db/repositories';

import { SettingsNav } from '@/components/settings/settings-nav';

export default async function SettingsLayout({ children }: { children: ReactNode }) {
  const t = await getTranslations('settings');
  const db = await createClient();
  const {
    data: { user },
  } = await db.auth.getUser();
  const member = user ? await new SupabaseOrganizationRepository().findForMember(user.id) : null;
  const isOwner = member?.role === 'owner';

  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-8">
        <p className="text-sm font-medium text-muted mb-2">{t('breadcrumb')}</p>
        <h1 className="font-display text-2xl font-extrabold tracking-tight text-fg sm:text-4xl">
          {t('title')}
        </h1>
      </div>

      <div className="flex flex-col md:flex-row gap-8 items-start">
        <aside className="w-full md:w-[260px] shrink-0">
          <SettingsNav isOwner={isOwner} />
        </aside>

        <main className="flex-1 min-w-0 w-full">
          {children}
        </main>
      </div>
    </div>
  );
}
