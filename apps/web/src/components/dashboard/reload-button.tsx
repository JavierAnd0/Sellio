'use client';

import { useRouter } from 'next/navigation';

/** Vuelve a pedir los datos de la pantalla (sin recargar todo el navegador). */
export function ReloadButton() {
  const router = useRouter();
  return (
    <button
      type="button"
      onClick={() => router.refresh()}
      className="inline-flex min-h-11 items-center rounded-lg px-1 text-sm font-semibold text-fg underline decoration-border/30 underline-offset-4 hover:decoration-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral md:min-h-9"
    >
      Recargar
    </button>
  );
}
