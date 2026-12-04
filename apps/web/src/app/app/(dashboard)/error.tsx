'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

/**
 * Error de una pantalla del panel. Vive dentro del layout, así que el menú
 * sigue ahí: el comercio puede reintentar o irse a otra sección sin perderse.
 */
export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    console.error(error);
    setOffline(typeof navigator !== 'undefined' && !navigator.onLine);
  }, [error]);

  return (
    <div role="alert" className="mx-auto max-w-xl rounded-xl border border-border/10 bg-surface p-6 sm:p-7">
      <h1 className="font-display text-2xl font-extrabold tracking-tight text-fg">
        {offline ? 'Sin conexión' : 'Esta pantalla no cargó'}
      </h1>
      <p className="mt-2 text-pretty text-[15px] leading-relaxed text-muted">
        {offline
          ? 'Tu celular perdió la conexión a internet. Cuando vuelva, toca Reintentar; no se perdió nada de lo que ya guardaste.'
          : 'No pudimos traer los datos de esta sección. Lo que ya guardaste está a salvo. Reintenta, o sigue con otra sección desde el menú.'}
      </p>
      <div className="mt-6 flex flex-wrap gap-3">
        <button
          type="button"
          onClick={reset}
          className="inline-flex min-h-11 items-center rounded-xl bg-coral-deep px-5 text-sm font-bold text-white hover:bg-coral-deeper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral/60 focus-visible:ring-offset-2 focus-visible:ring-offset-bg md:min-h-10"
        >
          Reintentar
        </button>
        <Link
          href="/app/dashboard"
          className="inline-flex min-h-11 items-center rounded-xl border border-border/15 px-4 text-sm font-semibold text-fg hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral/60 md:min-h-10"
        >
          Ir al inicio
        </Link>
      </div>
      {error.digest && (
        <p className="mt-5 text-xs text-muted">
          Si sigue pasando, comparte este código con soporte: <span className="font-mono text-fg">{error.digest}</span>
        </p>
      )}
    </div>
  );
}
