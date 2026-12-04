-- ============================================================================
-- Sellio — Ajustes al alta de clientes (revisión de 20261204000010)
-- ============================================================================
-- 1. normalize_phone(): reconoce el + aunque lo precedan espacios Unicode
--    (NBSP, tab, espacio ideográfico…), igual que trim() de JS. Antes SQL solo
--    quitaba espacios ASCII y daba otro resultado que normalizePhone().
-- 2. bump_window_counter(): borra las ventanas viejas de la misma clave, así
--    rate_limits no crece sin fin (una fila viva por clave).
-- 3. enroll_customer(): el freno por IP se revisa ANTES que el del negocio,
--    para que una petición rechazada por IP no gaste cupo del negocio. Si el
--    servidor no pasa el freno por negocio (planes sin tope), no se aplica.

-- ── 1. normalize_phone ──────────────────────────────────────────────────────
create or replace function public.normalize_phone(p text)
returns text
language sql
immutable
parallel safe
set search_path = public
as $$
  select case
    when coalesce(p, '') ~ '^[\s   -     　﻿]*\+' then '+' || d
    when length(d) = 10 and left(d, 1) = '3' then '+57' || d
    when length(d) = 12 and left(d, 3) = '573' then '+' || d
    else d
  end
  from (select regexp_replace(coalesce(p, ''), '[^0-9]', '', 'g') as d) x
$$;

-- El índice por expresión depende de la función: se reconstruye.
reindex index public.customers_org_normalized_phone_idx;

-- ── 2. bump_window_counter ──────────────────────────────────────────────────
create or replace function public.bump_window_counter(p_key text, p_window_seconds int)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_window timestamptz := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  v_count int;
begin
  delete from public.rate_limits where key = p_key and window_start < v_window;

  insert into public.rate_limits (key, window_start, count)
  values (p_key, v_window, 1)
  on conflict (key, window_start) do update set count = public.rate_limits.count + 1
  returning count into v_count;
  return v_count;
end;
$$;

-- ── 3. enroll_customer: IP primero ──────────────────────────────────────────
create or replace function public.enroll_customer(
  p_org_id uuid,
  p_phone text,
  p_name text,
  p_max_customers int,          -- clientes que puede llegar a tener tras el alta; null = sin tope
  p_org_throttle_max int default null,     -- null = sin freno por negocio (planes sin tope)
  p_org_throttle_seconds int default null,
  p_ip_key text default null,
  p_ip_throttle_max int default null,
  p_ip_throttle_seconds int default null
)
returns table (customer_id uuid, customer_name text, status text)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_phone text := public.normalize_phone(p_phone);
  v_name text := nullif(btrim(coalesce(p_name, '')), '');
  v_id uuid;
  v_existing_name text;
  v_count int;
begin
  if v_phone = '' then
    raise exception 'invalid phone' using errcode = '22023';
  end if;

  -- Serializa las altas del negocio: buscar, contar e insertar es atómico.
  perform pg_advisory_xact_lock(hashtextextended('enroll_customer:' || p_org_id::text, 0));

  select c.id, c.name into v_id, v_existing_name
  from public.customers c
  where c.org_id = p_org_id
    and (c.phone = v_phone or public.normalize_phone(c.phone) = v_phone)
  order by (c.phone = v_phone) desc, c.created_at asc
  limit 1;

  if v_id is not null then
    -- Ya inscrito: nunca se frena. Solo completa el nombre si no tenía.
    if v_existing_name is null and v_name is not null then
      update public.customers set name = v_name where id = v_id;
      v_existing_name := v_name;
    end if;
    return query select v_id, v_existing_name, 'existing'::text;
    return;
  end if;

  if p_max_customers is not null then
    select count(*) into v_count from public.customers where org_id = p_org_id;
    if v_count + 1 > p_max_customers then
      return query select null::uuid, null::text, 'cap'::text;
      return;
    end if;
  end if;

  -- Por IP primero: un rechazo por IP no gasta el cupo del freno del negocio.
  if p_ip_key is not null and p_ip_throttle_max is not null and p_ip_throttle_seconds is not null
     and public.bump_window_counter('enroll:ip:' || p_ip_key, p_ip_throttle_seconds) > p_ip_throttle_max then
    return query select null::uuid, null::text, 'throttled'::text;
    return;
  end if;

  if p_org_throttle_max is not null and p_org_throttle_seconds is not null
     and public.bump_window_counter('enroll:org:' || p_org_id::text, p_org_throttle_seconds) > p_org_throttle_max then
    return query select null::uuid, null::text, 'throttled'::text;
    return;
  end if;

  insert into public.customers (org_id, phone, name)
  values (p_org_id, v_phone, v_name)
  returning id, name into v_id, v_existing_name;

  return query select v_id, v_existing_name, 'created'::text;
end;
$$;

-- create or replace conserva los permisos; se repiten por claridad.
revoke all on function public.bump_window_counter(text, int) from public, anon, authenticated;
revoke all on function public.enroll_customer(uuid, text, text, int, int, int, text, int, int) from public, anon, authenticated;
grant execute on function public.bump_window_counter(text, int) to service_role;
grant execute on function public.enroll_customer(uuid, text, text, int, int, int, text, int, int) to service_role;
