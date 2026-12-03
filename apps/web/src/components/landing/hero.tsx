'use client';

import type React from 'react';
import { useEffect, useRef, useState } from 'react';
import {
  motion,
  useMotionTemplate,
  useMotionValue,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
  type MotionValue,
} from 'motion/react';
import { STAMP_GOAL, StampGlyph, WalletPass, type StampIcon } from '@/components/wallet/wallet-pass';
import { NameForm } from './name-form';

/**
 * Inicio contado con el scroll: el hero se queda fijo mientras la tarjeta sube,
 * se llena de sellos, se voltea con el premio y se abre en abanico con otras marcas.
 * Progreso p (0→1) del contenedor alto:
 *   0–.12 entra la tarjeta · .14–.44 sellos · .46–.60 vuelta al premio
 *   .64–.80 abanico · .84–1 cierre con formulario
 */

interface Sample {
  id: string;
  name: string;
  color: string;
  icon: StampIcon;
  reward: string;
  holder: string;
  stamps: number;
}

const MAIN: Sample = { id: 'cafe', name: 'Café Central', color: '#E8341A', icon: 'cafe', reward: 'Un tinto gratis', holder: 'Laura M.', stamps: 3 };
const OTHERS: (Sample & { x: string; r: number; y: string })[] = [
  { id: 'nube', name: 'La Nube', color: '#1F3E8C', icon: 'helado', reward: 'Un cono doble', holder: 'Andrés R.', stamps: 4, x: '-86%', r: -11, y: '7%' },
  { id: 'tito', name: 'Don Tito', color: '#1E6B47', icon: 'estrella', reward: 'Un corte gratis', holder: 'Camilo P.', stamps: 8, x: '86%', r: 11, y: '7%' },
  { id: 'espiga', name: 'La Espiga', color: '#B8741A', icon: 'cafe', reward: 'Pan y tinto gratis', holder: 'Sofía G.', stamps: 6, x: '0%', r: 0, y: '-16%' },
];

/** Ancho de la tarjeta: cabe en el viewport en cualquier pantalla. */
const CW = 'min(80vw, 420px, calc((100svh - 250px) * 0.78))';
const EM = 'calc(var(--cw) / 21.25)';

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** Reverso del pase: el premio listo para canjear. */
function PassBack({ s, name }: { s: Sample; name: string }) {
  return (
    <div
      className="flex h-full w-full flex-col justify-between overflow-hidden rounded-[0.8em] p-[1.1em] text-white"
      style={{
        backgroundColor: s.color,
        backgroundImage: 'linear-gradient(180deg, rgb(255 255 255 / 0.07), rgb(0 0 0 / 0.08))',
        fontFamily: '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Helvetica Neue", Helvetica, Arial, sans-serif',
      }}
    >
      <div className="flex items-center justify-between text-[0.75em] font-semibold uppercase tracking-[0.04em] text-white/80">
        <span>Premio</span>
        <span>
          {STAMP_GOAL}/{STAMP_GOAL}
        </span>
      </div>
      <div>
        <StampGlyph icon={s.icon} className="h-[4.2em] w-[4.2em]" />
        <p className="mt-[0.5em] text-[2.6em] font-extrabold leading-[0.95] tracking-[-0.02em]">{s.reward}</p>
        <p className="mt-[0.45em] text-[1.1em] text-white/85">Listo para canjear</p>
      </div>
      <div className="flex items-end justify-between gap-[1em] border-t border-white/20 pt-[0.8em] text-[0.875em]">
        <span className="min-w-0 truncate font-semibold">{name}</span>
        <span className="shrink-0 text-white/80">{s.holder}</span>
      </div>
    </div>
  );
}

/** Bloque de texto que aparece y se va en un tramo del scroll. */
function Act({
  p,
  range,
  className = '',
  children,
}: {
  p: MotionValue<number>;
  /** [entra, visible, empieza a irse, se fue] o [entra, visible] para quedarse. Siempre dentro de 0–1. */
  range: [number, number, number, number] | [number, number];
  className?: string;
  children: React.ReactNode;
}) {
  const stays = range.length === 2;
  const opacity = useTransform(p, range, stays ? [0, 1] : [0, 1, 1, 0]);
  const visibility = useTransform(opacity, (o) => (o < 0.02 ? 'hidden' : 'visible'));
  const y = useTransform(p, range, stays ? [40, 0] : [40, 0, 0, -40]);
  const filter = useTransform(p, range, stays ? ['blur(10px)', 'blur(0px)'] : ['blur(10px)', 'blur(0px)', 'blur(0px)', 'blur(10px)']);
  return (
    <div className={`pointer-events-none absolute ${className}`}>
      <motion.div style={{ opacity, visibility, y, filter }}>{children}</motion.div>
    </div>
  );
}

export default function LandingHero() {
  const reduce = useReducedMotion();
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState(false);
  const [stamps, setStamps] = useState(MAIN.stamps);
  const shown = name.trim() || MAIN.name;

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)');
    const set = () => setMobile(mq.matches);
    set();
    mq.addEventListener('change', set);
    return () => mq.removeEventListener('change', set);
  }, []);

  const track = useRef<HTMLElement>(null);
  const { scrollYProgress: p } = useScroll({ target: track, offset: ['start start', 'end end'] });

  /* Sellos según el scroll: cada tramo suma uno (los nuevos caen con su animación). */
  useMotionValueEvent(p, 'change', (v) => {
    const n = MAIN.stamps + Math.round(clamp01((v - 0.14) / 0.3) * (STAMP_GOAL - MAIN.stamps));
    setStamps((prev) => (prev === n ? prev : n));
  });

  /* Tarjeta: sube, se voltea dos veces, se achica para el abanico. */
  const cardY = useTransform(p, [0, 0.12, 0.64, 0.8], ['46vh', '0vh', '0vh', mobile ? '4vh' : '7vh']);
  const cardRot = useTransform(p, [0, 0.12], [-9, 0]);
  const flip = useTransform(p, [0.46, 0.6, 0.64, 0.78], [0, 180, 180, 360]);
  const groupScale = useTransform(p, [0, 0.12, 0.64, 0.8], [0.92, 1, 1, mobile ? 0.44 : 0.66]);
  const fan = useTransform(p, [0.64, 0.8], [0, 1]);
  const bg = useTransform(p, [0, 0.62, 0.74], ['#701D11', '#701D11', '#15120F']);

  /* Intro: titular y formulario se van al empezar a bajar. */
  const introOpacity = useTransform(p, [0, 0.07], [1, 0]);
  const introY = useTransform(p, [0, 0.1], ['0vh', '-14vh']);
  const introVis = useTransform(introOpacity, (o) => (o < 0.02 ? 'hidden' : 'visible'));
  const cueOpacity = useTransform(p, [0, 0.03], [1, 0]);

  /* Inclinación con el puntero (resorte) y brillo que la sigue. */
  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const tiltX = useSpring(useTransform(my, [-1, 1], [12, -12]), { stiffness: 160, damping: 18 });
  const tiltY = useSpring(useTransform(mx, [-1, 1], [-16, 16]), { stiffness: 160, damping: 18 });
  const rotateY = useTransform(() => flip.get() + tiltY.get());
  const gx = useTransform(mx, [-1, 1], [10, 90]);
  const gy = useTransform(my, [-1, 1], [10, 90]);
  const glare = useMotionTemplate`radial-gradient(circle at ${gx}% ${gy}%, rgb(255 255 255 / 0.55), rgb(255 255 255 / 0) 55%)`;

  const onMove = (e: React.PointerEvent) => {
    if (reduce || e.pointerType !== 'mouse') return;
    mx.set((e.clientX / window.innerWidth) * 2 - 1);
    my.set((e.clientY / window.innerHeight) * 2 - 1);
  };
  const onLeave = () => {
    mx.set(0);
    my.set(0);
  };

  const done = stamps >= STAMP_GOAL;

  return (
    <motion.section
      id="inicio"
      ref={track}
      onPointerMove={onMove}
      onPointerLeave={onLeave}
      className="relative h-[460vh] text-white"
      style={{ backgroundColor: bg }}
    >
      <div className="sticky top-0 h-[100svh] overflow-hidden" style={{ '--cw': CW } as React.CSSProperties}>
        {/* ── Intro ─────────────────────────────────────────────── */}
        <motion.div
          style={{ opacity: introOpacity, y: introY, visibility: introVis }}
          className="absolute inset-x-0 top-0 z-20 flex flex-col items-center px-5 pt-24 text-center sm:pt-28 lg:pt-32"
        >
          <motion.h1
            initial={reduce ? false : { opacity: 0, y: 40, filter: 'blur(12px)' }}
            animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
            transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
            className="max-w-[13ch] text-balance font-extrabold leading-[0.9] tracking-[-0.04em] sm:max-w-[16ch]"
            style={{ fontSize: 'clamp(46px, 7.4vw, 112px)' }}
          >
            La tarjeta de sellos que no se pierde.
          </motion.h1>
          <motion.p
            initial={reduce ? false : { opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="mt-5 max-w-[38ch] text-lg leading-snug text-white/85 sm:text-[21px]"
          >
            Vive en el Wallet de tus clientes. Sin apps y sin cartón.
          </motion.p>
          <motion.div
            initial={reduce ? false : { opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.32, ease: [0.16, 1, 0.3, 1] }}
            className="mt-8 flex w-full justify-center"
          >
            <NameForm value={name} onChange={setName} />
          </motion.div>
        </motion.div>

        {/* ── Textos de cada tramo ──────────────────────────────── */}
        <Act p={p} range={[0.12, 0.17, 0.4, 0.45]} className="inset-x-5 top-20 text-center md:inset-x-auto md:left-14 md:top-1/2 md:max-w-[28vw] md:-translate-y-1/2 md:text-left">
          <h2 className="text-[clamp(34px,4.4vw,68px)] font-extrabold leading-[0.95] tracking-[-0.035em]">Cada compra, un sello.</h2>
          <p className="mt-3 text-base leading-snug text-white/80 md:text-lg">Tu cajero lo suma y la tarjeta se actualiza sola en el Wallet.</p>
        </Act>
        <Act p={p} range={[0.46, 0.51, 0.6, 0.64]} className="inset-x-5 top-20 text-center md:inset-x-auto md:left-14 md:top-1/2 md:max-w-[28vw] md:-translate-y-1/2 md:text-left">
          <h2 className="text-[clamp(34px,4.4vw,68px)] font-extrabold leading-[0.95] tracking-[-0.035em]">Diez sellos, un premio.</h2>
          <p className="mt-3 text-base leading-snug text-white/80 md:text-lg">Queda listo para canjear, y tu cliente vuelve por él.</p>
        </Act>
        <Act p={p} range={[0.66, 0.72, 0.82, 0.86]} className="inset-x-5 top-20 text-center md:top-24">
          <h2 className="mx-auto max-w-[16ch] text-[clamp(34px,4.8vw,76px)] font-extrabold leading-[0.95] tracking-[-0.035em]">
            Con tu color, tu sello y tu premio.
          </h2>
        </Act>
        <Act p={p} range={[0.86, 0.91]} className="inset-x-5 top-20 text-center md:top-24">
          <h2 className="mx-auto max-w-[16ch] text-[clamp(34px,4.8vw,76px)] font-extrabold leading-[0.95] tracking-[-0.035em]">
            Crea la tuya. Es gratis.
          </h2>
        </Act>

        {/* Contador del tramo de sellos (escritorio) */}
        <Act p={p} range={[0.14, 0.18, 0.58, 0.62]} className="right-14 top-1/2 hidden -translate-y-1/2 text-right md:block">
          <p className="text-[clamp(64px,8vw,132px)] font-extrabold leading-none tracking-[-0.05em] tabular-nums">
            {stamps}
            <span className="text-white/40">/{STAMP_GOAL}</span>
          </p>
          <p className="mt-2 text-lg font-semibold text-white/80">{done ? 'Premio listo' : 'sellos'}</p>
        </Act>

        {/* ── Tarjetas ──────────────────────────────────────────── */}
        <div className="absolute inset-0 flex items-center justify-center" style={{ paddingTop: mobile ? '9vh' : 0 }}>
          <motion.div style={{ y: cardY, scale: groupScale, width: 'var(--cw)' }} className="relative">
            {OTHERS.map((o, i) => (
              <Sibling key={o.id} s={o} fan={fan} name={name.trim() || o.name} order={i} />
            ))}

            <motion.div
              initial={reduce ? false : { y: 160, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ duration: 1.1, delay: 0.25, ease: [0.16, 1, 0.3, 1] }}
              style={{ rotate: cardRot, perspective: 1400 }}
              className="relative z-10"
            >
              <motion.div
                drag={mobile ? 'x' : true}
                dragSnapToOrigin
                dragElastic={0.22}
                dragTransition={{ bounceStiffness: 260, bounceDamping: 14 }}
                whileTap={{ scale: 0.97, cursor: 'grabbing' }}
                className="cursor-grab"
                style={{ rotateX: tiltX, rotateY, transformStyle: 'preserve-3d' }}
              >
                {/* Frente */}
                <div
                  className="relative overflow-hidden rounded-[0.8em] shadow-[0_40px_80px_-30px_rgb(0_0_0/0.7)]"
                  style={{ fontSize: EM, backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden' }}
                >
                  <WalletPass name={shown} stamps={stamps} reward={MAIN.reward} holder={MAIN.holder} color={MAIN.color} icon={MAIN.icon} scale={EM} />
                  <motion.span className="pointer-events-none absolute inset-0 mix-blend-soft-light" style={{ background: glare }} aria-hidden />
                </div>
                {/* Reverso */}
                <div
                  className="absolute inset-0 shadow-[0_40px_80px_-30px_rgb(0_0_0/0.7)]"
                  style={{ fontSize: EM, transform: 'rotateY(180deg)', backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden', borderRadius: '0.8em' }}
                >
                  <PassBack s={MAIN} name={shown} />
                </div>
              </motion.div>
            </motion.div>
          </motion.div>
        </div>

        {/* Formulario final */}
        <Act p={p} range={[0.88, 0.93]} className="inset-x-5 bottom-[7vh] md:bottom-[9vh]">
          <div className="pointer-events-auto flex w-full justify-center">
            <NameForm value={name} onChange={setName} />
          </div>
        </Act>

        {/* Indicación para bajar */}
        <motion.p
          style={{ opacity: cueOpacity }}
          className="pointer-events-none absolute bottom-5 left-1/2 z-30 -translate-x-1/2 rounded-full bg-[#0A0A0A]/60 px-4 py-2 text-[13px] font-semibold text-white"
        >
          Baja y mira cómo se llena
        </motion.p>
      </div>
    </motion.section>
  );
}

function Sibling({
  s,
  fan,
  name,
  order,
}: {
  s: (typeof OTHERS)[number];
  fan: MotionValue<number>;
  name: string;
  order: number;
}) {
  const x = useTransform(fan, [0, 1], ['0%', s.x]);
  const y = useTransform(fan, [0, 1], ['0%', s.y]);
  const rotate = useTransform(fan, [0, 1], [0, s.r]);
  const opacity = useTransform(fan, [0, 0.15], [0, 1]);
  return (
    <motion.div
      aria-hidden
      className="absolute inset-x-0 top-0 overflow-hidden rounded-[0.8em] shadow-[0_30px_60px_-28px_rgb(0_0_0/0.6)]"
      style={{ x, y, rotate, opacity, fontSize: EM, zIndex: order === 2 ? 0 : 5 }}
    >
      <WalletPass name={name} stamps={s.stamps} reward={s.reward} holder={s.holder} color={s.color} icon={s.icon} scale={EM} />
    </motion.div>
  );
}
