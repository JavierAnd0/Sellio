import sharp from 'sharp';

/**
 * Logo del comercio para el pase. Solo se descarga de Supabase Storage del
 * proyecto (nada de hosts arbitrarios: SSRF), con timeout, tope de tamaño y
 * sin seguir redirecciones. Cualquier fallo devuelve null y el pase sale solo
 * con logoText.
 */

export const LOGO_TIMEOUT_MS = 3000;
export const LOGO_MAX_BYTES = 2 * 1024 * 1024;
/** Caja del logo en puntos (Apple: ~160×50 máx.). */
export const LOGO_BOX_PT = { width: 160, height: 50 } as const;
/** Lado de icon.png en puntos. */
export const ICON_PT = 29;

const STORAGE_PATHS = ['/storage/v1/object/public/', '/storage/v1/render/image/public/'];

/** La URL del logo es descargable solo si apunta al Storage público del proyecto. */
export function isAllowedLogoUrl(raw: string | null | undefined, supabaseUrl: string | undefined): boolean {
  if (!raw || !supabaseUrl) return false;
  let url: URL;
  let base: URL;
  try {
    url = new URL(raw);
    base = new URL(supabaseUrl);
  } catch {
    return false;
  }
  if (url.username || url.password) return false;
  if (url.protocol !== base.protocol || url.host !== base.host) return false;
  // Supabase local corre en http; en producción exigimos https.
  if (url.protocol !== 'https:' && !['127.0.0.1', 'localhost'].includes(url.hostname)) return false;
  return STORAGE_PATHS.some((p) => url.pathname.startsWith(p)) && !url.pathname.includes('..');
}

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
      headers: { accept: 'image/png,image/jpeg,image/webp,image/*;q=0.8' },
    });
    if (!res.ok) return null;
    const type = res.headers.get('content-type') ?? '';
    if (type && !type.startsWith('image/')) return null;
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

/** Convierte el logo a PNG dentro de la caja de Apple, sin deformarlo. null si no es una imagen válida. */
export async function renderLogoImages(input: Buffer): Promise<LogoImages | null> {
  try {
    // limitInputPixels: no decodificar imágenes gigantes (bombas de descompresión).
    const meta = await sharp(input, {
      limitInputPixels: 25_000_000,
    }).metadata();
    if (!meta.width || !meta.height) return null;
    const logo: Record<string, Buffer> = {};
    for (const [suffix, scale] of [
      ['', 1],
      ['@2x', 2],
      ['@3x', 3],
    ] as const) {
      logo[`logo${suffix}.png`] = await sharp(input, {
        limitInputPixels: 25_000_000,
      })
        .resize(LOGO_BOX_PT.width * scale, LOGO_BOX_PT.height * scale, {
          fit: 'inside',
          withoutEnlargement: false,
        })
        .png()
        .toBuffer();
    }
    const aspect = meta.width / meta.height;
    let icon: Record<string, Buffer> | null = null;
    if (aspect >= 0.8 && aspect <= 1.25) {
      icon = {};
      for (const [suffix, scale] of [
        ['', 1],
        ['@2x', 2],
        ['@3x', 3],
      ] as const) {
        const side = ICON_PT * scale;
        icon[`icon${suffix}.png`] = await sharp(input, {
          limitInputPixels: 25_000_000,
        })
          .resize(side, side, {
            fit: 'contain',
            background: { r: 255, g: 255, b: 255, alpha: 0 },
          })
          .png()
          .toBuffer();
      }
    }
    return { logo, icon };
  } catch {
    return null;
  }
}
