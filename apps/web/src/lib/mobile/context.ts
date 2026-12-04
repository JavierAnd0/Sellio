import type { Organization } from '@sellio/domain';
import { createBearerClient } from '@sellio/db/bearer';
import { SupabaseOrganizationRepository } from '@sellio/db/repositories';
import type { Database, OrgRole } from '@sellio/db/types';
import type { SupabaseClient } from '@supabase/supabase-js';

import { mobileError } from './http';

export interface MobileContext {
  db: SupabaseClient<Database>;
  user: { id: string; email: string; fullName: string | null };
  org: Organization;
  role: OrgRole;
}

export type MobileContextResult =
  | { ok: true; ctx: MobileContext }
  | { ok: false; response: Response };

const UNAUTHORIZED = 'Tu sesión venció. Ingresa de nuevo.';

export async function getMobileContext(request: Request): Promise<MobileContextResult> {
  const header = request.headers.get('authorization') ?? '';
  const match = /^Bearer\s+(\S+)$/i.exec(header);
  if (!match) {
    return { ok: false, response: mobileError('unauthorized', UNAUTHORIZED, 401) };
  }
  const token = match[1]!;

  const db = createBearerClient(token);
  const { data, error } = await db.auth.getUser(token);
  if (error || !data.user) {
    return { ok: false, response: mobileError('unauthorized', UNAUTHORIZED, 401) };
  }
  const authUser = data.user;

  const membership = await new SupabaseOrganizationRepository().findForMember(authUser.id, db);
  if (!membership) {
    return {
      ok: false,
      response: mobileError('forbidden', 'No encontramos tu negocio.', 403),
    };
  }

  const meta = authUser.user_metadata as { full_name?: unknown } | null;
  const fullName = typeof meta?.full_name === 'string' ? meta.full_name : null;

  return {
    ok: true,
    ctx: {
      db,
      user: { id: authUser.id, email: authUser.email ?? '', fullName },
      org: membership.org,
      role: membership.role,
    },
  };
}
