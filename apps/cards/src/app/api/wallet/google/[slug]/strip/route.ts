import { loadPassData, passDesign } from '@/lib/apple-pass';
import { renderStripPngs } from '@/lib/wallet/images';

/**
 * Franja de sellos del pase de Google Wallet (heroImage). Google la descarga
 * por URL; el conteo sale de la base, no de la URL (`?v=` solo evita la caché
 * de Google cuando cambia). Es pública como la tarjeta: el slug ya lo es.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const data = await loadPassData(slug);
  if (!data) return new Response('Not found', { status: 404 });

  const pngs = await renderStripPngs({
    design: passDesign(data),
    points: data.points,
    pointsForReward: data.pointsForReward ?? 1,
  });
  const png = pngs?.['strip@3x.png'];
  if (!png) return new Response('Not found', { status: 404 });

  return new Response(new Uint8Array(png), {
    headers: {
      'Content-Type': 'image/png',
      'Cache-Control': 'public, max-age=300, s-maxage=300',
    },
  });
}
