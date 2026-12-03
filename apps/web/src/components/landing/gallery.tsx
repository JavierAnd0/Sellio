'use client';

import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react';
import { WalletPass, type StampIcon } from '@/components/wallet/wallet-pass';
import { Reveal } from './reveal';

interface Sample {
  id: string;
  name: string;
  kind: string;
  color: string;
  icon: StampIcon;
  reward: string;
  stamps: number;
  holder: string;
}

const SAMPLES: Sample[] = [
  { id: 'cafe', name: 'Café Central', kind: 'Cafetería en Bogotá', color: '#E8341A', icon: 'cafe', reward: 'Un tinto gratis', stamps: 6, holder: 'Laura M.' },
  { id: 'nube', name: 'La Nube', kind: 'Heladería en Medellín', color: '#1F3E8C', icon: 'helado', reward: 'Un cono doble', stamps: 3, holder: 'Andrés R.' },
  { id: 'tito', name: 'Don Tito', kind: 'Barbería en Cali', color: '#1E6B47', icon: 'estrella', reward: 'Un corte gratis', stamps: 8, holder: 'Camilo P.' },
  { id: 'espiga', name: 'La Espiga', kind: 'Panadería en Bogotá', color: '#B8741A', icon: 'cafe', reward: 'Pan y tinto gratis', stamps: 9, holder: 'Sofía G.' },
];

const SWIPE_DISTANCE = 90;
const FLY_MS = 320;

/** Posición de cada tarjeta según su lugar en la pila (0 = arriba). */
function stackTransform(depth: number) {
  if (depth === 0) return 'translate3d(0,0,0) rotate(0deg) scale(1)';
  if (depth === 1) return 'translate3d(22px,-14px,0) rotate(6deg) scale(0.95)';
  if (depth === 2) return 'translate3d(-20px,-24px,0) rotate(-6deg) scale(0.9)';
  return 'translate3d(0,-30px,0) rotate(0deg) scale(0.86)';
}

export default function LandingGallery() {
  const [index, setIndex] = useState(0);
  const [dx, setDx] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [leaving, setLeaving] = useState<0 | 1 | -1>(0);
  const start = useRef<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const n = SAMPLES.length;
  const current = SAMPLES[index]!;

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const go = useCallback(
    (dir: 1 | -1) => {
      if (leaving) return;
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (reduce) {
        setIndex((i) => (i + dir + n) % n);
        setDx(0);
        return;
      }
      setLeaving(dir);
      timer.current = setTimeout(() => {
        setIndex((i) => (i + dir + n) % n);
        setLeaving(0);
        setDx(0);
      }, FLY_MS);
    },
    [leaving, n],
  );

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (leaving) return;
    start.current = e.clientX;
    setDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (start.current === null) return;
    setDx(e.clientX - start.current);
  };
  const onPointerUp = () => {
    if (start.current === null) return;
    start.current = null;
    setDragging(false);
    if (Math.abs(dx) > SWIPE_DISTANCE) go(dx < 0 ? 1 : -1);
    else setDx(0);
  };

  return (
    <section className="bg-white pt-2 lg:pt-2">
      <div
        role="group"
        aria-roledescription="carrusel"
        aria-label="Ejemplos de tarjetas"
        className="relative mx-2 overflow-hidden rounded-[20px]"
        style={{
          backgroundColor: `color-mix(in srgb, ${current.color} 46%, #0A0A0A)`,
          transition: 'background-color 600ms cubic-bezier(0.16, 1, 0.3, 1)',
        }}
      >
        <Reveal className="mx-auto flex max-w-[1440px] flex-col justify-between gap-5 px-5 pt-14 sm:px-8 lg:flex-row lg:items-end lg:px-12 lg:pt-20">
          <h2
            className="rv-text max-w-[13ch] text-balance font-extrabold leading-[0.92] tracking-[-0.038em] text-white"
            style={{ fontSize: 'clamp(44px, 6.4vw, 96px)' }}
          >
            Cada negocio, su propia tarjeta.
          </h2>
          <p className="rv-text flex items-center gap-4 text-base font-semibold text-white/85">
            <span aria-live="polite">{current.kind}</span>
            <span className="tabular-nums text-white/70">
              {index + 1} / {n}
            </span>
          </p>
        </Reveal>

          <div className="relative flex h-[540px] items-center justify-center sm:h-[640px]">
            {/* Nombre gigante detrás de la pila */}
            <p
              key={current.id}
              className="landing-gallery-name pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 select-none text-balance px-4 text-center font-extrabold leading-[0.85] tracking-[-0.045em] text-white"
              style={{ fontSize: 'clamp(64px, 14vw, 220px)' }}
              aria-hidden
            >
              {current.name}
            </p>

            {/* Pila de tarjetas */}
            <div className="relative w-[280px] sm:w-[340px]" style={{ touchAction: 'pan-y' }}>
              {SAMPLES.map((s, i) => {
                const depth = (i - index + n) % n;
                const top = depth === 0;
                let transform = stackTransform(depth);
                if (top && leaving) {
                  transform = `translate3d(${leaving * -140}%, 40px, 0) rotate(${leaving * -22}deg)`;
                } else if (top && dx) {
                  transform = `translate3d(${dx}px, ${Math.abs(dx) * 0.08}px, 0) rotate(${dx / 16}deg)`;
                }
                return (
                  <div
                    key={s.id}
                    className={`${top ? 'relative cursor-grab active:cursor-grabbing' : 'absolute inset-x-0 top-0'} select-none`}
                    style={{
                      transform,
                      zIndex: n - depth,
                      opacity: depth > 2 ? 0 : 1,
                      transition:
                        top && dragging
                          ? 'none'
                          : `transform ${FLY_MS + 180}ms cubic-bezier(0.16, 1, 0.3, 1), opacity ${depth > 2 ? 120 : 300}ms`,
                      boxShadow: '0 30px 60px -25px rgb(0 0 0 / 0.6)',
                      borderRadius: '0.8em',
                    }}
                    onPointerDown={top ? onPointerDown : undefined}
                    onPointerMove={top ? onPointerMove : undefined}
                    onPointerUp={top ? onPointerUp : undefined}
                    onPointerCancel={top ? onPointerUp : undefined}
                    aria-hidden={!top}
                  >
                    <WalletPass
                      name={s.name}
                      stamps={s.stamps}
                      reward={s.reward}
                      holder={s.holder}
                      color={s.color}
                      icon={s.icon}
                      scale={14.5}
                    />
                  </div>
                );
              })}
            </div>
          </div>

          <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-4 px-5 pb-8 sm:px-8 lg:px-12">
            <button
              type="button"
              onClick={() => go(-1)}
              className="inline-flex min-h-11 items-center rounded-full bg-white px-5 text-sm font-semibold text-[#0A0A0A] transition-opacity hover:opacity-85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-black"
            >
              Anterior
            </button>
            <span className="hidden text-sm font-medium text-white/80 sm:block">Arrastra la tarjeta para ver la siguiente</span>
            <button
              type="button"
              onClick={() => go(1)}
              className="inline-flex min-h-11 items-center rounded-full bg-white px-5 text-sm font-semibold text-[#0A0A0A] transition-opacity hover:opacity-85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-black"
            >
              Siguiente
            </button>
          </div>
      </div>
    </section>
  );
}
