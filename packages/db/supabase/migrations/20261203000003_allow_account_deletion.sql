-- ============================================================================
-- Sellio — Permitir borrar cuentas (Apple 5.1.1(v))
-- ============================================================================
-- Sin esto, borrar una organización o un usuario falla en cuanto hay puntos:
--  1. Los triggers append-only de point_transactions bloquean TODO delete,
--     incluido el que llega en cascada desde organizations/cards/memberships.
--  2. FKs a auth.users sin ON DELETE (created_by, redeemed_by, invited_by)
--     impiden borrar a quien registró puntos, canjes o invitaciones.
--
-- El ledger sigue siendo append-only para todos: el DELETE solo se permite
-- dentro de delete_organization_for_account (solo service_role), que levanta
-- una bandera local a la transacción. Un cajero que borre un cliente o un
-- admin que borre una card por RLS sigue chocando con el trigger.
-- ============================================================================

-- Los FKs que hoy son NO ACTION pasan a SET NULL (el historial queda, anónimo).
alter table public.point_transactions
  drop constraint if exists point_transactions_created_by_fkey,
  add constraint point_transactions_created_by_fkey
    foreign key (created_by) references auth.users(id) on delete set null;

alter table public.redemptions alter column redeemed_by drop not null;
alter table public.redemptions
  drop constraint if exists redemptions_redeemed_by_fkey,
  add constraint redemptions_redeemed_by_fkey
    foreign key (redeemed_by) references auth.users(id) on delete set null;

alter table public.organization_members
  drop constraint if exists organization_members_invited_by_fkey,
  add constraint organization_members_invited_by_fkey
    foreign key (invited_by) references auth.users(id) on delete set null;

create or replace function public.block_point_tx_mutation()
returns trigger
language plpgsql
as $$
begin
  -- DELETE: solo dentro de delete_organization_for_account.
  if tg_op = 'DELETE'
     and coalesce(current_setting('sellio.ledger_purge', true), '') = 'on' then
    return old;
  end if;
  -- UPDATE: solo la anonimización de created_by que dispara el ON DELETE SET
  -- NULL al borrar un usuario de auth (acción referencial: profundidad > 1).
  if tg_op = 'UPDATE'
     and pg_trigger_depth() > 1
     and (to_jsonb(new) - 'created_by') = (to_jsonb(old) - 'created_by') then
    return new;
  end if;
  raise exception 'point_transactions is append-only. Use a new row to correct errors.';
end;
$$;

-- Borra una organización y todo lo que cuelga de ella, incluido el ledger.
create or replace function public.delete_organization_for_account(p_org_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  perform set_config('sellio.ledger_purge', 'on', true);
  delete from public.organizations where id = p_org_id;
end;
$$;

revoke all on function public.delete_organization_for_account(uuid) from public, anon, authenticated;
grant execute on function public.delete_organization_for_account(uuid) to service_role;
