'use client';

import { useEffect, useState } from 'react';

import { CardBackFromDesign, CardFromDesign } from '@/components/cards/card-renderer';
import { WalletPassPreview } from '@/components/cards/wallet-pass-preview';

type PreviewView = 'card' | 'wallet';

interface PreviewPayload {
  design: Record<string, unknown>;
  primaryColor: string;
  side: 'front' | 'back';
  /** 'wallet' = el pase de Apple Wallet en vez de la tarjeta. Sin él (apps viejas): la tarjeta. */
  view?: PreviewView;
  /** Datos de la tarjeta que pinta el pase (no son parte del diseño). */
  pointsForReward?: number;
  rewardDescription?: string;
  orgName?: string | null;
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

  return (
    <>
      <style>{`html,body{background:transparent!important;margin:0;overflow:hidden;height:100%}`}</style>
      <main style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
        {payload &&
          ((payload.view ?? urlView) === 'wallet' ? (
            <WalletPassPreview
              design={payload.design}
              merchantPrimary={payload.primaryColor}
              orgName={payload.orgName ?? null}
              pointsForReward={payload.pointsForReward ?? (Number(payload.design.pointsForReward) || 10)}
              rewardDescription={payload.rewardDescription ?? ''}
              width={walletWidth}
            />
          ) : payload.side === 'back' ? (
            <CardBackFromDesign design={payload.design} primaryColor={payload.primaryColor} W={width} />
          ) : (
            <CardFromDesign design={payload.design} primaryColor={payload.primaryColor} W={width} H={Math.round(width * CARD_RATIO)} noShadow />
          ))}
      </main>
    </>
  );
}
