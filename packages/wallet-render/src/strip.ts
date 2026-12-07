import { mixHex, type WalletDesign, type WalletStampShape } from './design';
import { STAMP_ICON_NODES } from './stamp-icons';

/** Área de la franja (strip.png) del storeCard en puntos; @2x = 750×246, @3x = 1125×369. */
export const STRIP_PT = { width: 375, height: 123 } as const;

/** Más sellos que esto no caben legibles: la franja pasa a barra de progreso. */
export const MAX_STAMP_ICONS = 12;
/** Sellos por fila; con 7–12 sellos se reparten en dos filas. */
export const MAX_STAMPS_PER_ROW = 6;
/** Opacidad de los sellos que faltan (como en los pases de referencia). */
export const FADED_OPACITY = 0.3;

/**
 * Margen lateral amplio: Apple documenta 375×123 pt para la franja del storeCard,
 * pero si algún iOS la llena a 375×144 recorta ~32 pt por lado. Con 34 pt los
 * sellos y la barra sobreviven a cualquiera de las dos medidas.
 */
const PAD_X = 34;
const PAD_Y = 14;
const MAX_STAMP = 58;

export interface StampSlot {
  /** Centro del sello, en puntos. */
  cx: number;
  cy: number;
  /** Alto del sello (la píldora es 1,5 veces más ancha). */
  size: number;
  earned: boolean;
}

export type StripLayout =
  | { kind: 'none' }
  | { kind: 'stamps'; rows: number; cols: number; slots: StampSlot[] }
  | {
      kind: 'progress';
      earned: number;
      total: number;
      ratio: number;
      icon: StampSlot;
      bar: { x: number; y: number; width: number; height: number };
    };

export function clampProgress(points: number, total: number): { earned: number; total: number } {
  const t = Math.max(1, Math.floor(Number.isFinite(total) ? total : 1));
  const e = Math.min(t, Math.max(0, Math.floor(Number.isFinite(points) ? points : 0)));
  return { earned: e, total: t };
}

function shapeWidthFactor(shape: WalletStampShape): number {
  return shape === 'pill' ? 1.5 : 1;
}

/**
 * Dónde va cada sello. Las tarjetas de puntos no tienen franja: el número va
 * grande en el campo principal, que Apple pinta sobre el fondo.
 */
export function layoutStrip(
  cardType: WalletDesign['cardType'],
  points: number,
  pointsForReward: number,
  shape: WalletStampShape = 'square',
): StripLayout {
  if (cardType !== 'stamps') return { kind: 'none' };
  const { earned, total } = clampProgress(points, pointsForReward);
  const wf = shapeWidthFactor(shape);
  const availW = STRIP_PT.width - PAD_X * 2;
  const availH = STRIP_PT.height - PAD_Y * 2;

  if (total > MAX_STAMP_ICONS) {
    const size = 56;
    const iconCx = PAD_X + (size * wf) / 2 + 6;
    const barX = PAD_X + size * wf + 30;
    const barH = 14;
    return {
      kind: 'progress',
      earned,
      total,
      ratio: earned / total,
      icon: { cx: iconCx, cy: STRIP_PT.height / 2, size, earned: earned > 0 },
      bar: {
        x: barX,
        y: STRIP_PT.height / 2 - barH / 2,
        width: STRIP_PT.width - PAD_X - 6 - barX,
        height: barH,
      },
    };
  }

  const rows = total > MAX_STAMPS_PER_ROW ? 2 : 1;
  const cols = Math.ceil(total / rows);
  const pitch = Math.min(availW / (cols * wf), availH / rows);
  const size = Math.min(MAX_STAMP, pitch * 0.78);
  const pitchX = pitch * wf;
  const gridH = rows * pitch;
  const top = (STRIP_PT.height - gridH) / 2;

  const slots: StampSlot[] = [];
  for (let r = 0; r < rows; r++) {
    const inRow = r === rows - 1 ? total - cols * (rows - 1) : cols;
    const rowW = inRow * pitchX;
    const left = (STRIP_PT.width - rowW) / 2;
    for (let c = 0; c < inRow; c++) {
      const i = r * cols + c;
      slots.push({
        cx: round(left + pitchX * (c + 0.5)),
        cy: round(top + pitch * (r + 0.5)),
        size: round(size),
        earned: i < earned,
      });
    }
  }
  return { kind: 'stamps', rows, cols, slots };
}

function round(n: number): number {
  return Math.round(n * 100) / 100;
}

function escapeAttr(value: string | number): string {
  return String(value).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

/** El ícono (lienzo 24×24 de Lucide) centrado en (cx, cy) con alto `size`. */
export function stampIconSvg(
  iconId: string,
  cx: number,
  cy: number,
  size: number,
  color: string,
  filled = false,
): string {
  const nodes = STAMP_ICON_NODES[iconId] ?? STAMP_ICON_NODES.check!;
  const k = size / 24;
  const children = nodes
    .map(([tag, attrs]) => {
      const a = Object.entries(attrs)
        .map(([name, v]) => `${name}="${escapeAttr(v)}"`)
        .join(' ');
      return `<${tag} ${a}/>`;
    })
    .join('');
  return (
    `<g transform="translate(${round(cx - size / 2)} ${round(cy - size / 2)}) scale(${round(k * 1000) / 1000})" ` +
    `fill="${filled ? color : 'none'}" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">` +
    `${children}</g>`
  );
}

function shapeSvg(shape: WalletStampShape, cx: number, cy: number, size: number, paint: string): string {
  const h = size / 2;
  switch (shape) {
    case 'circle':
      return `<circle cx="${cx}" cy="${cy}" r="${round(h)}" ${paint}/>`;
    case 'pill': {
      const w = size * 1.5;
      return `<rect x="${round(cx - w / 2)}" y="${round(cy - h)}" width="${round(w)}" height="${round(size)}" rx="${round(h)}" ${paint}/>`;
    }
    case 'diamond': {
      // Cuadrado girado 45° que cabe en la celda.
      const s = size / Math.SQRT2;
      return `<rect x="${round(cx - s / 2)}" y="${round(cy - s / 2)}" width="${round(s)}" height="${round(s)}" rx="${round(s * 0.14)}" transform="rotate(45 ${cx} ${cy})" ${paint}/>`;
    }
    case 'hexagon': {
      const pts = [
        [cx, cy - h],
        [cx + h, cy - h / 2],
        [cx + h, cy + h / 2],
        [cx, cy + h],
        [cx - h, cy + h / 2],
        [cx - h, cy - h / 2],
      ]
        .map(([x, y]) => `${round(x!)},${round(y!)}`)
        .join(' ');
      return `<polygon points="${pts}" stroke-linejoin="round" ${paint}/>`;
    }
    default:
      return `<rect x="${round(cx - h)}" y="${round(cy - h)}" width="${round(size)}" height="${round(size)}" rx="${round(size * 0.22)}" ${paint}/>`;
  }
}

/**
 * Un sello: ganado = forma sólida del color del texto con el ícono "calado" en
 * el color de fondo; pendiente = contorno e ícono al 30 % de opacidad.
 */
export function stampSvg(design: WalletDesign, slot: StampSlot, stampImageHref?: string | null): string {
  const { cx, cy, size, earned } = slot;
  const iconSize = size * (design.stampShape === 'diamond' ? 0.46 : 0.54);
  const icon = (color: string) =>
    stampImageHref
      ? stampImageSvg(stampImageHref, cx, cy, iconSize * 1.15)
      : stampIconSvg(design.stampIcon, cx, cy, iconSize, color, design.filledIcon);
  if (earned) {
    return shapeSvg(design.stampShape, cx, cy, size, `fill="${design.foreground}"`) + icon(design.background);
  }
  const stroke = Math.max(1.5, size * 0.045);
  return (
    `<g opacity="${FADED_OPACITY}">` +
    shapeSvg(
      design.stampShape,
      cx,
      cy,
      size - stroke,
      `fill="none" stroke="${design.foreground}" stroke-width="${round(stroke)}"`,
    ) +
    icon(design.foreground) +
    `</g>`
  );
}

/** El sello propio (imagen subida) centrado en (cx, cy), sin deformarlo. */
export function stampImageSvg(href: string, cx: number, cy: number, size: number): string {
  return (
    `<image href="${escapeAttr(href)}" x="${round(cx - size / 2)}" y="${round(cy - size / 2)}" ` +
    `width="${round(size)}" height="${round(size)}" preserveAspectRatio="xMidYMid meet"/>`
  );
}

export interface StripInput {
  design: WalletDesign;
  points: number;
  pointsForReward: number;
  /**
   * Imagen del sello propio ya validada (data: URI en el servidor, la URL
   * pública en la vista previa). Sin ella, el sello usa `design.stampIcon`.
   */
  stampImageHref?: string | null;
}

/**
 * SVG de la franja de sellos, en puntos (viewBox 375×123) y con el tamaño en
 * píxeles para `scale` (1, 2 o 3). null si la tarjeta no lleva franja.
 * Sin texto: así el PNG del servidor no depende de las fuentes instaladas.
 */
export function buildStripSvg({ design, points, pointsForReward, stampImageHref }: StripInput, scale = 1): string | null {
  const layout = layoutStrip(design.cardType, points, pointsForReward, design.stampShape);
  if (layout.kind === 'none') return null;

  const { width: W, height: H } = STRIP_PT;
  // Banda un poco más oscura que el fondo del pass, en la dirección del degradado del builder.
  const from = mixHex(design.background, design.dark, 0.32);
  const to = mixHex(design.background, design.dark, 0.12);
  let body = '';

  if (layout.kind === 'stamps') {
    body = layout.slots.map((slot) => stampSvg(design, slot, stampImageHref)).join('');
  } else {
    const { bar, icon, ratio } = layout;
    const fillW = ratio > 0 ? Math.max(bar.height, bar.width * ratio) : 0;
    body =
      stampSvg(design, icon, stampImageHref) +
      `<rect x="${round(bar.x)}" y="${round(bar.y)}" width="${round(bar.width)}" height="${bar.height}" rx="${bar.height / 2}" fill="${design.foreground}" opacity="${FADED_OPACITY}"/>` +
      (fillW > 0
        ? `<rect x="${round(bar.x)}" y="${round(bar.y)}" width="${round(fillW)}" height="${bar.height}" rx="${bar.height / 2}" fill="${design.foreground}"/>`
        : '');
  }

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W * scale}" height="${H * scale}" viewBox="0 0 ${W} ${H}">` +
    `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">` +
    `<stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs>` +
    `<rect width="${W}" height="${H}" fill="url(#g)"/>` +
    body +
    `</svg>`
  );
}
