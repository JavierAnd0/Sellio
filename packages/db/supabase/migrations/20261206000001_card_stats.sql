-- ============================================================================
-- Sellio — Totales por tarjeta (clientes, puntos, scans) en una sola consulta
-- ============================================================================
-- La lista de tarjetas (web y app) pedía 3 consultas por tarjeta y sumaba los
-- puntos trayendo todas las filas de memberships (PostgREST corta en 1000).
-- Esta función agrega en la base para todas las tarjetas pedidas a la vez.
-- security invoker: aplica el RLS de quien llama (solo ve tarjetas de su negocio).
-- ============================================================================

create or replace function public.card_stats(p_card_ids uuid[])
returns table (card_id uuid, members bigint, total_points bigint, total_scans bigint)
language sql
stable
security invoker
set search_path = public
as $$
  select
    c.id as card_id,
    coalesce(m.members, 0) as members,
    coalesce(m.total_points, 0) as total_points,
    coalesce(t.total_scans, 0) as total_scans
  from unnest(p_card_ids) as c(id)
  left join (
    select mm.card_id, count(*) as members, sum(mm.points) as total_points
    from public.memberships mm
    where mm.card_id = any(p_card_ids)
    group by mm.card_id
  ) m on m.card_id = c.id
  left join (
    select mm.card_id, count(*) as total_scans
    from public.point_transactions pt
    join public.memberships mm on mm.id = pt.membership_id
    where mm.card_id = any(p_card_ids)
    group by mm.card_id
  ) t on t.card_id = c.id;
$$;

revoke all on function public.card_stats(uuid[]) from public, anon;
grant execute on function public.card_stats(uuid[]) to authenticated, service_role;
