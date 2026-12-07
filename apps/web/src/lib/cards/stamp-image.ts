import { randomUUID } from 'node:crypto';

import type { SupabaseClient } from '@supabase/supabase-js';

import type { Database } from '@sellio/db/types';
import type { Organization } from '@sellio/domain';

import { canUse, optionTier } from '@/components/cards/builder-catalog';
import { getEffectiveTier } from '@/lib/trial';

import { planNameForTier } from './design-gate';

/** Bucket público de imágenes de tarjetas (migración 20261205000002_card_assets_bucket). */
export const CARD_ASSETS_BUCKET = 'card-assets';
export const STAMP_IMAGE_MAX_BYTES = 1024 * 1024;

type StampImageType = 'image/png' | 'image/jpeg' | 'image/webp';
const EXTENSIONS: Record<StampImageType, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };

/** El tipo real por los primeros bytes (nunca por el nombre o el Content-Type que manda el cliente). */
export function sniffStampImage(bytes: Uint8Array): StampImageType | null {
  const starts = (sig: number[], at = 0) => sig.every((b, i) => bytes[at + i] === b);
  if (starts([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png';
  if (starts([0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (starts([0x52, 0x49, 0x46, 0x46]) && starts([0x57, 0x45, 0x42, 0x50], 8)) return 'image/webp';
  return null;
}

export type StampImageResult =
  | { ok: true; url: string }
  | { ok: false; code: 'locked_option' | 'invalid_input' | 'server_error'; error: string; field?: string };

/**
 * Sube el sello propio (plan Elite) a la carpeta del negocio y devuelve su URL
 * pública: la misma que guarda `design.customStampUrl` y que el pase de Wallet
 * acepta (Storage del proyecto, como el logo).
 */
export async function uploadStampImage(
  db: SupabaseClient<Database>,
  org: Pick<Organization, 'id' | 'plan' | 'trialEndsAt'>,
  bytes: Uint8Array,
): Promise<StampImageResult> {
  const required = optionTier('stampIcon', 'custom');
  if (!canUse(getEffectiveTier(org as Organization), required)) {
    return { ok: false, code: 'locked_option', error: `«Imagen propia» es del plan ${planNameForTier(required)}.`, field: 'image' };
  }
  if (bytes.byteLength === 0) {
    return { ok: false, code: 'invalid_input', error: 'Elige una imagen.', field: 'image' };
  }
  if (bytes.byteLength > STAMP_IMAGE_MAX_BYTES) {
    return { ok: false, code: 'invalid_input', error: 'La imagen pesa más de 1 MB. Elige una más liviana.', field: 'image' };
  }
  const type = sniffStampImage(bytes);
  if (!type) {
    return { ok: false, code: 'invalid_input', error: 'Usa una imagen PNG, JPG o WebP.', field: 'image' };
  }

  const path = `${org.id}/stamps/${randomUUID()}.${EXTENSIONS[type]}`;
  const storage = db.storage.from(CARD_ASSETS_BUCKET);
  const { error } = await storage.upload(path, bytes, { contentType: type, upsert: false, cacheControl: '31536000' });
  if (error) {
    console.error('[uploadStampImage]', error.message);
    return { ok: false, code: 'server_error', error: 'No pudimos subir la imagen. Intenta de nuevo.' };
  }
  return { ok: true, url: storage.getPublicUrl(path).data.publicUrl };
}
