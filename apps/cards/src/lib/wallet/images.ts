import sharp from 'sharp';

import { buildStripSvg, type WalletDesign } from '@sellio/wallet-render';

import { fetchLogo, renderLogoImages, type FetchLogoOptions } from './logo';
import { SELLIO_ICON_PNG_BASE64 } from './sellio-icon';

/**
 * Imágenes del .pkpass: icon (siempre; Wallet lo exige y lo usa en las
 * notificaciones), logo (si el comercio tiene uno válido) y strip (franja de
 * sellos, regenerada en cada descarga para reflejar el conteo actual).
 */

const SCALES = [
  ['', 1],
  ['@2x', 2],
  ['@3x', 3],
] as const;

/** PNG de la franja, por escala. null si la tarjeta no lleva franja (puntos). */
export async function renderStripPngs(input: {
  design: WalletDesign;
  points: number;
  pointsForReward: number;
}): Promise<Record<string, Buffer> | null> {
  const key = JSON.stringify([input.design, input.points, input.pointsForReward]);
  const hit = stripCache.get(key);
  if (hit) return hit;

  const out: Record<string, Buffer> = {};
  for (const [suffix, scale] of SCALES) {
    const svg = buildStripSvg(input, scale);
    if (!svg) return null;
    out[`strip${suffix}.png`] = await sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toBuffer();
  }
  remember(stripCache, key, out, 200);
  return out;
}

export function sellioIcon(): Record<string, Buffer> {
  return Object.fromEntries(
    Object.entries(SELLIO_ICON_PNG_BASE64).map(([name, b64]) => [name, Buffer.from(b64, 'base64')]),
  );
}

export interface PassImagesInput {
  design: WalletDesign;
  points: number;
  pointsForReward: number;
  logoUrl: string | null;
}

export interface PassImages {
  files: Record<string, Buffer>;
  hasLogo: boolean;
}

export async function buildPassImages(input: PassImagesInput, logoOpts: FetchLogoOptions = {}): Promise<PassImages> {
  const [logo, strip] = await Promise.all([loadLogo(input.logoUrl, logoOpts), renderStripPngs(input)]);
  const files: Record<string, Buffer> = {
    ...(logo?.icon ?? sellioIcon()),
    ...(logo?.logo ?? {}),
    ...(strip ?? {}),
  };
  return { files, hasLogo: !!logo };
}

// ─── Cachés en memoria (por instancia; baratas y opcionales) ─────────────────

const stripCache = new Map<string, Record<string, Buffer>>();
const logoCache = new Map<string, { at: number; images: Awaited<ReturnType<typeof renderLogoImages>> }>();
const LOGO_TTL_MS = 10 * 60 * 1000;
/** Un logo que falló se reintenta antes. */
const LOGO_FAIL_TTL_MS = 60 * 1000;

function remember<V>(map: Map<string, V>, key: string, value: V, max: number) {
  if (map.size >= max) map.delete(map.keys().next().value as string);
  map.set(key, value);
}

async function loadLogo(url: string | null, opts: FetchLogoOptions) {
  if (!url) return null;
  const cached = logoCache.get(url);
  if (cached && Date.now() - cached.at < (cached.images ? LOGO_TTL_MS : LOGO_FAIL_TTL_MS)) return cached.images;
  const raw = await fetchLogo(url, opts);
  const images = raw ? await renderLogoImages(raw) : null;
  remember(logoCache, url, { at: Date.now(), images }, 100);
  return images;
}

/** Solo para tests. */
export function clearPassImageCaches() {
  stripCache.clear();
  logoCache.clear();
}
