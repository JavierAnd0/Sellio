'use server';

import { redirect } from 'next/navigation';

import { createClient } from '@sellio/db/server';
import { SupabaseCardRepository, SupabaseOrganizationRepository, SupabaseMembershipRepository } from '@sellio/db/repositories';
import {
  createCardForUser,
  deleteCardOfOrg,
  updateCardForUser,
  type CardActionResult,
  type CreateCardResult,
} from '@/lib/cards/card-service';
import { uploadStampImage, type StampImageResult } from '@/lib/cards/stamp-image';

function parseDesign(raw: FormDataEntryValue | null): Record<string, unknown> {
  if (typeof raw !== 'string' || !raw) return {};
  try { return JSON.parse(raw) as Record<string, unknown>; } catch { return {}; }
}

function cardInputFromForm(formData: FormData) {
  return {
    name: formData.get('name'),
    description: formData.get('description') || undefined,
    pointsPerCheckin: formData.get('pointsPerCheckin'),
    pointsForReward: formData.get('pointsForReward'),
    rewardDescription: formData.get('rewardDescription'),
    maxMembers: formData.get('maxMembers') || undefined,
    design: parseDesign(formData.get('design')),
    rewardTiers: parseTiers(formData.get('rewardTiers')),
  };
}

/** Sin el campo, la tarjeta conserva sus premios; con un JSON roto, también. */
function parseTiers(raw: FormDataEntryValue | null): unknown {
  if (typeof raw !== 'string' || !raw) return undefined;
  try { return JSON.parse(raw) as unknown; } catch { return undefined; }
}

export async function createCardAction(formData: FormData): Promise<CreateCardResult> {
  const db = await createClient();
  const {
    data: { user },
  } = await db.auth.getUser();

  if (!user) redirect('/login');

  return createCardForUser(db, user.id, cardInputFromForm(formData), { surface: 'web' });
}

export async function updateCardAction(
  id: string,
  formData: FormData,
): Promise<CardActionResult> {
  const db = await createClient();
  const {
    data: { user },
  } = await db.auth.getUser();

  if (!user) return { ok: false, error: 'Sesión expirada. Vuelve a iniciar sesión.' };

  return updateCardForUser(db, user.id, id, cardInputFromForm(formData), {
    mergeDesign: false,
    surface: 'web',
  });
}

export async function getCardActiveUserCount(cardId: string): Promise<number> {
  const db = await createClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user) return 0;
  try {
    return await new SupabaseMembershipRepository().countByCard(cardId);
  } catch {
    return 0;
  }
}

export async function deleteCardAction(id: string): Promise<never> {
  const db = await createClient();
  const {
    data: { user },
  } = await db.auth.getUser();

  if (!user) redirect('/login');

  const card = await new SupabaseCardRepository().findById(id);
  if (!card) redirect('/app/cards');

  const org = await new SupabaseOrganizationRepository().findManagedBy(user.id);
  if (!org || card.orgId !== org.id) throw new Error('Sin permisos.');

  // La misma regla que la API móvil: con historial de clientes se desactiva; si no, se borra.
  await deleteCardOfOrg(db, org.id, id);
  redirect('/app/cards');
}

/** Sello propio (Elite) desde el builder web: la misma subida que la app, a Storage. */
export async function uploadStampImageAction(formData: FormData): Promise<StampImageResult> {
  const db = await createClient();
  const {
    data: { user },
  } = await db.auth.getUser();
  if (!user) return { ok: false, code: 'invalid_input', error: 'Sesión expirada. Vuelve a iniciar sesión.' };

  const org = await new SupabaseOrganizationRepository().findManagedBy(user.id, db);
  if (!org) return { ok: false, code: 'invalid_input', error: 'Organización no encontrada.' };

  const file = formData.get('image');
  if (!file || typeof file === 'string') return { ok: false, code: 'invalid_input', error: 'Elige una imagen.', field: 'image' };
  return uploadStampImage(db, org, new Uint8Array(await file.arrayBuffer()));
}
