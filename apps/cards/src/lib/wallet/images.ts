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
export async function renderStripPngs(
  input: {
    design: WalletDesign;
    points: number;
    pointsForReward: number;
  },
  logoOpts: FetchLogoOptions = {},
): Promise<Record<string, Buffer> | null> {
  const key = JSON.stringify([input.design, input.points, input.pointsForReward]);
  const hit = stripCache.get(key);
  if (hit) return hit;

  // Sello propio (Elite): con las mismas reglas que el logo (Storage del proyecto, raster, tope de tamaño).
  const stampImageHref = await loadStampImage(input.design.stampImageUrl ?? null, logoOpts);
  const out: Record<string, Buffer> = {};
  for (const [suffix, scale] of SCALES) {
    const svg = buildStripSvg({ ...input, stampImageHref }, scale);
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
  const [logo, strip] = await Promise.all([loadLogo(input.logoUrl, logoOpts), renderStripPngs(input, logoOpts)]);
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

const stampImageCache = new Map<string, { at: number; href: string | null }>();

/** El sello subido como PNG cuadrado de 96 px en data: URI (lo dibuja la franja), o null. */
async function loadStampImage(url: string | null, opts: FetchLogoOptions): Promise<string | null> {
  if (!url) return null;
  const cached = stampImageCache.get(url);
  if (cached && Date.now() - cached.at < (cached.href ? LOGO_TTL_MS : LOGO_FAIL_TTL_MS)) return cached.href;
  const raw = await fetchLogo(url, opts);
  let href: string | null = null;
  if (raw) {
    try {
      const png = await sharp(raw, { limitInputPixels: 16_000_000 })
        .resize(96, 96, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
        .png()
        .toBuffer();
      href = `data:image/png;base64,${png.toString('base64')}`;
    } catch {
      href = null;
    }
  }
  remember(stampImageCache, url, { at: Date.now(), href }, 100);
  return href;
}

/** Solo para tests. */
export function clearPassImageCaches() {
  stripCache.clear();
  logoCache.clear();
  stampImageCache.clear();
}
