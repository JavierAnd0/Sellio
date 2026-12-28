import { PKPass } from 'passkit-generator';

import { createAdminClient } from '@sellio/db/admin';
import {
  SELLIO_BRAND_TEXT,
  SELLIO_LANDING_URL,
  effectiveTier,
  parseRewardTiers,
  showsSellioBrand,
  type PlanId,
} from '@sellio/domain';
import { extractPemFromP12 } from '@sellio/db/apple-wallet';
import { getLatestCampaignForCard, type CampaignMessage } from '@sellio/db/wallet-campaigns';
import {
  barcodeAltText,
  buildFrontFields,
  hexToRgbString,
  rewardsListText,
  resolveWalletDesign,
  walletBusinessName,
  walletExtras,
  type WalletDesign,
} from '@sellio/wallet-render';

import { buildPassImages, type PassImages } from '@/lib/wallet/images';
import type { FetchLogoOptions } from '@/lib/wallet/logo';
import { generateAppleAuthToken } from '@/lib/wallet-updates';

/**
 * Construcción del .pkpass, compartida por la descarga inicial
 * (/api/wallet/apple/[slug]) y por la actualización que pide Apple
 * (/api/wallet/apple/v1/passes/...).
 */

export interface AppleWalletEnv {
  passTypeIdentifier: string;
  teamIdentifier: string;
  wwdrBase64: string;
  p12Base64: string;
  p12Passphrase: string | undefined;
}

/** null si falta algo — incluido WALLET_AUTH_SECRET, que firma el auth token. */
export function getAppleWalletEnv(env: Record<string, string | undefined> = process.env): AppleWalletEnv | null {
  const { APPLE_PASS_TYPE_IDENTIFIER, APPLE_TEAM_IDENTIFIER, APPLE_WWDR_CERTIFICATE, APPLE_PASS_CERTIFICATE } = env;
  if (!APPLE_PASS_TYPE_IDENTIFIER || !APPLE_TEAM_IDENTIFIER || !APPLE_WWDR_CERTIFICATE || !APPLE_PASS_CERTIFICATE) {
    return null;
  }
  if (!env.WALLET_AUTH_SECRET) return null;
  return {
    passTypeIdentifier: APPLE_PASS_TYPE_IDENTIFIER,
    teamIdentifier: APPLE_TEAM_IDENTIFIER,
    wwdrBase64: APPLE_WWDR_CERTIFICATE,
    p12Base64: APPLE_PASS_CERTIFICATE,
    p12Passphrase: env.APPLE_PASS_CERTIFICATE_PWD,
  };
}

export const APPLE_WALLET_ENV_HELP =
  'Set env vars: APPLE_PASS_TYPE_IDENTIFIER, APPLE_TEAM_IDENTIFIER, APPLE_PASS_CERTIFICATE, APPLE_WWDR_CERTIFICATE, WALLET_AUTH_SECRET';

export interface PassData {
  slug: string;
  points: number;
  cardName: string | null;
  pointsForReward: number | null;
  rewardDescription: string | null;
  /** Premios además del base (cards.reward_tiers). */
  rewardTiers: { points: number; description: string }[];
  /** Color del comercio: el de la paleta 'coral' (el diseño puede elegir otro). */
  primaryColorHex: string;
  /** Diseño guardado por el builder (cards.design). */
  design: Record<string, unknown> | null;
  orgName: string | null;
  /** organizations.logo_url; solo se descarga si es del Storage del proyecto. */
  logoUrl: string | null;
  orgSlug: string | null;
  customerName: string | null;
  /** memberships.member_number (secuencial por tarjeta). */
  memberNumber: number | null;
  campaign: CampaignMessage | null;
  /** Reverso "Hecho con Sellio": solo en el plan Gratis (sin prueba vigente). */
  showSellioBrand: boolean;
}

export async function loadPassData(slug: string): Promise<PassData | null> {
  const db = createAdminClient();
  const { data: membership } = await db
    .from('memberships')
    .select(
      `slug, points, member_number,
       cards ( id, org_id, name, points_for_reward, reward_description, reward_tiers, design,
         organizations ( name, slug, primary_color, logo_url, plan, trial_ends_at ) ),
       customers ( name )`,
    )
    .eq('slug', slug)
    .maybeSingle();

  if (!membership) return null;

  const card = membership.cards as {
    id: string;
    org_id: string;
    name: string;
    points_for_reward: number;
    reward_description: string;
    reward_tiers: unknown;
    design: Record<string, unknown> | null;
    organizations: {
      name: string;
      slug: string;
      primary_color: string;
      logo_url: string | null;
      plan: PlanId;
      trial_ends_at: string | null;
    } | null;
  } | null;
  const org = card?.organizations ?? null;
  const customer = membership.customers as { name: string | null } | null;

  const designColor = card?.design && 'primaryColor' in card.design ? String(card.design.primaryColor) : null;

  return {
    slug,
    points: membership.points,
    cardName: card?.name ?? null,
    pointsForReward: card?.points_for_reward ?? null,
    rewardDescription: card?.reward_description ?? null,
    rewardTiers: parseRewardTiers(card?.reward_tiers),
    primaryColorHex: designColor ?? org?.primary_color ?? '#E8341A',
    design: card?.design ?? null,
    orgName: org?.name ?? null,
    logoUrl: org?.logo_url ?? null,
    orgSlug: org?.slug ?? null,
    customerName: customer?.name ?? null,
    memberNumber: membership.member_number ?? null,
    campaign: card ? await getLatestCampaignForCard(card.org_id, card.id) : null,
    showSellioBrand:
      !!org &&
      showsSellioBrand(effectiveTier({ plan: org.plan, trialEndsAt: org.trial_ends_at ? new Date(org.trial_ends_at) : null })),
  };
}

export function hexToRgb(hex: string): string {
  if (hex.startsWith('rgb')) return hex;
  return hexToRgbString(hex);
}

export function passDesign(data: PassData): WalletDesign {
  return resolveWalletDesign(data.design, data.primaryColorHex);
}

export function buildPassJson(data: PassData, env: Pick<AppleWalletEnv, 'passTypeIdentifier' | 'teamIdentifier'>) {
  const cardsBase = process.env.NEXT_PUBLIC_CARDS_URL ?? 'https://cards.sellio.app';
  const cardUrl = `${cardsBase}/${data.slug}`;
  const checkInUrl = data.orgSlug ? `${cardsBase}/check-in/${data.orgSlug}` : cardUrl;
  const design = passDesign(data);
  const extras = walletExtras(data.design);
  const front = buildFrontFields({
    cardType: design.cardType,
    points: data.points,
    pointsForReward: data.pointsForReward ?? 1,
    rewardDescription: data.rewardDescription,
    customerName: data.customerName,
    memberNumber: extras.showMemberNumber ? data.memberNumber : null,
    badge: extras.badge,
  });

  const backFields: Array<Record<string, string>> = [];
  if (data.campaign) {
    // Cuando el valor de un campo con changeMessage cambia en una
    // actualización, iOS muestra la notificación (%@ = valor nuevo).
    backFields.push({
      key: 'campaign',
      label: data.campaign.title,
      value: data.campaign.message,
      changeMessage: '%@',
    });
  }
  backFields.push(
    {
      key: 'instructions',
      label: design.cardType === 'stamps' ? 'Cómo acumular sellos' : 'Cómo acumular puntos',
      value: `Escanea el código QR de este comercio en tu próxima visita para sumar ${design.cardType === 'stamps' ? 'sellos' : 'puntos'} y ganar recompensas.`,
    },
    { key: 'link', label: 'Ver mi tarjeta online', value: cardUrl },
  );
  const rewards = rewardsListText(
    { points: data.pointsForReward ?? 1, description: data.rewardDescription },
    data.rewardTiers,
    design.cardType,
  );
  if (rewards) backFields.splice(data.campaign ? 1 : 0, 0, { key: 'rewards', label: 'Premios', value: rewards });
  if (data.showSellioBrand) {
    // iOS convierte la URL del reverso en enlace.
    backFields.push({ key: 'sellio', label: SELLIO_BRAND_TEXT, value: SELLIO_LANDING_URL });
  }

  return {
    formatVersion: 1,
    passTypeIdentifier: env.passTypeIdentifier,
    teamIdentifier: env.teamIdentifier,
    organizationName: data.orgName ?? 'Sellio',
    serialNumber: data.slug,
    description: data.cardName ?? (design.cardType === 'stamps' ? 'Tarjeta de sellos' : 'Tarjeta de puntos'),
    logoText: walletBusinessName(data.design, data.orgName),
    backgroundColor: hexToRgbString(design.background),
    foregroundColor: hexToRgbString(design.foreground),
    labelColor: hexToRgbString(design.label),
    webServiceURL: `${cardsBase}/api/wallet/apple`,
    authenticationToken: generateAppleAuthToken(data.slug),
    barcodes: [
      {
        format: 'PKBarcodeFormatQR',
        message: checkInUrl,
        messageEncoding: 'iso-8859-1',
        altText: barcodeAltText(design.cardType),
      },
    ],
    storeCard: { ...front, backFields },
  };
}

/** icon/logo/strip del pase para estos datos (la franja refleja el conteo actual). */
export function buildPassImagesFor(data: PassData, logoOpts?: FetchLogoOptions): Promise<PassImages> {
  return buildPassImages(
    {
      design: passDesign(data),
      points: data.points,
      pointsForReward: data.pointsForReward ?? 1,
      logoUrl: data.logoUrl,
    },
    logoOpts,
  );
}

/** Archivos del bundle sin firmar: pass.json + imágenes. */
export function passBundleFiles(passJson: object, images: PassImages): Record<string, Buffer> {
  return {
    'pass.json': Buffer.from(JSON.stringify(passJson)),
    ...images.files,
  };
}

export function signPass(passJson: object, env: AppleWalletEnv, images: PassImages): Buffer {
  const { signerCert, signerKey } = extractPemFromP12(Buffer.from(env.p12Base64, 'base64'), env.p12Passphrase);
  const pass = new PKPass({});
  for (const [name, buffer] of Object.entries(passBundleFiles(passJson, images))) {
    pass.addBuffer(name, buffer);
  }
  pass.certificates = {
    wwdr: Buffer.from(env.wwdrBase64, 'base64'),
    signerCert,
    signerKey,
    signerKeyPassphrase: env.p12Passphrase,
  };
  return pass.getAsBuffer();
}

/** Lo que sirven las dos rutas (descarga y actualización): pase firmado con la franja al día. */
export async function generateSignedPass(data: PassData, env: AppleWalletEnv): Promise<Buffer> {
  const images = await buildPassImagesFor(data);
  return signPass(buildPassJson(data, env), env, images);
}
