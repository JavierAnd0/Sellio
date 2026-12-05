import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import QRCode from 'qrcode';

import { PosterActionBar } from '@/components/cards/poster-action-bar';
import { buildCheckInUrl } from '@/lib/cards/public-url';
import { SELLIO_BRAND_TEXT, effectiveTier, showsSellioBrand } from '@sellio/domain';
import { walletColor } from '@sellio/wallet-render';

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

export default async function QRPosterPage({ params }: QRPosterPageProps) {
  const { id } = await params;

  const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!UUID_REGEX.test(id)) {
    notFound();
  }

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

  // Visitas para el premio, si la tarjeta lo define; si no, una frase sin número.
  const perVisit = card.pointsPerCheckin > 0 ? card.pointsPerCheckin : 1;
  const visits = card.pointsForReward > 0 ? Math.ceil(card.pointsForReward / perVisit) : 0;
  const rewardLead = visits > 1 ? `Cada visita suma. Con ${visits} visitas te llevas` : 'Cada visita suma para tu premio';
  const showOrgName = org.name.trim().toLowerCase() !== card.name.trim().toLowerCase();
  // "Hecho con Sellio" solo en el plan Gratis (sin prueba vigente), como en el Wallet.
  const showBrand = showsSellioBrand(effectiveTier({ plan: org.plan, trialEndsAt: org.trialEndsAt }));

  // Cards app URL for QR scan destination
  const checkInUrl = buildCheckInUrl(org.slug);

  // El mismo color que el pase de Wallet.
  const primaryColor = walletColor(card.design, org.primaryColor || '#E8341A');
  // "QR del póster" del builder: negro, color de la tarjeta, o color y logo al centro.
  const qrStyle = (card.design as Record<string, unknown> | null)?.qrStyle;
  const qrColored = qrStyle === 'colored' || qrStyle === 'logo';
  const qrWithLogo = qrStyle === 'logo';

  // Generate high quality QR code as a Data URL with matching brand color blocks
  let qrCodeDataUrl = '';
  try {
    qrCodeDataUrl = await QRCode.toDataURL(checkInUrl, {
      width: 600,
      margin: 1,
      // Corrección alta solo si el logo del centro tapa módulos; sin logo, módulos más grandes.
      errorCorrectionLevel: qrWithLogo ? 'H' : 'M',
      color: {
        // Con el color del comercio solo si se lee sobre blanco; si no, negro para que escanee.
        dark: qrColored ? qrDarkColor(primaryColor) : '#0A0A0A',
        light: '#FFFFFF',
      },
    });
  } catch (err) {
    console.error('Error generating QR code for poster:', err);
  }

  return (
    <div className="min-h-screen bg-[#F8F7F4] text-[#0A0A0A] font-sans antialiased pb-16 print:bg-white print:pb-0">
      
      {/* Action Bar (Hidden on print) */}
      <PosterActionBar cardId={id} qrCodeDataUrl={qrCodeDataUrl} orgSlug={org.slug} />

      {/* Poster Container */}
      <div className="max-w-xl mx-auto mt-6 px-4 print:mt-0 print:px-0">
        
        {/* Póster imprimible: se lee de pie, a un metro, en papel. */}
        <div
          className="relative flex aspect-[1/1.414] w-full flex-col overflow-hidden rounded-[28px] bg-white shadow-[0_24px_70px_rgba(0,0,0,0.07)] print:rounded-none print:shadow-none"
        >
          {/* Cabecera con el color del comercio */}
          <header className="px-8 pb-8 pt-10 text-center text-white" style={{ backgroundColor: primaryColor }}>
            {org.logoUrl && (
              <img src={org.logoUrl} alt="" className="mx-auto mb-4 h-14 w-14 rounded-2xl object-cover ring-2 ring-white/70" />
            )}
            <h1 className="mx-auto max-w-md break-words font-display text-4xl font-extrabold leading-[1.05] tracking-tight sm:text-5xl">
              {card.name}
            </h1>
            {showOrgName && <p className="mt-2 text-lg font-medium text-white/85">{org.name}</p>}
          </header>

          <div className="flex flex-1 flex-col items-center px-8 pb-6 pt-7 text-center">
            {/* Lo que gana el cliente: la razón para escanear */}
            <p className="text-base font-medium text-gray-600">{rewardLead}</p>
            <p className="mt-1 max-w-sm break-words font-display text-2xl font-extrabold leading-tight text-gray-950 sm:text-3xl">
              {card.rewardDescription}
            </p>

            <div className="relative my-auto flex items-center justify-center py-5">
              {qrCodeDataUrl ? (
                <img
                  src={qrCodeDataUrl}
                  alt={`Código QR para registrarte en ${org.name}`}
                  className="h-56 w-56 object-contain sm:h-64 sm:w-64"
                />
              ) : (
                <div role="alert" className="flex h-56 w-56 items-center justify-center rounded-2xl bg-gray-50 p-6 text-center text-sm font-semibold text-gray-700 sm:h-64 sm:w-64 print:hidden">
                  No pudimos generar el QR. Recarga la página antes de imprimir.
                </div>
              )}

              {/* Centro del QR: la marca del comercio (logo o inicial), no la de Sellio. */}
              {qrCodeDataUrl && qrWithLogo && (
                <div className="absolute flex h-11 w-11 items-center justify-center overflow-hidden rounded-xl border-2 border-white bg-white p-0.5">
                  {org.logoUrl ? (
                    <img src={org.logoUrl} alt="" className="h-full w-full rounded-lg object-cover" />
                  ) : (
                    <div
                      className="flex h-full w-full items-center justify-center rounded-lg font-display text-[13px] font-black text-white"
                      style={{ backgroundColor: qrDarkColor(primaryColor) }}
                    >
                      {org.name.trim().slice(0, 1).toUpperCase()}
                    </div>
                  )}
                </div>
              )}
            </div>

            <p className="text-xl font-bold text-gray-950">Escanéalo con la cámara de tu celular</p>
            <p className="mt-1.5 max-w-xs text-[15px] leading-snug text-gray-600">
              Te registras una vez con tu nombre y celular, y la tarjeta queda en tu Wallet.
            </p>

            {showBrand && <p className="mt-5 text-xs text-gray-400">{SELLIO_BRAND_TEXT} · sellio.co</p>}
          </div>
        </div>

      </div>

      {/* Global CSS overrides for page prints */}
      <style dangerouslySetInnerHTML={{ __html: `
        @media print {
          body {
            background-color: white !important;
            color: black !important;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          .no-print {
            display: none !important;
          }
          /* Hide default headers/footers in browsers */
          @page {
            margin: 0;
            size: auto;
          }
          /* Ensure content layout covers full A4/A5 space */
          .print\\:shadow-none {
            box-shadow: none !important;
          }
          .print\\:border-none {
            border: none !important;
          }
          .print\\:mt-0 {
            margin-top: 0 !important;
          }
          .print\\:px-0 {
            padding-left: 0 !important;
            padding-right: 0 !important;
          }
          .print\\:bg-white {
            background-color: white !important;
          }
        }
      `}} />
    </div>
  );
}

/** Contraste con el blanco (WCAG). Los lectores de QR fallan con módulos claros. */
function qrDarkColor(hex: string): string {
  const m = /^#?([0-9a-f]{6})/i.exec(hex);
  if (!m) return '#0A0A0A';
  const n = parseInt(m[1]!, 16);
  const lin = (c: number) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  const L = 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
  const contrast = 1.05 / (L + 0.05);
  // 4:1 con el blanco: el coral (4,2:1) pasa; amarillos, mostazas y verdes claros van a negro.
  return contrast >= 4 ? `#${m[1]}` : '#0A0A0A';
}
