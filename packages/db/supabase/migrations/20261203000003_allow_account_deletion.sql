-- ============================================================================
-- Sellio — Permitir borrar cuentas (Apple 5.1.1(v))
-- ============================================================================
-- Sin esto, borrar una organización o un usuario falla en cuanto hay puntos:
--  1. Los triggers append-only de point_transactions bloquean TODO delete,
--     incluido el que llega en cascada desde organizations/cards/memberships.
--  2. FKs a auth.users sin ON DELETE (created_by, redeemed_by, invited_by)
--     impiden borrar a quien registró puntos, canjes o invitaciones.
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

-- El ledger sigue siendo append-only para cualquier statement directo. Solo se
-- deja pasar lo que dispara una acción referencial (ON DELETE CASCADE / SET
-- NULL), que corre a profundidad de trigger > 1.
create or replace function public.block_point_tx_mutation()
returns trigger
language plpgsql
as $$
begin
  if pg_trigger_depth() > 1 then
    if tg_op = 'DELETE' then
      return old;
    end if;
    -- UPDATE: solo la anonimización de created_by (ON DELETE SET NULL).
    if tg_op = 'UPDATE'
       and (to_jsonb(new) - 'created_by') = (to_jsonb(old) - 'created_by') then
      return new;
    end if;
  end if;
  raise exception 'point_transactions is append-only. Use a new row to correct errors.';
end;
$$;
