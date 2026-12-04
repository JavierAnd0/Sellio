import type {
  CreateOrganizationInput,
  IOrganizationRepository,
  Organization,
  UpdateOrganizationInput,
} from '@sellio/domain';

import type { SupabaseClient } from '@supabase/supabase-js';

import type { Database, OrgRole, Tables } from '../types';

type OrgRow = Tables<'organizations'>;

export function orgRowToEntity(row: OrgRow): Organization {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    logoUrl: row.logo_url,
    primaryColor: row.primary_color,
    country: row.country,
    timezone: row.timezone,
    plan: row.plan,
    trialEndsAt: row.trial_ends_at ? new Date(row.trial_ends_at) : null,
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
  };
}

export class SupabaseOrganizationRepository implements IOrganizationRepository {
  async create(
    input: CreateOrganizationInput,
    client?: SupabaseClient<Database>,
  ): Promise<Organization> {
    // `client` permite crear la org sin sesión (registro con confirmación de email).
    let db = client;
    if (!db) {
      const { createClient } = await import('../server');
      db = await createClient();
    }
    const orgId = crypto.randomUUID();

    const { error: orgError } = await db
      .from('organizations')
      .insert({
        id: orgId,
        name: input.name,
        slug: input.slug,
        ...(input.trialEndsAt ? { trial_ends_at: input.trialEndsAt.toISOString() } : {}),
      });

    if (orgError) {
      if (orgError.code === '23505') {
        throw Object.assign(new Error('Slug already taken'), { code: 'slug_taken' });
      }
      throw Object.assign(new Error(orgError.message), {
        code: orgError.code === '42501' ? 'org_insert_blocked' : 'org_insert_failed',
      });
    }

    const { error: memberError } = await db
      .from('organization_members')
      .insert({ org_id: orgId, user_id: input.ownerId, role: 'owner' });

    if (memberError) {
      throw Object.assign(new Error(memberError.message), {
        code: memberError.code === '42501' ? 'org_members_bootstrap_blocked' : 'org_member_insert_failed',
      });
    }

    const { data: org, error: fetchError } = await db
      .from('organizations')
      .select()
      .eq('id', orgId)
      .single();

    if (fetchError) {
      throw Object.assign(new Error(fetchError.message), { code: 'org_fetch_failed' });
    }

    return orgRowToEntity(org);
  }

  async findByOwner(userId: string): Promise<Organization | null> {
    const { createClient } = await import('../server');
    const db = await createClient();

    const { data, error } = await db
      .from('organizations')
      .select('*, organization_members!inner(role)')
      .eq('organization_members.user_id', userId)
      .eq('organization_members.role', 'owner')
      .maybeSingle();

    if (error) throw new Error(error.message);
    if (!data) return null;

    return orgRowToEntity(data as OrgRow);
  }

  /**
   * Organización a la que pertenece el usuario con cualquier rol (owner,
   * admin o cashier) y su rol. Si pertenece a varias, prioriza la que es suya y,
   * a igual rol, la creada primero.
   */
  async findForMember(
    userId: string,
    client?: SupabaseClient<Database>,
  ): Promise<{ org: Organization; role: OrgRole } | null> {
    // `client` permite pasar un cliente con bearer (API móvil), que no tiene cookies.
    let db = client;
    if (!db) {
      const { createClient } = await import('../server');
      db = await createClient();
    }

    const { data, error } = await db
      .from('organizations')
      .select('*, organization_members!inner(role)')
      .eq('organization_members.user_id', userId);

    if (error) throw new Error(error.message);
    const rows = (data ?? []) as (OrgRow & { organization_members: { role: OrgRole }[] })[];
    if (rows.length === 0) return null;

    const rank: Record<OrgRole, number> = { owner: 0, admin: 1, cashier: 2 };
    const roleOf = (r: (typeof rows)[number]) => r.organization_members[0]?.role ?? 'cashier';
    // Orden determinista para que todas las rutas (/me, billing, borrado) resuelvan
    // la misma org: rol, luego la más antigua, luego id.
    const best = [...rows].sort(
      (a, b) =>
        rank[roleOf(a)] - rank[roleOf(b)] ||
        Date.parse(a.created_at) - Date.parse(b.created_at) ||
        a.id.localeCompare(b.id),
    )[0]!;
    return { org: orgRowToEntity(best), role: roleOf(best) };
  }

  /**
   * Organización que el usuario puede administrar (owner o admin). Los
   * cajeros no administran: devuelve null para ellos.
   */
  async findManagedBy(userId: string, client?: SupabaseClient<Database>): Promise<Organization | null> {
    const member = await this.findForMember(userId, client);
    return member && member.role !== 'cashier' ? member.org : null;
  }

  async findBySlug(slug: string): Promise<Organization | null> {
    const { createClient } = await import('../server');
    const db = await createClient();

    const { data, error } = await db
      .from('organizations')
      .select()
      .eq('slug', slug)
      .maybeSingle();

    if (error) throw new Error(error.message);
    if (!data) return null;

    return orgRowToEntity(data);
  }

  async update(id: string, updates: UpdateOrganizationInput): Promise<Organization> {
    const { createClient } = await import('../server');
    const db = await createClient();

    const dbUpdates: Partial<OrgRow> = {};
    if (updates.name !== undefined) dbUpdates.name = updates.name;
    if (updates.primaryColor !== undefined) dbUpdates.primary_color = updates.primaryColor;
    if (updates.logoUrl !== undefined) dbUpdates.logo_url = updates.logoUrl;

    const { data, error } = await db
      .from('organizations')
      .update(dbUpdates)
      .eq('id', id)
      .select()
      .single();

    if (error) throw new Error(error.message);

    return orgRowToEntity(data);
  }
}
