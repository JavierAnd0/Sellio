import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import QRCode from 'qrcode';

import { PosterActionBar } from '@/components/cards/poster-action-bar';

import { createClient } from '@sellio/db/server';
import {
  SupabaseCardRepository,
  SupabaseOrganizationRepository,
} from '@sellio/db/repositories';

interface QRPosterPageProps {
  params: Promise<{ id: string }>;
}

export const metadata: Metadata = {
  title: 'Flyer QR de Tarjeta · Sellio',
  description: 'Imprime el póster QR para que tus clientes se registren y acumulen puntos.',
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

  // Cards app URL for QR scan destination
  const cardsBaseUrl = process.env.NEXT_PUBLIC_CARDS_URL || 'http://localhost:3001';
  const checkInUrl = `${cardsBaseUrl}/check-in/${org.slug}`;

  // Get primary color
  const cardDesign = (card.design ?? {}) as Record<string, unknown>;
  const primaryColor = String(cardDesign.primaryColor || org.primaryColor || '#E8341A');

  // Generate high quality QR code as a Data URL with matching brand color blocks
  let qrCodeDataUrl = '';
  try {
    qrCodeDataUrl = await QRCode.toDataURL(checkInUrl, {
      width: 600,
      margin: 1,
      // Corrección alta: el logo del centro tapa módulos y el QR debe seguir leyéndose.
      errorCorrectionLevel: 'H',
      color: {
        // Con el color del comercio solo si se lee sobre blanco; si no, negro para que escanee.
        dark: qrDarkColor(primaryColor),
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
        
        {/* Printable Poster */}
        <div 
          className="bg-white border border-gray-100 rounded-[32px] overflow-hidden shadow-[0_24px_70px_rgba(0,0,0,0.07)] print:shadow-none print:border-none flex flex-col items-center relative aspect-[1/1.414] w-full"
          style={{ borderColor: `${primaryColor}15` }}
        >
          {/* Top Colored Header Block */}
          <div 
            className="w-full pt-12 pb-14 px-8 flex flex-col items-center justify-center relative overflow-hidden"
            style={{ 
              background: `linear-gradient(135deg, ${primaryColor}F0, ${primaryColor})`,
            }}
          >
            <span className="text-[9px] font-black uppercase tracking-[0.25em] text-white bg-white/15 border border-white/10 px-3.5 py-1 rounded-full backdrop-blur-md mb-3 shadow-inner">
              Programa de Lealtad
            </span>
            <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-white leading-tight max-w-md drop-shadow-sm">
              {card.name}
            </h1>
            <p className="text-[10px] font-black tracking-[0.2em] text-white/70 uppercase mt-2">
              {org.name}
            </p>
          </div>

          {/* Floating Logo Badge */}
          <div className="relative -mt-8 z-10">
            {org.logoUrl ? (
              <img 
                src={org.logoUrl} 
                alt={org.name} 
                className="w-16 h-16 rounded-2xl object-cover border-4 border-white shadow-[0_8px_24px_rgba(0,0,0,0.12)]"
              />
            ) : (
              <div 
                className="w-16 h-16 rounded-2xl border-4 border-white flex items-center justify-center font-display font-black text-xl text-white shadow-[0_8px_24px_rgba(0,0,0,0.12)]"
                style={{ backgroundColor: primaryColor }}
              >
                {org.name.slice(0, 1).toUpperCase()}
              </div>
            )}
          </div>

          {/* Body Content Block */}
          <div className="flex-1 w-full flex flex-col items-center px-10 py-6 justify-between">
            
            {/* QR Code Container */}
            <div className="flex flex-col items-center my-auto">
              <div 
                className="relative p-5 rounded-[36px] bg-white border flex items-center justify-center"
                style={{ borderColor: `${primaryColor}20` }}
              >
                {qrCodeDataUrl ? (
                  <img 
                    src={qrCodeDataUrl} 
                    alt="Código QR de Check-in" 
                    className="w-52 h-52 sm:w-60 sm:h-60 object-contain rounded-2xl"
                  />
                ) : (
                  <div role="alert" className="w-52 h-52 sm:w-60 sm:h-60 rounded-2xl bg-gray-50 flex items-center justify-center p-6 text-center text-sm font-semibold text-gray-700 print:hidden">
                    No pudimos generar el QR. Recarga la página antes de imprimir.
                  </div>
                )}

                {/* Centro del QR: la marca del comercio (logo o inicial), no la de Sellio. */}
                {qrCodeDataUrl && (
                  <div className="absolute w-11 h-11 bg-white rounded-xl border-2 border-white shadow-md flex items-center justify-center p-0.5 overflow-hidden">
                    {org.logoUrl ? (
                      <img src={org.logoUrl} alt="" className="w-full h-full rounded-lg object-cover" />
                    ) : (
                      <div
                        className="w-full h-full rounded-lg flex items-center justify-center font-display font-black text-white text-[13px]"
                        style={{ backgroundColor: qrDarkColor(primaryColor) }}
                      >
                        {org.name.trim().slice(0, 1).toUpperCase()}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* La instrucción principal del póster: se lee de lejos y en papel. */}
              <p className="mt-6 text-center text-base font-bold text-gray-900">
                Escanea para acumular visitas
              </p>
            </div>

            {/* Instruction Columns */}
            <div className="w-full border-t border-gray-100 pt-6 grid grid-cols-3 gap-3">
              {/* Column 1 */}
              <div 
                className="flex flex-col items-center gap-2 p-3 rounded-2xl text-center"
                style={{ backgroundColor: `${primaryColor}06` }}
              >
                <div 
                  className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-black"
                  style={{ backgroundColor: `${primaryColor}15`, color: primaryColor }}
                >
                  1
                </div>
                <div>
                  <span className="text-xs font-bold text-gray-800 block">Escanea</span>
                  <span className="text-[9px] text-gray-400 font-medium block leading-tight mt-0.5">Apunta tu cámara al QR</span>
                </div>
              </div>
              
              {/* Column 2 */}
              <div 
                className="flex flex-col items-center gap-2 p-3 rounded-2xl text-center"
                style={{ backgroundColor: `${primaryColor}06` }}
              >
                <div 
                  className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-black"
                  style={{ backgroundColor: `${primaryColor}15`, color: primaryColor }}
                >
                  2
                </div>
                <div>
                  <span className="text-xs font-bold text-gray-800 block">Regístrate</span>
                  <span className="text-[9px] text-gray-400 font-medium block leading-tight mt-0.5">Completa tus datos</span>
                </div>
              </div>

              {/* Column 3 */}
              <div 
                className="flex flex-col items-center gap-2 p-3 rounded-2xl text-center"
                style={{ backgroundColor: `${primaryColor}06` }}
              >
                <div 
                  className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-black"
                  style={{ backgroundColor: `${primaryColor}15`, color: primaryColor }}
                >
                  3
                </div>
                <div>
                  <span className="text-xs font-bold text-gray-800 block">Gana</span>
                  <span className="text-[9px] text-gray-400 font-medium block leading-tight mt-0.5">{card.rewardDescription}</span>
                </div>
              </div>
            </div>

            {/* Watermark branded label */}
            <div className="mt-4 flex items-center gap-1.5 text-[8px] font-bold tracking-[0.25em] text-gray-300 uppercase">
              <span>Powered by</span>
              <span className="text-gray-400 font-black">Sellio.co</span>
            </div>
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
  // 3:1 deja pasar el coral (4,2:1) y tonos medios; amarillos y verdes claros van a negro.
  return contrast >= 3 ? `#${m[1]}` : '#0A0A0A';
}
