import { NextResponse } from 'next/server';

import { createAdminClient } from '@sellio/db/admin';
import { cardsBaseUrl, getGoogleWalletConfig, googleObjectId, signGoogleJwt } from '@sellio/db/google-wallet';
import {
  SELLIO_BRAND_TEXT,
  SELLIO_LANDING_URL,
  effectiveTier,
  parseRewardTiers,
  showsSellioBrand,
  type PlanId,
} from '@sellio/domain';
import { buildGoogleFront, isAllowedLogoUrl, resolveWalletDesign, walletBusinessName, walletExtras } from '@sellio/wallet-render';

export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const config = getGoogleWalletConfig();
  if (!config) {
    return NextResponse.json(
      { error: 'Google Wallet not configured. Set GOOGLE_WALLET_ISSUER_ID, GOOGLE_SERVICE_ACCOUNT_EMAIL, and GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY.' },
      { status: 503 },
    );
  }

  const { slug } = await params;
  const db = createAdminClient();

  const { data: membership } = await db
    .from('memberships')
    .select(
      `id, slug, points, member_number,
       cards ( name, points_for_reward, reward_description, reward_tiers, design,
         organizations ( name, slug, primary_color, logo_url, plan, trial_ends_at ) ),
       customers ( name )`,
    )
    .eq('slug', slug)
    .maybeSingle();

  if (!membership) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }

  const card = membership.cards as {
    name: string;
    points_for_reward: number;
    reward_description: string;
    reward_tiers: unknown;
    design: Record<string, unknown> | null;
    organizations: {
      name: string;
      slug: string;
      primary_color: string;
      logo_url?: string | null;
      plan: PlanId;
      trial_ends_at: string | null;
    } | null;
  } | null;

  const org = card?.organizations;
  const customer = membership.customers as { name: string | null } | null;

  const design = resolveWalletDesign(card?.design, org?.primary_color ?? '#E8341A');

  // "Hecho con Sellio" solo en el plan Gratis (sin prueba vigente).
  const showBrand =
    !!org &&
    showsSellioBrand(effectiveTier({ plan: org.plan, trialEndsAt: org.trial_ends_at ? new Date(org.trial_ends_at) : null }));

  const cardsBase = cardsBaseUrl();
  const cardUrl = `${cardsBase}/${slug}`;
  const checkInUrl = org?.slug ? `${cardsBase}/check-in/${org.slug}` : cardUrl;

  const classId = `${config.issuerId}.${process.env.GOOGLE_WALLET_CLASS_ID ?? 'sellio_loyalty'}`;
  const objectId = googleObjectId(config.issuerId, slug);
  const extras = walletExtras(card?.design);
  // Mismo frente que el pase de Apple y la vista "Así se ve en Wallet".
  const { barcodeAltText, ...front } = buildGoogleFront({
    slug,
    design,
    points: membership.points,
    pointsForReward: card?.points_for_reward ?? 1,
    rewardDescription: card?.reward_description ?? null,
    customerName: customer?.name ?? null,
    businessName: walletBusinessName(card?.design, org?.name ?? null),
    cardsBase,
    hasLogo: isAllowedLogoUrl(org?.logo_url, process.env.NEXT_PUBLIC_SUPABASE_URL),
    memberNumber: extras.showMemberNumber ? (membership.member_number ?? null) : null,
    badge: extras.badge,
    extraRewards: parseRewardTiers(card?.reward_tiers),
  });

  const jwtPayload = {
    iss: config.saEmail,
    aud: 'google',
    typ: 'savetowallet',
    iat: Math.floor(Date.now() / 1000),
    origins: ['https://sellio.app', cardsBase],
    payload: {
      genericClasses: [
        {
          id: classId,
          multipleDevicesAndHoldersAllowedStatus: 'MULTIPLE_HOLDERS',
        },
      ],
      genericObjects: [
        {
          id: objectId,
          classId,
          state: 'ACTIVE',
          ...front,
          barcode: {
            type: 'QR_CODE',
            value: checkInUrl,
            alternateText: barcodeAltText,
          },
          linksModuleData: {
            uris: [
              { id: 'card', uri: cardUrl, description: 'Ver mi tarjeta' },
              ...(showBrand ? [{ id: 'sellio', uri: SELLIO_LANDING_URL, description: SELLIO_BRAND_TEXT }] : []),
            ],
          },
        },
      ],
    },
  };

  // Registrar que este pass se guardó en Google Wallet (para contar el alcance
  // de las campañas). Google no confirma el guardado: cuenta la intención.
  // device_library_id es null → la constraint única no deduplica: comprobamos antes.
  const { data: existing } = await db
    .from('wallet_registrations')
    .select('id')
    .eq('platform', 'google')
    .eq('membership_slug', membership.slug)
    .maybeSingle();
  if (!existing) {
    await db.from('wallet_registrations').insert({ membership_slug: membership.slug, platform: 'google' });
  }

  const token = signGoogleJwt(jwtPayload, config.saPrivateKey);
  return NextResponse.redirect(`https://pay.google.com/gp/v/save/${token}`);
}
