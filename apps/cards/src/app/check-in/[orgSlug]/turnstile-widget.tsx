'use client';

import { useEffect, useRef } from 'react';

interface TurnstileApi {
  render: (el: HTMLElement, options: Record<string, unknown>) => string;
  remove: (widgetId: string) => void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

const SCRIPT_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

let scriptPromise: Promise<TurnstileApi> | null = null;

/** Carga el script de Turnstile una sola vez por página. */
function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  scriptPromise ??= new Promise<TurnstileApi>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error('turnstile missing')));
    script.onerror = () => {
      scriptPromise = null;
      reject(new Error('turnstile failed to load'));
    };
    document.head.appendChild(script);
  });
  return scriptPromise;
}

interface TurnstileWidgetProps {
  siteKey: string;
  /** Token listo para enviar con el formulario (un solo uso). */
  onToken: (token: string) => void;
  /** El token venció o el reto falló: hay que resolverlo otra vez. */
  onExpire?: () => void;
  onLoadError?: () => void;
}

/**
 * Reto anti-bots de Cloudflare. Solo se muestra a quien se inscribe por
 * primera vez; para reintentar, se vuelve a montar (cambiando su `key`).
 */
export function TurnstileWidget({ siteKey, onToken, onExpire, onLoadError }: TurnstileWidgetProps) {
  const ref = useRef<HTMLDivElement>(null);
  // Callbacks frescos sin volver a pintar el widget.
  const handlers = useRef({ onToken, onExpire, onLoadError });
  useEffect(() => {
    handlers.current = { onToken, onExpire, onLoadError };
  });

  useEffect(() => {
    let widgetId: string | null = null;
    let cancelled = false;
    loadTurnstile()
      .then((turnstile) => {
        if (cancelled || !ref.current) return;
        widgetId = turnstile.render(ref.current, {
          sitekey: siteKey,
          action: 'check-in',
          language: 'es',
          callback: (token: string) => handlers.current.onToken(token),
          'expired-callback': () => handlers.current.onExpire?.(),
          'error-callback': () => handlers.current.onExpire?.(),
        });
      })
      .catch(() => {
        if (!cancelled) handlers.current.onLoadError?.();
      });
    return () => {
      cancelled = true;
      if (widgetId && window.turnstile) window.turnstile.remove(widgetId);
    };
  }, [siteKey]);

  return <div ref={ref} className="flex min-h-[65px] justify-center" />;
}
