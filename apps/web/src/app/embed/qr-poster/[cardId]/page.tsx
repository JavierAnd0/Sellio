import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { forbidden, notFound, unauthorized } from 'next/navigation';

import { QrPoster, loadQrPosterData } from '@/components/cards/qr-poster';
import { authorizePosterEmbed } from '@/lib/cards/qr-poster-embed';

export const metadata: Metadata = {
  title: 'Póster QR',
  robots: { index: false, follow: false },
};

// Depende del token de cada pedido: nunca se cachea.
export const dynamic = 'force-dynamic';

interface QrPosterEmbedProps {
  params: Promise<{ cardId: string }>;
}

/**
 * El mismo póster del panel, para la app: la carga un WKWebView con
 * `Authorization: Bearer <token de Supabase>` solo en el pedido del documento.
 * Sin barra de acciones: imprimir y compartir el PDF los hace la app.
 */
export default async function QrPosterEmbedPage({ params }: QrPosterEmbedProps) {
  const { cardId } = await params;
  const access = await authorizePosterEmbed((await headers()).get('authorization'), cardId);
  if (!access.ok) {
    if (access.status === 401) unauthorized();
    if (access.status === 403) forbidden();
    notFound();
  }

  const data = await loadQrPosterData(access.card, access.org);
  return (
    <div className="min-h-screen bg-[#F8F7F4] pb-6 font-sans text-[#0A0A0A] antialiased print:bg-white print:pb-0">
      <QrPoster {...data} />
    </div>
  );
}
