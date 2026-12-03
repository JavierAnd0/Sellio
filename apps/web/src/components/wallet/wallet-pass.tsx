/**
 * Maqueta fiel de un pase de Apple Wallet (storeCard): logo, campo de cabecera,
 * franja de sellos, campos y código QR. Usa la tipografía del sistema, como iOS.
 * Todo se mide en `em`: cambia `scale` (px por em) para hacerlo más grande o pequeño.
 */

export const STAMP_GOAL = 10;

export type StampIcon = 'cafe' | 'helado' | 'estrella';

export const PASS_COLORS = [
  { id: 'coral', label: 'Coral', hex: '#E8341A' },
  { id: 'verde', label: 'Verde', hex: '#1E6B47' },
  { id: 'azul', label: 'Azul', hex: '#1F3E8C' },
  { id: 'mostaza', label: 'Mostaza', hex: '#B8741A' },
] as const;

const SYSTEM_FONT =
  '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Helvetica Neue", Helvetica, Arial, sans-serif';

function IconShape({ icon }: { icon: StampIcon }) {
  if (icon === 'helado') {
    return (
      <path d="M12 2.2a5.3 5.3 0 0 1 5.2 6.4A2.6 2.6 0 0 1 16 13.6H8a2.6 2.6 0 0 1-1.2-5A5.3 5.3 0 0 1 12 2.2Zm-3.6 12.9h7.2L12.8 22a.9.9 0 0 1-1.6 0Z" />
    );
  }
  if (icon === 'estrella') {
    return (
      <path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5-4.8-4.6 6.6-.9Z" />
    );
  }
  // Taza de café con vapor
  return (
    <>
      <path d="M3.5 10h13.2v4.6A6 6 0 0 1 10.7 20.6h-1.2a6 6 0 0 1-6-6Zm13.2 1.2h1.1a3 3 0 0 1 0 6h-1.6a7 7 0 0 0 .5-1.8h1.1a1.2 1.2 0 0 0 0-2.4h-1.1Z" />
      <path d="M8 3.2c.9.9.9 2 0 2.9s-.9 2 0 2.9M11.6 3.2c.9.9.9 2 0 2.9s-.9 2 0 2.9" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </>
  );
}

/** El ícono de sello suelto, para usarlo fuera del pase. */
export function StampGlyph({ icon, className = '' }: { icon: StampIcon; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden>
      <IconShape icon={icon} />
    </svg>
  );
}

/** QR determinista con patrones de posición reales (no codifica nada). */
export function QrCode({ seed }: { seed: string }) {
  const n = 25;
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const rand = () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
  const inFinder = (x: number, y: number) =>
    (x < 8 && y < 8) || (x >= n - 8 && y < 8) || (x < 8 && y >= n - 8);
  let d = '';
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (inFinder(x, y)) continue;
      const timing = (x === 6 || y === 6) && (x + y) % 2 === 0;
      if (timing || rand() < 0.48) d += `M${x} ${y}h1v1h-1z`;
    }
  }
  const finder = (x: number, y: number) =>
    `M${x} ${y}h7v7h-7zM${x + 1} ${y + 1}v5h5v-5zM${x + 2} ${y + 2}h3v3h-3z`;
  return (
    <svg viewBox={`-1 -1 ${n + 2} ${n + 2}`} className="block h-full w-full" shapeRendering="crispEdges" aria-hidden>
      <path d={finder(0, 0) + finder(n - 7, 0) + finder(0, n - 7)} fill="#000" fillRule="evenodd" />
      <path d={d} fill="#000" />
    </svg>
  );
}

interface WalletPassProps {
  name: string;
  stamps: number;
  reward: string;
  holder?: string;
  color?: string;
  icon?: StampIcon;
  /** px por em (o cualquier longitud CSS, p. ej. '4cqw'): 16 ≈ pase de 340px de ancho. */
  scale?: number | string;
  showBarcode?: boolean;
  /** Anima la entrada de los sellos en secuencia. */
  sequence?: boolean;
  className?: string;
}

export function WalletPass({
  name,
  stamps,
  reward,
  holder = 'Laura M.',
  color = PASS_COLORS[0].hex,
  icon = 'cafe',
  scale = 16,
  showBarcode = true,
  sequence = false,
  className = '',
}: WalletPassProps) {
  const shown = Math.min(stamps, STAMP_GOAL);
  const done = shown >= STAMP_GOAL;
  const label = 'text-[0.6875em] font-semibold uppercase tracking-[0.02em] text-white/75';

  return (
    <div
      className={`relative w-full overflow-hidden rounded-[0.8em] text-white ${className}`}
      style={{
        fontSize: scale,
        fontFamily: SYSTEM_FONT,
        backgroundColor: color,
        backgroundImage: 'linear-gradient(180deg, rgb(255 255 255 / 0.07), rgb(0 0 0 / 0.08))',
      }}
    >
      {/* Cabecera: logo + campo */}
      <div className="flex items-start justify-between gap-[0.75em] px-[1em] pb-[0.7em] pt-[0.85em]">
        <span className="min-w-0 truncate text-[1.375em] font-extrabold leading-tight tracking-[-0.015em]">
          {name.trim() || 'Tu negocio'}
        </span>
        <span className="shrink-0 text-right leading-tight">
          <span className={`block ${label}`}>Sellos</span>
          <span className="block text-[1.125em] font-medium tabular-nums">
            {shown}/{STAMP_GOAL}
          </span>
        </span>
      </div>

      {/* Franja de sellos */}
      <div
        className="grid grid-cols-5 gap-x-[0.5em] gap-y-[0.55em] px-[1.1em] py-[0.9em]"
        style={{ backgroundColor: 'rgb(0 0 0 / 0.1)' }}
        role="img"
        aria-label={`${shown} de ${STAMP_GOAL} sellos`}
      >
        {Array.from({ length: STAMP_GOAL }, (_, i) => {
          const on = i < shown;
          return (
            <span key={i} className="relative mx-auto block aspect-square w-full max-w-[3em]">
              <svg viewBox="0 0 24 24" className="absolute inset-0 h-full w-full text-white/25" fill="currentColor" aria-hidden>
                <IconShape icon={icon} />
              </svg>
              {on && (
                <svg
                  viewBox="0 0 24 24"
                  className={`absolute inset-0 h-full w-full text-white ${sequence ? 'landing-stamp' : 'landing-stamp-now'}`}
                  style={sequence ? ({ '--i': i } as React.CSSProperties) : undefined}
                  fill="currentColor"
                  aria-hidden
                >
                  <IconShape icon={icon} />
                </svg>
              )}
            </span>
          );
        })}
      </div>

      {/* Campos */}
      <div className="grid grid-cols-[1.4fr_1fr] gap-[0.75em] px-[1em] pt-[0.85em]">
        <div className="min-w-0 leading-tight">
          <span className={`block ${label}`}>{done ? 'Premio' : 'Próximo premio'}</span>
          <span className="mt-[0.15em] block truncate text-[1em]">
            {done ? 'Listo para canjear' : reward}
          </span>
        </div>
        <div className="min-w-0 text-right leading-tight">
          <span className={`block ${label}`}>Titular</span>
          <span className="mt-[0.15em] block truncate text-[1em]">{holder}</span>
        </div>
      </div>

      {/* Código */}
      {showBarcode ? (
        <div className="flex justify-center px-[1em] pb-[1.1em] pt-[1.1em]">
          <div className="flex flex-col items-center rounded-[0.45em] bg-white px-[0.7em] pb-[0.45em] pt-[0.7em]">
            <div className="h-[6.25em] w-[6.25em]">
              <QrCode seed={name || 'sellio'} />
            </div>
            <span className="mt-[0.35em] text-[0.6875em] text-black/80">Escanea para sumar puntos</span>
          </div>
        </div>
      ) : (
        <div className="h-[1em]" />
      )}
    </div>
  );
}
