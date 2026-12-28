'use server';

import { createHmac } from 'node:crypto';

import { cookies, headers } from 'next/headers';
import { after } from 'next/server';

import { createAdminClient } from '@sellio/db/admin';
import { notifyAppleWalletPassUpdated } from '@sellio/db/apple-wallet';
import {
  CHECKIN_NEW_CUSTOMER_THROTTLE,
  checkInOrgThrottle,
  DATA_CONSENT_VERSION,
  maxCustomersForEnrollment,
  normalizePhone,
  type PlanId,
} from '@sellio/domain';
import * as Sentry from '@sentry/nextjs';
import { CARD_COOKIE, CARD_COOKIE_OPTIONS, addCardSlug, parseCardCookie } from '@/lib/card-device';
import { turnstileConfig, verifyTurnstileToken } from '@/lib/turnstile';
import { updateGoogleWalletPass } from '@/lib/wallet-updates';

export type CheckInResult =
  | {
      ok: true;
      verified: true;
      newPoints: number;
      pointsForReward: number;
      rewardDescription: string;
      customerName: string | null;
      membershipSlug: string;
      pointsAdded: number;
    }
  /** Puntos sumados a un teléfono ya registrado desde un navegador sin su tarjeta. */
  | { ok: true; verified: false; pointsAdded: number }
  | {
      ok: false;
      error: string;
      retryAfterMinutes?: number;
      /** Cliente nuevo: hay que pasar el reto anti-bots (Turnstile) y reenviar. */
      challenge?: boolean;
    };

/** Lo ve el cliente final cuando el negocio llegó al corte duro de su plan. */
const CUSTOMER_CAP_MESSAGE = 'Este negocio llenó su cupo de clientes en Sellio. Avísale al personal.';

/** Cliente nuevo sin reto anti-bots resuelto. */
const CHALLENGE_MESSAGE = 'Un paso más para inscribirte: confirma que eres una persona.';

/** El token del reto no pasó (vencido, usado o falso). */
const CHALLENGE_FAILED_MESSAGE = 'No pudimos confirmar que eres una persona. Intenta de nuevo.';

/** Freno de inscripciones nuevas (por negocio o por red). */
const THROTTLED_MESSAGE = 'Hay muchas inscripciones nuevas en este momento. Intenta de nuevo en unos minutos.';

/** Falta la casilla de autorización de datos (Ley 1581 de 2012). */
const CONSENT_MESSAGE = 'Para inscribirte, autoriza el tratamiento de tus datos personales.';

/** IP del cliente según el proxy, o null si no se conoce. */
async function clientIp(): Promise<string | null> {
  const h = await headers();
  return h.get('x-forwarded-for')?.split(',')[0]?.trim() || h.get('x-real-ip')?.trim() || null;
}

/**
 * Huella de la IP (nunca se guarda la IP en claro). HMAC con un secreto del
 * servidor: un SHA-256 sin clave de una IPv4 se revierte probando 2^32 IPs.
 * null si no se conoce la IP.
 */
function ipKey(ip: string | null): string | null {
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!ip || !secret) return null;
  return createHmac('sha256', secret).update(`checkin-ip:${ip}`).digest('hex').slice(0, 32);
}

export async function checkInAction(orgSlug: string, formData: FormData): Promise<CheckInResult> {
  const rawPhone = (formData.get('phone') as string | null)?.trim() ?? '';
  const phone = normalizePhone(rawPhone);
  const name = (formData.get('name') as string | null)?.trim() ?? '';
  // Casilla del formulario: el navegador manda 'on' solo si está marcada.
  const consent = formData.get('consent') === 'on';

  if (!name) {
    return { ok: false, error: 'Ingresa tu nombre completo.' };
  }

  if (!phone || !/^\+?[0-9()\-. ]{7,20}$/.test(rawPhone)) {
    return { ok: false, error: 'Ingresa un número de teléfono válido.' };
  }

  if (!consent) {
    return { ok: false, error: CONSENT_MESSAGE };
  }

  const db = createAdminClient();

  const { data: org } = await db
    .from('organizations')
    .select('id, name, plan')
    .eq('slug', orgSlug)
    .maybeSingle();

  if (!org) return { ok: false, error: 'Negocio no encontrado.' };

  const { data: card } = await db
    .from('cards')
    .select('id, points_per_checkin, points_for_reward, reward_description')
    .eq('org_id', org.id)
    .eq('active', true)
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle();

  if (!card) return { ok: false, error: 'Este negocio no tiene una tarjeta activa.' };

  // Reto anti-bots (Turnstile), solo para clientes nuevos. Sin token, la RPC
  // no crea al cliente y responde 'verify'; quien ya está inscrito pasa igual
  // y nunca ve el reto. Con token, se verifica antes de crear a nadie.
  const rawIp = await clientIp();
  const turnstile = turnstileConfig();
  const token = (formData.get('cf-turnstile-response') as string | null)?.trim() ?? '';
  let allowCreate = true;
  if (turnstile) {
    allowCreate = token ? await verifyTurnstileToken(token, turnstile.secretKey, rawIp) : false;
    if (token && !allowCreate) return { ok: false, error: CHALLENGE_FAILED_MESSAGE, challenge: true };
  }

  // Alta atómica (RPC con lock por negocio): busca por teléfono normalizado;
  // a quien ya está inscrito nunca lo frena. Solo a los clientes NUEVOS les
  // aplica el tope del plan (la prueba Elite tiene el cupo de Gratis), el
  // freno por IP (todos los planes) y el freno por negocio (solo planes con
  // tope de clientes). La membresía de la tarjeta se crea en la misma
  // transacción: nunca queda un cliente sin tarjeta. La autorización de datos
  // también: se guarda al crear al cliente o, si ya existía sin ella (p. ej.
  // importado por el negocio), en su primer check-in. Nunca se sobrescribe.
  const plan = org.plan as PlanId;
  const ip = ipKey(rawIp);
  const perOrg = checkInOrgThrottle(plan);
  const { perIp } = CHECKIN_NEW_CUSTOMER_THROTTLE;
  const { data: enrolled, error: enrollError } = await db.rpc('enroll_customer', {
    p_org_id: org.id,
    p_phone: phone,
    p_name: name,
    p_max_customers: maxCustomersForEnrollment(plan),
    p_org_throttle_max: perOrg?.max ?? null,
    p_org_throttle_seconds: perOrg?.windowSeconds ?? null,
    p_ip_key: ip,
    p_ip_throttle_max: ip ? perIp.max : null,
    p_ip_throttle_seconds: ip ? perIp.windowSeconds : null,
    p_card_id: card.id,
    p_allow_create: allowCreate,
    p_consent_version: DATA_CONSENT_VERSION,
  });
  const result = enrolled?.[0];
  // Un error nunca se trata como "cupo lleno": se responde el error genérico.
  if (enrollError || !result) return { ok: false, error: 'Error al registrar tu información.' };
  if (result.status === 'cap') return { ok: false, error: CUSTOMER_CAP_MESSAGE };
  if (result.status === 'throttled') return { ok: false, error: THROTTLED_MESSAGE };
  if (result.status === 'verify') return { ok: false, error: CHALLENGE_MESSAGE, challenge: true };
  if (!result.customer_id) return { ok: false, error: 'Error al registrar tu información.' };
  const customer = { id: result.customer_id, name: result.customer_name };

  if (!result.membership_id || !result.membership_slug) return { ok: false, error: 'Error al crear tu membresía.' };
  const membership = { id: result.membership_id, slug: result.membership_slug, points: result.membership_points ?? 0 };

  // El teléfono no prueba identidad: enlace (slug), nombre y saldo solo para
  // quien demuestra ser el cliente: teléfono nuevo, o este navegador ya tiene
  // esa tarjeta (cookie httpOnly que dejan el alta y la visita a /{slug}).
  const customerIsNew = result.status === 'created';
  const cookieStore = await cookies();
  const knownSlugs = parseCardCookie(cookieStore.get(CARD_COOKIE)?.value);
  const verified = customerIsNew || knownSlugs.includes(membership.slug);

  // Rate limit: 1 check-in per 30 minutes
  const windowStart = new Date(Date.now() - 30 * 60 * 1000).toISOString();
  const { data: recentTx } = await db
    .from('point_transactions')
    .select('created_at')
    .eq('membership_id', membership.id)
    .eq('source', 'checkin')
    .gte('created_at', windowStart)
    .limit(1)
    .maybeSingle();

  if (recentTx) {
    // Sin verificar, no revelar cuándo hizo check-in este teléfono.
    if (!verified) return { ok: false, error: 'Ya registraste tu visita hace poco. Vuelve más tarde.' };
    const txTime = new Date(recentTx.created_at).getTime();
    const minsLeft = Math.max(1, Math.ceil((txTime + 30 * 60 * 1000 - Date.now()) / 60_000));
    return {
      ok: false,
      error: `Ya registraste tu visita hace poco. Vuelve en ${minsLeft} minuto${minsLeft !== 1 ? 's' : ''}.`,
      retryAfterMinutes: minsLeft,
    };
  }

  const pointsAdded = card.points_per_checkin;

  const { error: txError } = await db.from('point_transactions').insert({
    membership_id: membership.id,
    type: 'earn' as const,
    points: pointsAdded,
    source: 'checkin' as const,
    idempotency_key: crypto.randomUUID(),
  });

  // SL002: otro envío simultáneo ganó y acaba de registrar la visita (lo decide el trigger del ledger).
  if (txError?.code === 'SL002') {
    if (!verified) return { ok: false, error: 'Ya registraste tu visita hace poco. Vuelve más tarde.' };
    return { ok: false, error: 'Ya registraste tu visita hace poco. Vuelve en 30 minutos.', retryAfterMinutes: 30 };
  }
  if (txError) return { ok: false, error: 'No pudimos registrar tu visita. Intenta de nuevo.' };

  // El trigger pt_sync_membership ya sumó los puntos (y last_activity_at) de
  // forma atómica al insertar en el ledger. Escribir aquí un saldo calculado
  // antes borraría un canje o una suma hecha entre medio: se relee.
  const { data: fresh } = await db.from('memberships').select('points').eq('id', membership.id).single();
  const newPoints = fresh?.points ?? membership.points + pointsAdded;

  if (customerIsNew) {
    cookieStore.set(CARD_COOKIE, addCardSlug(cookieStore.get(CARD_COOKIE)?.value, membership.slug), CARD_COOKIE_OPTIONS);
  }

  // Fire-and-forget wallet update (no bloquea la respuesta al usuario)
  updateGoogleWalletPass(membership.slug, newPoints, card.points_for_reward).catch((err) => {
    console.warn('[check-in] Google Wallet update failed', { membershipSlug: membership.slug });
    Sentry.captureException(err, {
      tags: { integration: 'google-wallet' },
      extra: { membershipSlug: membership.slug, cardId: card.id },
    });
  });

  // Apple Wallet: push APNs para que el pass se actualice. Corre después de
  // responder al usuario (after) para no añadir latencia al check-in.
  after(async () => {
    try {
      await notifyAppleWalletPassUpdated(membership.slug);
    } catch (err) {
      console.warn('[check-in] Apple Wallet push failed', { membershipSlug: membership.slug });
      Sentry.captureException(err, {
        tags: { integration: 'apple-wallet' },
        extra: { membershipSlug: membership.slug, cardId: card.id },
      });
    }
  });

  if (!verified) return { ok: true, verified: false, pointsAdded };

  return {
    ok: true,
    verified: true,
    newPoints,
    pointsForReward: card.points_for_reward,
    rewardDescription: card.reward_description,
    customerName: customer.name,
    membershipSlug: membership.slug,
    pointsAdded,
  };
}
