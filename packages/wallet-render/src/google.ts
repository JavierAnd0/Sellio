import type { WalletDesign } from './design';
import { DEFAULT_HOLDER, READY_LABEL, READY_VALUE, barcodeAltText, formatMemberNumber, rewardsListText } from './fields';
import { buildStripSvg, clampProgress } from './strip';

/**
 * Frente del pase de Google Wallet (genericObject), con el mismo diseño y los
 * mismos textos que el pase de Apple y la vista "Así se ve en Wallet":
 * color de la tarjeta, franja de sellos como heroImage, logo del comercio,
 * conteo, lo que falta, premio y titular.
 *
 * Google descarga las imágenes por URL pública: la franja y el logo los sirve
 * la app de tarjetas (/api/wallet/google/[slug]/strip y /logo).
 */

type Localized = { defaultValue: { language: 'es'; value: string } };

const es = (value: string): Localized => ({ defaultValue: { language: 'es', value } });

export interface GoogleFrontInput {
  slug: string;
  design: WalletDesign;
  points: number;
  pointsForReward: number;
  rewardDescription: string | null;
  customerName: string | null;
  businessName: string;
  /** Base pública de la app de tarjetas, sin barra final. */
  cardsBase: string;
  /** Si el comercio tiene un logo que el servidor puede descargar. */
  hasLogo: boolean;
  /** Número de miembro, si la tarjeta lo muestra. */
  memberNumber?: number | null;
  /** Distintivo del diseño: encabeza el nombre del titular. */
  badge?: string | null;
  /** Premios además del base (tarjetas de puntos con varios premios). */
  extraRewards?: ReadonlyArray<{ points: number; description: string }> | null;
}

export interface GoogleProgressFields {
  header: Localized;
  subheader: Localized;
  heroImage?: { sourceUri: { uri: string }; contentDescription: Localized };
}

export interface GoogleFrontFields extends GoogleProgressFields {
  cardTitle: Localized;
  hexBackgroundColor: string;
  textModulesData: Array<{ id: string; header: string; body: string }>;
  logo?: { sourceUri: { uri: string }; contentDescription: Localized };
  barcodeAltText: string;
}

function unit(cardType: WalletDesign['cardType'], n: number): string {
  if (cardType === 'stamps') return n === 1 ? 'sello' : 'sellos';
  return n === 1 ? 'punto' : 'puntos';
}

/**
 * Lo que cambia al sumar o canjear: conteo, lo que falta y la franja. Es lo
 * único que se manda en el PATCH, así el premio y el titular no se pisan.
 * La URL de la franja lleva el conteo para que Google no sirva la vieja.
 */
export function buildGoogleProgress(input: Omit<GoogleFrontInput, 'rewardDescription' | 'customerName' | 'businessName' | 'hasLogo' | 'memberNumber' | 'badge' | 'extraRewards'>): GoogleProgressFields {
  const { design } = input;
  const { earned, total } = clampProgress(input.points, input.pointsForReward);
  const points = Math.max(0, Math.floor(input.points));
  const count = design.cardType === 'stamps' ? earned : points;
  const remaining = Math.max(0, total - count);

  const fields: GoogleProgressFields = {
    header: es(`${count} / ${total} ${unit(design.cardType, total)}`),
    subheader: es(remaining === 0 ? `${READY_LABEL} ${READY_VALUE}` : `Te faltan ${remaining} ${unit(design.cardType, remaining)} para tu premio`),
  };

  const hasStrip = buildStripSvg({ design, points: input.points, pointsForReward: input.pointsForReward }) !== null;
  if (hasStrip) {
    const slug = encodeURIComponent(input.slug);
    fields.heroImage = {
      sourceUri: { uri: `${input.cardsBase}/api/wallet/google/${slug}/strip?v=${earned}-${total}` },
      contentDescription: es(`${earned} de ${total} sellos`),
    };
  }
  return fields;
}

export function buildGoogleFront(input: GoogleFrontInput): GoogleFrontFields {
  const reward = input.rewardDescription?.trim() || 'Tu recompensa';
  const holder = input.customerName?.trim() || DEFAULT_HOLDER;
  const rewards = rewardsListText(
    { points: input.pointsForReward, description: input.rewardDescription },
    input.extraRewards,
    input.design.cardType,
  );

  return {
    ...buildGoogleProgress(input),
    cardTitle: es(input.businessName),
    hexBackgroundColor: input.design.background,
    textModulesData: [
      { id: 'reward', header: 'Premio', body: reward },
      { id: 'holder', header: input.badge?.trim() || 'Titular', body: holder },
      ...(input.memberNumber != null
        ? [{ id: 'member', header: 'Miembro', body: formatMemberNumber(input.memberNumber) }]
        : []),
      ...(rewards ? [{ id: 'rewards', header: 'Premios', body: rewards }] : []),
    ],
    ...(input.hasLogo
      ? {
          logo: {
            sourceUri: { uri: `${input.cardsBase}/api/wallet/google/${encodeURIComponent(input.slug)}/logo` },
            contentDescription: es(input.businessName),
          },
        }
      : {}),
    barcodeAltText: barcodeAltText(input.design.cardType),
  };
}
