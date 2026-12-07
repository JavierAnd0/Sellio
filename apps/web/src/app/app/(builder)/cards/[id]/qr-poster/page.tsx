import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';

import { PosterActionBar } from '@/components/cards/poster-action-bar';
import { QrPoster, loadQrPosterData } from '@/components/cards/qr-poster';

import { createClient } from '@sellio/db/server';
import {
  SupabaseCardRepository,
  SupabaseOrganizationRepository,
} from '@sellio/db/repositories';

interface QRPosterPageProps {
  params: Promise<{ id: string }>;
}

export const metadata: Metadata = {
  title: 'Póster QR',
  description: 'Imprime el póster QR para que tus clientes se registren y sumen visitas.',
};

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function QRPosterPage({ params }: QRPosterPageProps) {
  const { id } = await params;
  if (!UUID_REGEX.test(id)) notFound();

  const db = await createClient();
  const {
    data: { user },
  } = await db.auth.getUser();

  if (!user) redirect('/login');

  const [org, card] = await Promise.all([
    new SupabaseOrganizationRepository().findManagedBy(user.id),
    new SupabaseCardRepository().findById(id),
  ]);

  if (!org) redirect('/app/dashboard');
  if (!card || card.orgId !== org.id) notFound();

  const data = await loadQrPosterData(card, org);

  return (
    <div className="min-h-screen bg-[#F8F7F4] text-[#0A0A0A] font-sans antialiased pb-16 print:bg-white print:pb-0">
      {/* Action Bar (Hidden on print) */}
      <PosterActionBar cardId={id} qrCodeDataUrl={data.qrCodeDataUrl} orgSlug={org.slug} />

      <p className="no-print mx-auto mt-6 max-w-[30rem] px-4 text-pretty text-center text-sm leading-snug text-gray-600">
        Imprímelo en hoja <strong className="text-gray-900">A4</strong> (también sirve carta), a color. O muéstralo en una
        tablet o pantalla en el mostrador, con el brillo alto: se escanea igual.
      </p>

      <QrPoster {...data} />
    </div>
  );
}
