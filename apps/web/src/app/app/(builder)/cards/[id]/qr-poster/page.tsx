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

  // La meta en lo que el cliente junta: sellos en una tarjeta de sellos, visitas en una de puntos.
  const isStamps = (card.design as Record<string, unknown> | null)?.cardType !== 'points';
  const perVisit = card.pointsPerCheckin > 0 ? card.pointsPerCheckin : 1;
  const visits = card.pointsForReward > 0 ? Math.ceil(card.pointsForReward / perVisit) : 0;
  const rewardLead = isStamps
    ? card.pointsForReward > 1
      ? `Junta ${card.pointsForReward} sellos y te llevas`
      : 'Con tu primer sello te llevas'
    : visits > 1
      ? `Con ${visits} visitas te llevas`
      : 'En tu próxima visita te llevas';
  const showCardName = org.name.trim().toLowerCase() !== card.name.trim().toLowerCase();
  // "Hecho con Sellio" solo en el plan Gratis (sin prueba vigente), como en el Wallet.
  const showBrand = showsSellioBrand(effectiveTier({ plan: org.plan, trialEndsAt: org.trialEndsAt }));

  // Cards app URL for QR scan destination
  const checkInUrl = buildCheckInUrl(org.slug);

  // El mismo color que el pase de Wallet, de fondo de todo el póster.
  const primaryColor = walletColor(card.design, org.primaryColor || '#E8341A');
  // Texto blanco sobre colores oscuros; tinta sobre los claros (amarillo, menta…).
  const ink = readsOnWhite(primaryColor) ? '#FFFFFF' : '#0A0A0A';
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

      <p className="no-print mx-auto mt-6 max-w-[30rem] px-4 text-pretty text-center text-sm leading-snug text-gray-600">
        Imprímelo en hoja <strong className="text-gray-900">A4</strong> (también sirve carta), a color. O muéstralo en una
        tablet o pantalla en el mostrador, con el brillo alto: se escanea igual.
      </p>

      {/* La hoja: proporción A4, esquinas rectas como el papel. En pantalla completa ocupa el alto. */}
      <div
        id="qr-poster-screen"
        className="mx-auto mt-4 max-w-[30rem] px-4 print:mt-0 print:max-w-none print:px-0"
        style={{ backgroundColor: 'transparent', ['--poster-bg' as string]: primaryColor }}
      >
        <div
          className="poster-sheet flex aspect-[1/1.414] w-full flex-col px-[8%] pb-[6%] pt-[9%] shadow-[0_1px_2px_rgba(0,0,0,0.08),0_12px_40px_rgba(0,0,0,0.08)] print:shadow-none"
          style={{ backgroundColor: primaryColor, color: ink }}
        >
          <header className="flex items-center gap-3">
            {org.logoUrl && (
              <img src={org.logoUrl} alt="" className="h-12 w-12 shrink-0 rounded-xl bg-white object-cover" />
            )}
            <div className="min-w-0">
              <p className="line-clamp-2 break-words font-display text-[1.6rem] font-extrabold leading-[1.05]">
                {org.name}
              </p>
              {showCardName && <p className="mt-0.5 truncate text-sm font-medium opacity-80">{card.name}</p>}
            </div>
          </header>

          {/* El gancho: qué se gana. Letra de lectura, con tope de líneas para textos largos. */}
          <div className="mt-[7%]">
            <p className="text-base font-medium opacity-85">{rewardLead}</p>
            <p
              className={`mt-1 line-clamp-3 text-balance break-words font-bold leading-[1.1] ${
                card.rewardDescription.length > 32 ? 'text-[1.3rem]' : 'text-[1.75rem]'
              }`}
            >
              {card.rewardDescription}
            </p>
          </div>

          {/* El QR en blanco, tan grande como quepa: se escanea desde un metro. */}
          <div className="mt-[6%] flex min-h-0 flex-1 items-center justify-center">
            <div className="relative aspect-square h-full max-h-full max-w-[82%] rounded-[6%] bg-white p-[5%]">
              {qrCodeDataUrl ? (
                <img
                  src={qrCodeDataUrl}
                  alt={`Código QR para registrarte en ${org.name}`}
                  className="block h-full w-full"
                />
              ) : (
                <div role="alert" className="flex h-full w-full items-center justify-center p-6 text-center text-sm font-semibold text-gray-700 print:hidden">
                  No pudimos generar el QR. Recarga la página antes de imprimir.
                </div>
              )}

              {/* Centro del QR: la marca del comercio (logo o inicial), no la de Sellio. */}
              {qrCodeDataUrl && qrWithLogo && (
                <div className="absolute left-1/2 top-1/2 flex h-[17%] w-[17%] -translate-x-1/2 -translate-y-1/2 items-center justify-center overflow-hidden rounded-lg border-[3px] border-white bg-white">
                  {org.logoUrl ? (
                    <img src={org.logoUrl} alt="" className="h-full w-full rounded-md object-cover" />
                  ) : (
                    <div
                      className="flex h-full w-full items-center justify-center rounded-md font-display text-lg font-black text-white"
                      style={{ backgroundColor: qrDarkColor(primaryColor) }}
                    >
                      {org.name.trim().slice(0, 1).toUpperCase()}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="flex shrink-0 flex-col items-center">
            <p className="mt-[5%] text-center text-lg font-bold leading-snug">Escanéalo con la cámara del celular</p>
            <p className="mt-1 max-w-[19rem] text-center text-sm leading-snug opacity-85">
              Te registras una vez con tu nombre y celular, y la tarjeta queda en tu Wallet.
            </p>
            {showBrand && <p className="mt-3 text-[11px] opacity-70">{SELLIO_BRAND_TEXT} · sellio.co</p>}
          </div>
        </div>
      </div>

      {/* Pantalla completa: el póster centrado y del alto de la pantalla, con su color alrededor. */}
      <style dangerouslySetInnerHTML={{ __html: `
        #qr-poster-screen:fullscreen {
          display: flex;
          align-items: center;
          justify-content: center;
          max-width: none;
          padding: 0;
          margin: 0;
          background-color: var(--poster-bg) !important;
        }
        #qr-poster-screen:fullscreen .poster-sheet {
          height: 100vh;
          width: auto;
          box-shadow: none;
        }
      `}} />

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
            size: A4;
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

function contrastWithWhite(hex: string): number | null {
  const m = /^#?([0-9a-f]{6})/i.exec(hex);
  if (!m) return null;
  const n = parseInt(m[1]!, 16);
  const lin = (c: number) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  const L = 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
  return 1.05 / (L + 0.05);
}

/** Si el texto blanco se lee sobre este color (3:1, texto grande y en negrita). */
function readsOnWhite(hex: string): boolean {
  return (contrastWithWhite(hex) ?? 21) >= 3;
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
