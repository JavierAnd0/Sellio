'use client';

import { useEffect } from 'react';

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-bg px-4 py-12 text-center">
      <div className="mb-6 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E8341A] font-display text-xl font-black text-white">
        S
      </div>
      <h1 className="mb-3 font-display text-2xl font-black tracking-tight text-fg">
        No pudimos abrir esta página
      </h1>
      <p className="mb-8 max-w-xs text-sm leading-relaxed text-muted">
        Puede ser la conexión o un error nuestro. Los puntos que ya tenías siguen guardados. Toca Reintentar o vuelve a escanear el QR del local.
      </p>
      <button
        type="button"
        onClick={reset}
        className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#D02B13] px-6 py-3 font-display text-sm font-black text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E8341A]/60 focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
      >
        Reintentar
      </button>
    </div>
  );
}
