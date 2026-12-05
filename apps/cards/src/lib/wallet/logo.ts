import sharp from 'sharp';

import { LOGO_BOX_PT, isAllowedLogoUrl } from '@sellio/wallet-render';

export { LOGO_BOX_PT, isAllowedLogoUrl };

/**
 * Logo del comercio para el pase. Solo se descarga de Supabase Storage del
 * proyecto (nada de hosts arbitrarios: SSRF), con timeout, tope de tamaño y
 * sin seguir redirecciones. Cualquier fallo devuelve null y el pase sale solo
 * con logoText.
 */

export const LOGO_TIMEOUT_MS = 3000;
export const LOGO_MAX_BYTES = 2 * 1024 * 1024;
/** Un logo nunca necesita más: limita la memoria de la decodificación (bombas de descompresión). */
export const LOGO_MAX_PIXELS = 16_000_000;
/** Solo formatos raster: nada de SVG (librsvg parsearía XML arbitrario en el servidor). */
const RASTER_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
const RASTER_FORMATS = ['png', 'jpeg', 'webp', 'gif'];
/** Lado de icon.png en puntos. */
export const ICON_PT = 29;

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

async function readCapped(res: Response, maxBytes: number): Promise<Buffer | null> {
  const declared = Number(res.headers.get('content-length') ?? '0');
  if (declared > maxBytes) return null;
  if (!res.body) return null;
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}

export interface FetchLogoOptions {
  supabaseUrl?: string;
  fetchImpl?: FetchLike;
  timeoutMs?: number;
  maxBytes?: number;
}

/** Bytes crudos del logo, o null si no se permite o falla. */
export async function fetchLogo(url: string | null | undefined, opts: FetchLogoOptions = {}): Promise<Buffer | null> {
  const supabaseUrl = opts.supabaseUrl ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!isAllowedLogoUrl(url, supabaseUrl)) return null;
  const doFetch = opts.fetchImpl ?? fetch;
  try {
    const res = await doFetch(url!, {
      redirect: 'error',
      signal: AbortSignal.timeout(opts.timeoutMs ?? LOGO_TIMEOUT_MS),
      headers: { accept: RASTER_TYPES.join(',') },
    });
    if (!res.ok) return null;
    const type = (res.headers.get('content-type') ?? '').split(';')[0]!.trim().toLowerCase();
    if (!RASTER_TYPES.includes(type)) return null;
    return await readCapped(res, opts.maxBytes ?? LOGO_MAX_BYTES);
  } catch {
    return null;
  }
}

export interface LogoImages {
  /** logo.png, logo@2x.png, logo@3x.png */
  logo: Record<string, Buffer>;
  /** icon.png… solo si el logo es casi cuadrado (en la notificación se ve a 29 pt). */
  icon: Record<string, Buffer> | null;
}

const SCALES = [
  ['', 1],
  ['@2x', 2],
  ['@3x', 3],
] as const;

/**
 * Convierte el logo a PNG dentro de la caja de Apple, sin deformarlo. null si
 * no es una imagen raster válida. Se decodifica el original una sola vez (a la
 * caja @3x) y los demás tamaños salen de esa copia pequeña.
 */
export async function renderLogoImages(input: Buffer): Promise<LogoImages | null> {
  try {
    const meta = await sharp(input, { limitInputPixels: LOGO_MAX_PIXELS }).metadata();
    if (!meta.width || !meta.height || !RASTER_FORMATS.includes(meta.format ?? '')) return null;

    const base = await sharp(input, { limitInputPixels: LOGO_MAX_PIXELS })
      .resize(LOGO_BOX_PT.width * 3, LOGO_BOX_PT.height * 3, { fit: 'inside' })
      .png()
      .toBuffer();

    const logo: Record<string, Buffer> = {};
    for (const [suffix, scale] of SCALES) {
      logo[`logo${suffix}.png`] =
        scale === 3
          ? base
          : await sharp(base)
              .resize(LOGO_BOX_PT.width * scale, LOGO_BOX_PT.height * scale, { fit: 'inside' })
              .png()
              .toBuffer();
    }

    const aspect = meta.width / meta.height;
    let icon: Record<string, Buffer> | null = null;
    if (aspect >= 0.8 && aspect <= 1.25) {
      icon = {};
      for (const [suffix, scale] of SCALES) {
        const side = ICON_PT * scale;
        icon[`icon${suffix}.png`] = await sharp(base)
          .resize(side, side, { fit: 'contain', background: { r: 255, g: 255, b: 255, alpha: 0 } })
          .png()
          .toBuffer();
      }
    }
    return { logo, icon };
  } catch {
    return null;
  }
}
