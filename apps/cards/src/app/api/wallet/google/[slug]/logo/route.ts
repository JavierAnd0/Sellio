import sharp from 'sharp';

import { loadPassData } from '@/lib/apple-pass';
import { fetchLogo, LOGO_MAX_PIXELS } from '@/lib/wallet/logo';

/** Lado del logo para Google Wallet (lo muestra en un círculo; pide ≥ 660 px). */
const SIDE = 660;

/**
 * Logo del comercio para el pase de Google Wallet, como PNG cuadrado. Se
 * descarga con las mismas defensas que el de Apple (solo Storage del
 * proyecto, timeout, tope de tamaño, solo raster).
 */
export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const data = await loadPassData(slug);
  const raw = data ? await fetchLogo(data.logoUrl) : null;
  if (!raw) return new Response('Not found', { status: 404 });

  try {
    const png = await sharp(raw, { limitInputPixels: LOGO_MAX_PIXELS })
      .resize(SIDE, SIDE, { fit: 'contain', background: { r: 255, g: 255, b: 255, alpha: 1 } })
      .flatten({ background: '#FFFFFF' })
      .png()
      .toBuffer();
    return new Response(new Uint8Array(png), {
      headers: { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=3600, s-maxage=3600' },
    });
  } catch {
    return new Response('Not found', { status: 404 });
  }
}
