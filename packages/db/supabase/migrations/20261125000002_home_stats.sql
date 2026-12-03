-- ============================================================================
-- Sellio — Cifras del inicio del panel calculadas en la base de datos
-- ============================================================================
-- Antes se calculaban en el servidor web leyendo filas, con dos problemas:
--   · Contaban las sumas deshechas: deshacer inserta un `adjust` negativo con
--     metadata.undo_of = <id de la suma>, y la suma original sigue en el ledger.
--   · PostgREST corta en 1.000 filas, así que con mucho movimiento los puntos
--     de la semana se subcontaban en silencio.
--
-- SECURITY INVOKER: corre con los permisos de quien llama, así que RLS limita
-- las filas a las organizaciones de las que es miembro.

create or replace function public.get_home_stats(
  p_card_ids uuid[],
  p_today    timestamptz,
  p_tz       text default 'America/Bogota'
)
returns table (
  visits_today   bigint,  -- sumas de hoy que no se deshicieron
  points_7d      bigint,  -- puntos netos sumados en 7 días (sumas + ajustes)
  returning_30d  bigint,  -- clientes con sumas en 2 o más días distintos en 30 días
  has_points     boolean  -- hay al menos una suma que no se deshizo
)
language sql
stable
security invoker
set search_path = public
as $$
  with tx as (
    select t.id, t.type, t.points, t.created_at, t.metadata, m.customer_id
    from point_transactions t
    join memberships m on m.id = t.membership_id
    where m.card_id = any (p_card_ids)
  ),
  undone as (
    select (metadata ->> 'undo_of')::uuid as id
    from tx
    where type = 'adjust' and metadata ? 'undo_of'
  ),
  live_earn as (
    select * from tx
    where type = 'earn' and not exists (select 1 from undone u where u.id = tx.id)
  ),
  -- Deshacer un canje devuelve puntos con un 'adjust' positivo: no son puntos sumados.
  redeem_undo as (
    select a.id
    from tx a
    join tx r on r.id = (a.metadata ->> 'undo_of')::uuid
    where a.type = 'adjust' and r.type = 'redeem'
  )
  select
    (select count(*) from live_earn where created_at >= p_today),
    (select coalesce(sum(points), 0) from tx
       where type in ('earn', 'adjust')
         and not exists (select 1 from redeem_undo ru where ru.id = tx.id)
         and created_at >= now() - interval '7 days'),
    (select count(*) from (
       select customer_id
       from live_earn
       where created_at >= now() - interval '30 days'
       group by customer_id
       having count(distinct (created_at at time zone p_tz)::date) >= 2
     ) r),
    exists (select 1 from live_earn);
$$;

revoke execute on function public.get_home_stats(uuid[], timestamptz, text) from public, anon;
grant execute on function public.get_home_stats(uuid[], timestamptz, text) to authenticated, service_role;
