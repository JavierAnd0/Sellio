-- ============================================================================
-- Sellio — Mover puntos sin condiciones de carrera
-- ============================================================================
-- La app comprobaba el saldo (canje) y el último check-in (30 min) y después
-- insertaba en el ledger, en pasos separados: dos cajas o dos envíos a la vez
-- pasaban ambos la comprobación. Ahora cada movimiento bloquea primero la fila
-- de memberships y lo decide el trigger que ya sincroniza el saldo: el segundo
-- movimiento espera al primero y ve su resultado. Si no cabe, la excepción
-- revierte también la fila del ledger.
--
-- Un reintento con la misma idempotency_key falla antes, en el índice único
-- (23505), antes de comprobar el saldo (pt_sync_membership es AFTER INSERT).
--
-- No es un CHECK (points >= 0): en producción puede haber saldos ya negativos,
-- y esos clientes tienen que poder seguir sumando. Solo se rechaza restar.
--
-- Códigos que lee la app:
--   SL001  saldo insuficiente (detail = saldo antes del movimiento)
--   SL002  ya hubo un check-in a menos de 30 minutos

-- ── 1. Bloquear la membresía antes de insertar ──────────────────────────────
-- Sin esto, la FK toma primero un bloqueo compartido y, si el movimiento que
-- va delante se rechaza, el UPDATE de quien espera puede fallar con «new
-- multixact has more than one updating member».
create or replace function public.lock_membership_for_point_tx()
returns trigger
language plpgsql
as $$
begin
  perform 1 from public.memberships where id = new.membership_id for no key update;
  return new;
end;
$$;

drop trigger if exists pt_lock_membership on public.point_transactions;
create trigger pt_lock_membership
  before insert on public.point_transactions
  for each row execute function public.lock_membership_for_point_tx();

-- ── 2. Sumar y comprobar ────────────────────────────────────────────────────
create or replace function public.update_membership_points()
returns trigger
language plpgsql
as $$
declare
  v_points int;
begin
  update public.memberships
  set points = points + new.points,
      last_activity_at = now()
  where id = new.membership_id
  returning points into v_points;

  if new.points < 0 and v_points < 0 then
    raise exception 'insufficient points'
      using errcode = 'SL001', detail = (v_points - new.points)::text;
  end if;

  -- Hacia los dos lados: created_at es el inicio de la transacción, y la que
  -- esperó el bloqueo pudo empezar antes que la que ganó.
  if new.source = 'checkin' and exists (
    select 1 from public.point_transactions t
    where t.membership_id = new.membership_id
      and t.source = 'checkin'
      and t.id <> new.id
      and t.created_at > new.created_at - interval '30 minutes'
      and t.created_at < new.created_at + interval '30 minutes'
  ) then
    raise exception 'check-in too soon' using errcode = 'SL002';
  end if;

  return new;
end;
$$;
