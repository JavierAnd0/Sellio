'use client';

import React, { useMemo } from 'react';
import QRCode from 'qrcode';

import {
  LOGO_BOX_PT,
  STRIP_PT,
  barcodeAltText,
  buildFrontFields,
  buildStripSvg,
  isAllowedLogoUrl,
  resolveWalletDesign,
  walletBusinessName,
  walletExtras,
  type PassField,
} from '@sellio/wallet-render';

/**
 * "Así se ve en Wallet": el frente del storeCard de Apple con los mismos datos
 * que genera apps/cards para el .pkpass (colores, franja de sellos y campos
 * salen de @sellio/wallet-render, así la vista previa y el pase no se separan).
 * Medidas en puntos de iPhone, escaladas a `width`.
 */

export const SAMPLE_HOLDER = 'Ana García';
/** Número de miembro de ejemplo (el real sale de memberships.member_number). */
export const SAMPLE_MEMBER_NUMBER = 42;
const PASS_PT_WIDTH = 320;
const SF = "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Helvetica Neue', Helvetica, Arial, sans-serif";

/** Unos 3 de cada 10: suficiente para ver sellos ganados y pendientes. */
export function sampleProgress(pointsForReward: number): number {
  const total = Math.max(1, Math.floor(pointsForReward) || 1);
  return Math.min(total - 1, Math.max(1, Math.round(total * 0.3)));
}

export interface WalletPassPreviewProps {
  /** Diseño tal como lo guarda el builder (cards.design). */
  design: Record<string, unknown>;
  /** Color del comercio para la paleta 'coral'. */
  merchantPrimary: string;
  orgName?: string | null;
  logoUrl?: string | null;
  pointsForReward: number;
  rewardDescription: string;
  points?: number;
  customerName?: string;
  qrMessage?: string;
  width?: number;
}

function qrPath(message: string): { size: number; d: string } {
  const qr = QRCode.create(message, { errorCorrectionLevel: 'M' });
  const { size, data } = qr.modules;
  let d = '';
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) if (data[y * size + x]) d += `M${x} ${y}h1v1h-1z`;
  }
  return { size, d };
}

function Field({
  f,
  k,
  labelColor,
  color,
  big = false,
}: {
  f: PassField;
  k: number;
  labelColor: string;
  color: string;
  big?: boolean;
}) {
  const align = f.textAlignment === 'PKTextAlignmentRight' ? 'right' : 'left';
  return (
    <div style={{ minWidth: 0, flex: align === 'right' ? '0 1 auto' : '1 1 0', textAlign: align }}>
      <div
        style={{
          fontSize: 10 * k,
          fontWeight: 600,
          letterSpacing: 0.2 * k,
          color: labelColor,
          lineHeight: 1.25,
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
        }}
      >
        {f.label}
      </div>
      <div
        style={{
          fontSize: (big ? 34 : 16) * k,
          fontWeight: big ? 300 : 400,
          color,
          lineHeight: 1.2,
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
        }}
      >
        {f.value}
      </div>
    </div>
  );
}

export function WalletPassPreview({
  design,
  merchantPrimary,
  orgName = null,
  logoUrl = null,
  pointsForReward,
  rewardDescription,
  points,
  customerName = SAMPLE_HOLDER,
  qrMessage = 'https://cards.sellio.app/check-in/tu-negocio',
  width = PASS_PT_WIDTH,
}: WalletPassPreviewProps) {
  const k = width / PASS_PT_WIDTH;
  const wallet = useMemo(() => resolveWalletDesign(design, merchantPrimary), [design, merchantPrimary]);
  const total = Math.max(1, Math.floor(pointsForReward) || 1);
  const earned = points ?? sampleProgress(total);
  const extras = walletExtras(design);
  const fields = buildFrontFields({
    cardType: wallet.cardType,
    points: earned,
    pointsForReward: total,
    rewardDescription,
    customerName,
    memberNumber: extras.showMemberNumber ? SAMPLE_MEMBER_NUMBER : null,
    badge: extras.badge,
  });
  // El sello propio se ve solo si el pase lo llevaría (Storage del proyecto, como el logo).
  const stampImageHref = isAllowedLogoUrl(wallet.stampImageUrl, process.env.NEXT_PUBLIC_SUPABASE_URL) ? wallet.stampImageUrl : null;
  const stripSvg = buildStripSvg({ design: wallet, points: earned, pointsForReward: total, stampImageHref }, 2);
  const name = walletBusinessName(design, orgName);
  const qr = useMemo(() => qrPath(qrMessage), [qrMessage]);
  const { foreground: fg, label } = wallet;
  // Solo el logo que el pase de verdad puede descargar (Storage del proyecto).
  const logo = isAllowedLogoUrl(logoUrl, process.env.NEXT_PUBLIC_SUPABASE_URL) ? logoUrl : null;

  return (
    <div
      role="img"
      aria-label={`Pase de Apple Wallet de ${name}: ${fields.secondaryFields[0]?.label ?? ''} ${fields.secondaryFields[0]?.value ?? ''}`}
      style={{
        width,
        borderRadius: 12 * k,
        background: wallet.background,
        color: fg,
        fontFamily: SF,
        overflow: 'hidden',
        boxShadow: '0 1px 2px rgba(0,0,0,0.25), 0 12px 32px rgba(0,0,0,0.35)',
        WebkitFontSmoothing: 'antialiased',
        flexShrink: 0,
      }}
    >
      {/* Encabezado: logo + logoText a la izquierda, headerFields a la derecha */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8 * k,
          padding: `${10 * k}px ${12 * k}px`,
          minHeight: 50 * k,
          boxSizing: 'border-box',
        }}
      >
        {logo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={logo}
            alt=""
            style={{
              maxHeight: LOGO_BOX_PT.height * k,
              maxWidth: LOGO_BOX_PT.width * k,
              objectFit: 'contain',
              flexShrink: 0,
            }}
          />
        ) : null}
        <div
          style={{
            flex: 1,
            minWidth: 0,
            fontSize: 17 * k,
            fontWeight: 600,
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {name}
        </div>
        {fields.headerFields.map((f) => (
          <div key={f.key} style={{ textAlign: 'right', flexShrink: 0 }}>
            <div style={{ fontSize: 10 * k, fontWeight: 600, color: label, lineHeight: 1.25 }}>{f.label}</div>
            <div style={{ fontSize: 17 * k, lineHeight: 1.2 }}>{f.value}</div>
          </div>
        ))}
      </div>

      {/* Franja (sellos) o campo principal grande (puntos) */}
      {stripSvg ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={`data:image/svg+xml;utf8,${encodeURIComponent(stripSvg)}`}
          alt=""
          style={{ display: 'block', width: '100%', aspectRatio: `${STRIP_PT.width} / ${STRIP_PT.height}` }}
        />
      ) : (
        <div style={{ padding: `${6 * k}px ${12 * k}px ${10 * k}px` }}>
          {fields.primaryFields.map((f) => (
            <Field key={f.key} f={f} k={k} labelColor={label} color={fg} big />
          ))}
        </div>
      )}

      <div style={{ padding: `${12 * k}px ${12 * k}px 0`, display: 'flex', flexDirection: 'column', gap: 10 * k }}>
        <div style={{ display: 'flex', gap: 12 * k }}>
          {fields.secondaryFields.map((f) => (
            <Field key={f.key} f={f} k={k} labelColor={label} color={fg} />
          ))}
        </div>
        <div style={{ display: 'flex', gap: 12 * k }}>
          {fields.auxiliaryFields.map((f) => (
            <Field key={f.key} f={f} k={k} labelColor={label} color={fg} />
          ))}
        </div>
      </div>

      {/* Código QR en recuadro blanco, como lo pinta Wallet */}
      <div style={{ display: 'flex', justifyContent: 'center', padding: `${18 * k}px 0 ${16 * k}px` }}>
        <div
          style={{
            background: '#fff',
            borderRadius: 8 * k,
            padding: `${8 * k}px ${8 * k}px ${5 * k}px`,
            textAlign: 'center',
          }}
        >
          <svg
            width={112 * k}
            height={112 * k}
            viewBox={`-1 -1 ${qr.size + 2} ${qr.size + 2}`}
            shapeRendering="crispEdges"
            aria-hidden
          >
            <path d={qr.d} fill="#000" />
          </svg>
          <div style={{ fontSize: 9 * k, color: '#000', marginTop: 2 * k, fontFamily: SF }}>
            {barcodeAltText(wallet.cardType)}
          </div>
        </div>
      </div>
    </div>
  );
}

/** El pase dentro de un iPhone con la app Wallet: la vista lateral del builder. */
export function WalletPhoneMock(props: Omit<WalletPassPreviewProps, 'width'>) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, flexShrink: 0 }}>
      <div
        style={{
          fontSize: 9,
          fontWeight: 600,
          color: 'var(--cb-subtle)',
          letterSpacing: '0.12em',
          textTransform: 'uppercase',
        }}
      >
        Así se ve en Wallet
      </div>
      {/* El margen negativo deja espacio a la sombra sin que el overflow del canvas la corte. */}
      <div style={{ padding: '4px 20px 56px', margin: '-4px -20px -56px' }}>
        <div
          style={{
            width: 230,
            height: 460,
            borderRadius: 42,
            background: '#000',
            border: '7px solid #1C1C1E',
            boxShadow:
              '0 0 0 1px rgba(255,255,255,0.08), inset 0 0 0 1px rgba(255,255,255,0.04), 0 20px 40px rgba(0,0,0,0.6), 0 48px 80px rgba(0,0,0,0.45)',
            position: 'relative',
            overflow: 'hidden',
            display: 'flex',
            flexDirection: 'column',
            fontFamily: SF,
          }}
        >
          <div style={{ height: 28, display: 'flex', alignItems: 'center', padding: '0 18px', flexShrink: 0 }}>
            <span style={{ fontSize: 10, fontWeight: 600, color: '#fff' }}>9:41</span>
          </div>
          <div
            style={{
              flex: 1,
              display: 'flex',
              flexDirection: 'column',
              padding: '4px 10px 0',
              gap: 8,
              overflow: 'hidden',
            }}
          >
            <span style={{ fontSize: 17, fontWeight: 700, color: '#fff', padding: '0 2px' }}>Wallet</span>
            <WalletPassPreview {...props} width={196} />
          </div>
          <div style={{ height: 18, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <div style={{ width: 60, height: 3, background: 'rgba(255,255,255,0.35)', borderRadius: 2 }} />
          </div>
        </div>
      </div>
    </div>
  );
}
