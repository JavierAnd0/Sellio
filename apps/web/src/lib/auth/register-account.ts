import { z } from 'zod';

import { createAdminClient } from '@sellio/db/admin';
import { SupabaseOrganizationRepository } from '@sellio/db/repositories';
import type { Database } from '@sellio/db/types';
import { deriveSlug } from '@sellio/domain';
import type { SupabaseClient } from '@supabase/supabase-js';

import { trialEndDate } from '@/lib/trial';

export const registerSchema = z.object({
  email: z.string().email('Ingresa un email válido'),
  password: z
    .string()
    .min(8, 'Mínimo 8 caracteres')
    .regex(/[A-Z]/, 'Debe tener al menos una mayúscula')
    .regex(/[0-9]/, 'Debe tener al menos un número'),
  fullName: z.string().min(2, 'Ingresa tu nombre completo').max(100),
  businessName: z.string().max(100).optional(),
  inviteToken: z.string().optional(),
});

export type RegisterResult =
  | { ok: true }
  | { ok: false; error: string; field?: string };

function getErrorCode(error: unknown): string | undefined {
  if (error && typeof error === 'object' && 'code' in error) {
    const value = (error as { code?: unknown }).code;
    if (typeof value === 'string') return value;
  }
  return undefined;
}

function orgCreateFailure(error: unknown): RegisterResult {
  const code = getErrorCode(error);
  if (code === 'org_insert_blocked') {
    return { ok: false, error: 'No hay permisos para crear organizaciones (RLS). Ejecuta migraciones y revisa políticas.' };
  }
  if (code === 'org_members_bootstrap_blocked') {
    return { ok: false, error: 'No se pudo vincular tu usuario al negocio. Aplica la migración de bootstrap de organization_members.' };
  }
  return { ok: false, error: 'No se pudo crear tu organización. Intenta de nuevo.' };
}

export async function registerAccount(
  db: SupabaseClient<Database>,
  input: unknown,
): Promise<RegisterResult> {
  const parsed = registerSchema.safeParse(input);

  if (!parsed.success) {
    const first = parsed.error.errors[0];
    return { ok: false, error: first?.message ?? 'Datos inválidos', field: String(first?.path[0] ?? '') };
  }

  const { email, password, fullName, businessName, inviteToken } = parsed.data;

  if (!inviteToken && (!businessName || businessName.trim().length < 2)) {
    return { ok: false, error: 'Ingresa el nombre de tu negocio', field: 'businessName' };
  }

  let invitation = null;

  const adminDb = inviteToken ? createAdminClient() : null;

  if (inviteToken && adminDb) {
    const { data: inv, error: invError } = await adminDb
      .from('invitations')
      .select('*')
      .eq('token', inviteToken)
      .single();

    if (invError || !inv) {
      return { ok: false, error: 'La invitación no es válida o ha expirado.' };
    }

    if (new Date(inv.expires_at) < new Date()) {
      return { ok: false, error: 'La invitación ha expirado.' };
    }
    invitation = inv;
  }

  const { data, error: authError } = await db.auth.signUp({
    email,
    password,
    options: { data: { full_name: fullName } },
  });

  if (authError || !data.user) {
    if (authError?.message.includes('already registered')) {
      return { ok: false, error: 'Este email ya está registrado', field: 'email' };
    }
    return { ok: false, error: authError?.message ?? 'Error al crear la cuenta' };
  }

  // Con confirmación de email, Supabase no da error si el email ya existe: devuelve identities vacío.
  if (data.user.identities?.length === 0) {
    return { ok: false, error: 'Este email ya está registrado', field: 'email' };
  }

  const newUser = data.user;

  if (invitation && adminDb) {
    // Add to organization_members using admin client
    const { error: memberError } = await adminDb
      .from('organization_members')
      .insert({
        org_id: invitation.org_id,
        user_id: newUser.id,
        role: invitation.role,
      });

    if (memberError) {
      console.error('[registerAccount] Error joining organization members:', memberError);
      return { ok: false, error: 'No se pudo vincular tu usuario al negocio.' };
    }

    // Consume invitation
    await adminDb.from('invitations').delete().eq('id', invitation.id);
  } else {
    // Create new organization. Sin sesión (confirmación de email pendiente) RLS
    // bloquearía al usuario; el dueño sale del signUp, así que se usa service role.
    const orgRepo = new SupabaseOrganizationRepository();
    const orgDb = createAdminClient();

    // Registrarse otra vez con un email sin confirmar devuelve el mismo usuario
    // (GoTrue reenvía el código). Si ya es dueño de un negocio no se crea otro:
    // se responde igual que antes para que la app siga a la verificación.
    const { data: owned, error: ownedError } = await orgDb
      .from('organization_members')
      .select('org_id')
      .eq('user_id', newUser.id)
      .eq('role', 'owner')
      .limit(1);
    if (ownedError) {
      console.error('[registerAccount] Error checking existing organization:', ownedError);
      return orgCreateFailure(ownedError);
    }
    if (owned && owned.length > 0) return { ok: true };

    const baseSlug = deriveSlug(businessName!);
    const trialEndsAt = trialEndDate();

    const tryCreateOrg = async (slug: string) =>
      orgRepo.create({ ownerId: newUser.id, name: businessName!, slug, trialEndsAt }, orgDb);

    try {
      await tryCreateOrg(baseSlug);
    } catch (firstError) {
      if (getErrorCode(firstError) !== 'slug_taken') return orgCreateFailure(firstError);
      const suffix = Math.random().toString(36).slice(2, 5);
      try {
        await tryCreateOrg(`${baseSlug.slice(0, 37)}-${suffix}`);
      } catch (secondError) {
        return orgCreateFailure(secondError);
      }
    }
  }

  return { ok: true };
}
