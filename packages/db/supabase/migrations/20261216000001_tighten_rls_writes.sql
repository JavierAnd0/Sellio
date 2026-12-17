-- ============================================================================
-- Sellio — Cerrar escrituras directas por PostgREST con la sesión del usuario
-- ============================================================================
-- Con la anon key y su propia sesión, cualquier usuario puede llamar
-- /rest/v1 sin pasar por las server actions. Varias políticas permitían ahí
-- más de lo que permite la app:
--
--   1. "bootstrap org owner": el NOT EXISTS comparaba existing.org_id consigo
--      mismo (org_id sin calificar se resolvía a la tabla del subquery) y
--      además corría bajo el RLS del usuario. Quien no veía ninguna membresía
--      podía hacerse owner de CUALQUIER org conociendo su id.
--   2. invitations FOR ALL para owner/admin: un admin podía crear una
--      invitación con role = 'owner' y registrarse con ella (registerAction
--      copia invitation.role con service role) → segundo owner.
--   3. organizations UPDATE/INSERT sin control de columnas: owner/admin podía
--      ponerse plan = 'enterprise' o trial_ends_at = null sin pagar.
--   4. point_transactions / redemptions INSERT para cualquier miembro (también
--      cajeros), con created_by, type, source y metadata libres.
--
-- La app ya escribe invitaciones, ledger y redenciones con service role, y el
-- plan solo lo cambia el webhook de Wompi (service role), así que nada de esto
-- rompe flujos legítimos.

-- ── 1. Bootstrap del owner: solo quien creó la org y solo si está vacía ─────
alter table public.organizations
  add column if not exists created_by uuid references auth.users(id) on delete set null;

-- SECURITY DEFINER para ver la org y sus miembros sin depender del RLS de
-- quien llama. Solo responde sobre orgs creadas por el propio usuario.
create or replace function public.can_bootstrap_org_owner(p_org_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
           select 1 from public.organizations o
           where o.id = p_org_id
             and o.created_by is not null
             and o.created_by = auth.uid()
         )
     and not exists (
           select 1 from public.organization_members m
           where m.org_id = p_org_id
         );
$$;

revoke execute on function public.can_bootstrap_org_owner(uuid) from public, anon;
grant execute on function public.can_bootstrap_org_owner(uuid) to authenticated;

drop policy if exists "bootstrap org owner" on public.organization_members;

create policy "bootstrap org owner"
  on public.organization_members
  for insert
  with check (
    user_id = auth.uid()
    and role = 'owner'
    and public.can_bootstrap_org_owner(org_id)
  );

-- ── 2. Invitaciones: solo lectura para owner/admin; nunca role = 'owner' ────
drop policy if exists "org owners and admins manage invitations" on public.invitations;

-- La app nunca emite invitaciones de owner (team.actions.ts solo acepta
-- admin/cashier), así que cualquier fila con role = 'owner' fue escrita a mano
-- por PostgREST y no debe poder canjearse.
delete from public.invitations where role = 'owner';

alter table public.invitations
  drop constraint if exists invitations_role_not_owner;
alter table public.invitations
  add constraint invitations_role_not_owner check (role <> 'owner');

-- ── 3. Plan, prueba y creador de la org: solo service role los cambia ───────
-- Las sesiones (anon/authenticated) pueden crear su org y editar nombre,
-- color, logo, etc., pero no el estado de facturación.
create or replace function public.guard_org_billing_columns()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  max_trial timestamptz := now() + interval '20 days';
begin
  -- service_role y postgres (webhook de Wompi, scripts) quedan libres.
  if current_user not in ('anon', 'authenticated') then
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.plan := 'free';
    new.created_by := auth.uid();
    -- Toda org nueva arranca con prueba de 20 días como máximo; null
    -- significaría prueba infinita (isTrialExpired devuelve false).
    if new.trial_ends_at is null or new.trial_ends_at > max_trial then
      new.trial_ends_at := max_trial;
    end if;
    return new;
  end if;

  -- UPDATE
  if new.plan is distinct from old.plan then
    raise exception 'plan can only be changed by billing' using errcode = '42501';
  end if;

  new.created_by := old.created_by;

  if new.trial_ends_at is distinct from old.trial_ends_at then
    -- Único cambio permitido: armar la prueba de una org free que aún no la
    -- tiene (createFirstCardAction lo hace con la sesión del usuario).
    if old.trial_ends_at is null and old.plan = 'free' and new.trial_ends_at is not null then
      if new.trial_ends_at > max_trial then
        new.trial_ends_at := max_trial;
      end if;
    else
      raise exception 'trial_ends_at can only be changed by billing' using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists organizations_guard_billing on public.organizations;
create trigger organizations_guard_billing
  before insert or update on public.organizations
  for each row execute function public.guard_org_billing_columns();

-- ── 4. Ledger y redenciones: solo service role escribe ──────────────────────
-- Las server actions autorizan y luego escriben con service role
-- (authorizeMembership → writer), y el check-in público también. Las
-- políticas de SELECT se mantienen para dashboard y analítica.
drop policy if exists "org members insert point tx" on public.point_transactions;
drop policy if exists "org members create redemptions" on public.redemptions;
