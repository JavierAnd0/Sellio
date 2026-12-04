'use client';

import { useEffect, useState } from 'react';

import { CardBackFromDesign, CardFromDesign } from '@/components/cards/card-renderer';

interface PreviewPayload {
  design: Record<string, unknown>;
  primaryColor: string;
  side: 'front' | 'back';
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

/** Public, data-free card preview for the native app's WKWebView. The app pushes the design via sellioSetPreview. */
export function PreviewClient() {
  const [payload, setPayload] = useState<PreviewPayload | null>(null);
  const [width, setWidth] = useState(380);

  useEffect(() => {
    const onResize = () => setWidth(cardWidth());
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
          (payload.side === 'back' ? (
            <CardBackFromDesign design={payload.design} primaryColor={payload.primaryColor} W={width} />
          ) : (
            <CardFromDesign design={payload.design} primaryColor={payload.primaryColor} W={width} H={Math.round(width * CARD_RATIO)} noShadow />
          ))}
      </main>
    </>
  );
}
