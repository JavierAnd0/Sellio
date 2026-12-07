'use client';

import { useEffect, useState } from 'react';

import { CardBackFromDesign, CardFromDesign } from '@/components/cards/card-renderer';
import { WalletPassPreview } from '@/components/cards/wallet-pass-preview';

type PreviewView = 'card' | 'wallet';

export interface PreviewPayload {
  design: Record<string, unknown>;
  primaryColor: string;
  side: 'front' | 'back';
  /** 'wallet' = el pase de Apple Wallet en vez de la tarjeta. Sin él (apps viejas): la tarjeta. */
  view?: PreviewView;
  /** Datos de la tarjeta que pinta el pase (no son parte del diseño). */
  pointsForReward?: number;
  rewardDescription?: string;
  orgName?: string | null;
  /** organizations.logo_url; el pase solo lo usa si es del Storage del proyecto, y la vista previa igual. */
  logoUrl?: string | null;
  /**
   * Si viene, la página avisa `rendered:<renderId>` cuando ese payload ya está
   * pintado (la app toma miniaturas con `takeSnapshot`). Apps viejas no lo mandan.
   */
  renderId?: string;
}

declare global {
  interface Window {
    sellioSetPreview?: (payload: PreviewPayload) => void;
    webkit?: { messageHandlers?: { sellioPreview?: { postMessage: (message: string) => void } } };
  }
}

const CARD_RATIO = 230 / 380;

function cardWidth() {
  return Math.max(120, Math.min(window.innerWidth - 32, 380));
}

/** El pase es más alto que ancho: se ajusta también al alto del WKWebView. */
function passWidth() {
  const byHeight = (window.innerHeight - 16) * 0.68;
  return Math.max(120, Math.min(window.innerWidth - 32, byHeight, 340));
}

/** `?view=wallet` abre directo en el pase (el mensaje de la app manda después). */
function initialView(): PreviewView {
  return new URLSearchParams(window.location.search).get('view') === 'wallet' ? 'wallet' : 'card';
}

/** Public, data-free card preview for the native app's WKWebView. The app pushes the design via sellioSetPreview. */
export function PreviewClient() {
  const [payload, setPayload] = useState<PreviewPayload | null>(null);
  const [width, setWidth] = useState(380);
  const [walletWidth, setWalletWidth] = useState(320);
  const [urlView, setUrlView] = useState<PreviewView>('card');

  useEffect(() => {
    setUrlView(initialView());
    const onResize = () => {
      setWidth(cardWidth());
      setWalletWidth(passWidth());
    };
    onResize();
    window.addEventListener('resize', onResize);
    window.sellioSetPreview = (next) => setPayload(next);
    // Tell the native side it can push the design now (it waits for this before calling sellioSetPreview).
    window.webkit?.messageHandlers?.sellioPreview?.postMessage('mounted');
    return () => {
      window.removeEventListener('resize', onResize);
      delete window.sellioSetPreview;
    };
  }, []);

  // Tell the native side the first render is on screen.
  const hasPayload = payload !== null;
  useEffect(() => {
    if (!hasPayload) return;
    const id = requestAnimationFrame(() => window.webkit?.messageHandlers?.sellioPreview?.postMessage('ready'));
    return () => cancelAnimationFrame(id);
  }, [hasPayload]);

  // Cada payload con renderId: cuando las imágenes (sello propio, logo) y las fuentes ya cargaron, y dos frames
  // después de pintarlo. Así la miniatura de la app no se toma con una imagen a medio cargar.
  const renderId = payload?.renderId;
  useEffect(() => {
    if (!renderId) return;
    let cancelled = false;
    let first = 0;
    let second = 0;
    const assetsReady = Promise.race([
      Promise.all([
        ...Array.from(document.images, (img) => img.decode().catch(() => {})),
        document.fonts?.ready.catch(() => {}),
      ]),
      // Tope: una imagen que no carga no frena la miniatura (la app espera 6 s).
      new Promise((resolve) => setTimeout(resolve, 3000)),
    ]);
    void assetsReady.then(() => {
      if (cancelled) return;
      first = requestAnimationFrame(() => {
        second = requestAnimationFrame(() => window.webkit?.messageHandlers?.sellioPreview?.postMessage(`rendered:${renderId}`));
      });
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
  }, [payload, renderId]);

  return (
    <>
      <style>{`html,body{background:transparent!important;margin:0;overflow:hidden;height:100%}`}</style>
      <main style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
        {payload && <PreviewContent payload={payload} urlView={urlView} width={width} walletWidth={walletWidth} />}
      </main>
    </>
  );
}

/** Lo que se pinta para un payload: la tarjeta (frente o reverso) o el pase de Wallet. */
export function PreviewContent({
  payload,
  urlView,
  width,
  walletWidth,
}: {
  payload: PreviewPayload;
  urlView: PreviewView;
  width: number;
  walletWidth: number;
}) {
  if ((payload.view ?? urlView) === 'wallet') {
    return (
      <WalletPassPreview
        design={payload.design}
        merchantPrimary={payload.primaryColor}
        orgName={payload.orgName ?? null}
        logoUrl={payload.logoUrl ?? null}
        pointsForReward={payload.pointsForReward ?? (Number(payload.design.pointsForReward) || 10)}
        rewardDescription={payload.rewardDescription ?? ''}
        width={walletWidth}
      />
    );
  }
  if (payload.side === 'back') {
    return <CardBackFromDesign design={payload.design} primaryColor={payload.primaryColor} W={width} />;
  }
  return (
    <CardFromDesign
      design={payload.design}
      primaryColor={payload.primaryColor}
      W={width}
      H={Math.round(width * CARD_RATIO)}
      noShadow
    />
  );
}
