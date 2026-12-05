import Link from 'next/link';
import type { ReactNode } from 'react';

import { landingFont } from '@/components/landing/fonts';
import { LEGAL } from '@/lib/legal';

/** Dato de la empresa; si aún no está en lib/legal.ts se ve como pendiente. */
export function LegalValue({ value, label }: { value: string | null; label: string }) {
  if (value) return <>{value}</>;
  return (
    <mark className="rounded bg-[#FFF1C2] px-1 text-[#6B4E00]">Pendiente: {label}</mark>
  );
}

export function formatEffectiveDate(): string | null {
  if (!LEGAL.effectiveDate) return null;
  const d = new Date(`${LEGAL.effectiveDate}T12:00:00`);
  return d.toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' });
}

export function LegalSection({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-8">
      <h2 className="mt-12 text-[20px] font-black tracking-tight text-[#15120F]">{title}</h2>
      <div className="mt-3 space-y-3">{children}</div>
    </section>
  );
}

export function LegalPage({
  title,
  intro,
  other,
  children,
}: {
  title: string;
  intro: ReactNode;
  other: { href: string; label: string };
  children: ReactNode;
}) {
  return (
    <main
      className={`${landingFont.variable} min-h-screen bg-white text-[#15120F]`}
      style={{ fontFamily: 'var(--font-landing), ui-sans-serif, system-ui, sans-serif' }}
    >
      <header className="border-b border-[#15120F]/10 px-5 py-5 sm:px-8">
        <div className="mx-auto flex max-w-[720px] items-center justify-between gap-4">
          <Link href="/" className="flex min-h-11 items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-[7px] bg-[#E8341A] text-xs font-black text-white">
              S
            </span>
            <span className="text-[16px] font-black">
              Sellio<span className="text-[#E8341A]">.</span>
            </span>
          </Link>
          <Link href={other.href} className="flex min-h-11 items-center text-sm text-[#4A4540] hover:text-[#15120F]">
            {other.label}
          </Link>
        </div>
      </header>

      <article className="mx-auto max-w-[720px] px-5 pb-24 pt-12 text-[15px] leading-relaxed text-[#3A3530] sm:px-8 [&_a]:underline [&_a]:underline-offset-2 [&_li]:pl-1 [&_ol]:list-decimal [&_ol]:space-y-1.5 [&_ol]:pl-5 [&_strong]:text-[#15120F] [&_ul]:list-disc [&_ul]:space-y-1.5 [&_ul]:pl-5">
        <h1 className="text-[34px] font-black leading-tight tracking-tight text-[#15120F] sm:text-[40px]">{title}</h1>
        <p className="mt-3 text-sm text-[#6B6560]">
          Vigente desde: <LegalValue value={formatEffectiveDate()} label="fecha de entrada en vigencia" />
        </p>
        <div className="mt-6">{intro}</div>
        {children}
      </article>
    </main>
  );
}
