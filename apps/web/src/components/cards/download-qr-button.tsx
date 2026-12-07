'use client';

import { useState } from 'react';
import { Download } from 'lucide-react';
import QRCode from 'qrcode';

interface DownloadQrButtonProps {
  /** Link de check-in (`buildCheckInUrl`): el mismo QR del detalle de la tarjeta. */
  checkInUrl: string;
  orgSlug: string;
  className?: string;
}

/** Descarga el PNG del QR de check-in, igual que "Descargar QR" en el detalle de la tarjeta. */
export function DownloadQrButton({ checkInUrl, orgSlug, className }: DownloadQrButtonProps) {
  const [busy, setBusy] = useState(false);

  const download = async () => {
    setBusy(true);
    try {
      const url = await QRCode.toDataURL(checkInUrl, { width: 600, margin: 1, color: { dark: '#0A0A0A', light: '#FFFFFF' } });
      const link = document.createElement('a');
      link.href = url;
      link.download = `qr-${orgSlug}.png`;
      link.click();
    } catch (err) {
      console.error('Error generating QR code in card list:', err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <button type="button" onClick={download} disabled={busy} className={className}>
      <Download size={13} />
      <span>{busy ? 'Generando…' : 'Descargar QR'}</span>
    </button>
  );
}
