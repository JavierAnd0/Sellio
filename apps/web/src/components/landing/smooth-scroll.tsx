'use client';

import { ReactLenis } from 'lenis/react';
import 'lenis/dist/lenis.css';
import { useEffect, useState } from 'react';

/** Scroll suave (Lenis) solo en la landing; se apaga con "reducir movimiento". */
export function SmoothScroll() {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    setEnabled(!window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }, []);
  if (!enabled) return null;
  return <ReactLenis root options={{ lerp: 0.09, anchors: { offset: -64 } }} />;
}
