import { STAMP_ICON_NODES } from './stamp-icons';

/**
 * Lo que Apple Wallet puede mostrar de un diseño del builder: tipo de tarjeta,
 * ícono y forma del sello, y los colores. Las plantillas web (Classic, Bold…)
 * no llegan a Wallet: el storeCard de Apple tiene un layout fijo.
 */

export type WalletCardType = 'stamps' | 'points';
export type WalletStampShape = 'square' | 'circle' | 'pill' | 'diamond' | 'hexagon';

export interface WalletDesign {
  cardType: WalletCardType;
  /** Id del ícono del builder ya resuelto a uno con trazo SVG (nunca 'custom'). */
  stampIcon: string;
  stampShape: WalletStampShape;
  /** Sellos como estrellas rellenas (pointsStyle 'stars' del builder). */
  filledIcon: boolean;
  /** Color de fondo del pass (= color primario de la tarjeta), #RRGGBB. */
  background: string;
  /** Texto e íconos sobre el fondo, #RRGGBB (blanco o casi negro, el de más contraste). */
  foreground: string;
  /** Etiquetas de los campos: el foreground al 75 % sobre el fondo, #RRGGBB opaco. */
  label: string;
  /** Tono oscuro de la paleta, para el degradado de la franja de sellos. */
  dark: string;
  /**
   * Sello propio (Elite): URL de la imagen subida, si el diseño usa 'custom'.
   * Quien la descarga la valida con `isAllowedLogoUrl` (mismo Storage que el
   * logo); si no se puede usar, el sello cae a `stampIcon`.
   */
  stampImageUrl?: string | null;
}

/**
 * Primario y tono oscuro de cada paleta del builder (BASE_PALETTES en
 * apps/web/src/components/cards/builder-catalog.ts; un test de la web
 * comprueba que coincidan). 'coral' usa el color del comercio.
 */
export const WALLET_PALETTES: Record<string, { primary: string; dark: string }> = {
  coral: { primary: '#E8341A', dark: '#0E0604' },
  indigo: { primary: '#5B3FE8', dark: '#060412' },
  emerald: { primary: '#1A8C5B', dark: '#020C06' },
  amber: { primary: '#C17D3C', dark: '#080602' },
  violet: { primary: '#9B3FE8', dark: '#060310' },
  teal: { primary: '#00A8A0', dark: '#020C0C' },
};

const SHAPES: WalletStampShape[] = ['square', 'circle', 'pill', 'diamond', 'hexagon'];
const DEFAULT_STAMP_ICON = 'check';

export function normalizeHex(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  let h = value.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(h))
    h = h
      .split('')
      .map((c) => c + c)
      .join('');
  if (!/^[0-9a-fA-F]{6}$/.test(h)) return null;
  return `#${h.toUpperCase()}`;
}

function channels(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function hexToRgbString(hex: string): string {
  const [r, g, b] = channels(normalizeHex(hex) ?? '#000000');
  return `rgb(${r}, ${g}, ${b})`;
}

export function hexToRgba(hex: string, alpha: number): string {
  const [r, g, b] = channels(normalizeHex(hex) ?? '#000000');
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/** Mezcla `a` con `b` en proporción `t` (0 = a, 1 = b). */
export function mixHex(a: string, b: string, t: number): string {
  const ca = channels(a);
  const cb = channels(b);
  const out = ca.map((v, i) => Math.round(v + (cb[i]! - v) * t));
  return `#${out
    .map((v) => v.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase()}`;
}

function luminance(hex: string): number {
  const [r, g, b] = channels(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

const WHITE = '#FFFFFF';
const INK = '#111111';

/**
 * Blanco, como en las tarjetas del builder, mientras se lea (contraste ≥ 3:1,
 * el mínimo AA para texto grande); en fondos muy claros, texto casi negro.
 */
export function foregroundFor(background: string): string {
  if (contrastRatio(background, WHITE) >= 3) return WHITE;
  return contrastRatio(background, INK) > contrastRatio(background, WHITE) ? INK : WHITE;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Mismo orden que resolveCardDesign del builder: degradado personalizado,
 * primario personalizado, paleta ('coral' = color del comercio).
 */
export function resolveWalletDesign(
  design: Record<string, unknown> | null | undefined,
  merchantPrimary: string,
): WalletDesign {
  const d = design ?? {};
  const fallback = normalizeHex(d.primaryColor) ?? normalizeHex(merchantPrimary) ?? WALLET_PALETTES.coral!.primary;

  const gradient = isRecord(d.customGradient) ? d.customGradient : null;
  const gradientPrimary = gradient ? normalizeHex(gradient.primary) : null;
  const customPrimary = normalizeHex(d.customPrimary);
  const paletteId = typeof d.palette === 'string' ? d.palette : 'coral';
  const palette = WALLET_PALETTES[paletteId] ?? WALLET_PALETTES.coral!;

  let background: string;
  let dark: string;
  if (gradientPrimary) {
    background = gradientPrimary;
    dark = normalizeHex(d.customGradDark) ?? '#080808';
  } else if (customPrimary) {
    background = customPrimary;
    dark = '#0E0604';
  } else if (paletteId === 'coral' || !WALLET_PALETTES[paletteId]) {
    background = fallback;
    dark = WALLET_PALETTES.coral!.dark;
  } else {
    background = palette.primary;
    dark = palette.dark;
  }

  const foreground = foregroundFor(background);
  const cardType: WalletCardType = d.cardType === 'points' ? 'points' : 'stamps';
  const shape = SHAPES.includes(d.stampShape as WalletStampShape) ? (d.stampShape as WalletStampShape) : 'square';
  const stars = d.pointsStyle === 'stars';

  return {
    cardType,
    stampIcon: stars ? 'star' : resolveStampIcon(d.stampIcon),
    stampShape: shape,
    filledIcon: stars,
    background,
    foreground,
    // Apple solo acepta rgb() en pass.json (rgba invalida el pase): la
    // transparencia se mezcla con el fondo.
    label: mixHex(foreground, background, 0.25),
    dark,
    stampImageUrl: !stars ? customStampUrl(d) : null,
  };
}

/** URL http(s) del sello propio, si el diseño lo usa (las data: URL viejas de la web no van al pase). */
function customStampUrl(d: Record<string, unknown>): string | null {
  if (d.stampIcon !== 'custom' || typeof d.customStampUrl !== 'string') return null;
  return /^https?:\/\//i.test(d.customStampUrl) ? d.customStampUrl : null;
}

/** Extras del diseño que van al pase: número de miembro y distintivo. */
export interface WalletExtras {
  showMemberNumber: boolean;
  /** Texto del distintivo, o null si está apagado o vacío. */
  badge: string | null;
}

export function walletExtras(design: unknown): WalletExtras {
  const d = isRecord(design) ? design : {};
  const text = typeof d.badgeText === 'string' ? d.badgeText.trim().slice(0, 24) : '';
  return {
    showMemberNumber: d.showMemberNum === true,
    badge: d.showBadge === true && text ? text : null,
  };
}

/**
 * Color de la tarjeta tal como sale en Wallet. La tarjeta web, el check-in y el
 * póster usan este mismo, para que el cliente vea un solo color.
 */
export function walletColor(design: unknown, merchantPrimary: string): string {
  return resolveWalletDesign(isRecord(design) ? design : null, merchantPrimary).background;
}

/** Íconos con trazo conocido; 'custom' (imagen subida) y desconocidos caen al check. */
export function resolveStampIcon(id: unknown, known: (id: string) => boolean = hasStampIcon): string {
  return typeof id === 'string' && id !== 'custom' && known(id) ? id : DEFAULT_STAMP_ICON;
}

export function hasStampIcon(id: string): boolean {
  return Object.prototype.hasOwnProperty.call(STAMP_ICON_NODES, id);
}

/** Nombre que va en logoText: el del diseño si el comercio lo cambió; si no, el de la organización. */
export function walletBusinessName(design: Record<string, unknown> | null | undefined, orgName: string | null): string {
  const fromDesign = typeof design?.businessName === 'string' ? design.businessName.trim() : '';
  if (fromDesign && fromDesign !== 'Tu Negocio') return fromDesign;
  return orgName?.trim() || fromDesign || 'Sellio';
}
