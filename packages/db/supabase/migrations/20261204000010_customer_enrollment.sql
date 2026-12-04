-- ============================================================================
-- Sellio — Alta de clientes con tope del plan, teléfono normalizado y freno
-- ============================================================================
-- 1. normalize_phone(): la misma regla que normalizePhone() de @sellio/domain
--    (packages/domain/src/phone/normalize.ts). Hay un test de paridad.
-- 2. Backfill de customers.phone a la forma normalizada. Si al normalizar dos
--    filas del mismo negocio quedarían con el mismo teléfono, NO se tocan (ni
--    se borran ni se fusionan): la búsqueda las encuentra igual porque compara
--    normalize_phone(phone).
-- 3. Los miembros de la org ya no pueden INSERTAR clientes por PostgREST (la
--    política era FOR ALL y saltaba el tope del plan). Siguen pudiendo ver,
--    editar y borrar.
-- 4. enroll_customer(): única vía para crear clientes. Solo service_role.
--    Toma un lock por negocio, busca por teléfono normalizado, y solo si el
--    cliente es nuevo aplica el tope (que pasa el servidor desde
--    @sellio/domain; aquí no se repiten números) y los frenos opcionales.
--    Con el lock, inscripciones simultáneas del mismo negocio se serializan:
--    el tope es exacto, sin exceso por concurrencia.

-- ── 1. normalize_phone ──────────────────────────────────────────────────────
create or replace function public.normalize_phone(p text)
returns text
language sql
immutable
parallel safe
set search_path = public
as $$
  select case
    when btrim(coalesce(p, '')) like '+%' then '+' || d
    when length(d) = 10 and left(d, 1) = '3' then '+57' || d
    when length(d) = 12 and left(d, 3) = '573' then '+' || d
    else d
  end
  from (select regexp_replace(coalesce(p, ''), '[^0-9]', '', 'g') as d) x
$$;

-- Búsqueda por teléfono normalizado (incluye filas viejas que no se pudieron normalizar).
create index if not exists customers_org_normalized_phone_idx
  on public.customers (org_id, public.normalize_phone(phone));

-- ── 2. Backfill sin fusionar ────────────────────────────────────────────────
with normalized as (
  select id, org_id, public.normalize_phone(phone) as n
  from public.customers
),
collisions as (
  select org_id, n from normalized group by org_id, n having count(*) > 1
)
update public.customers c
set phone = nm.n
from normalized nm
where c.id = nm.id
  and c.phone <> nm.n
  and nm.n <> ''
  and not exists (select 1 from collisions k where k.org_id = nm.org_id and k.n = nm.n);

-- ── 3. RLS: sin INSERT directo ──────────────────────────────────────────────
drop policy if exists "org members manage customers" on public.customers;

create policy "org members update customers"
  on public.customers for update
  using (public.is_org_member(org_id, auth.uid()))
  with check (public.is_org_member(org_id, auth.uid()));

create policy "org members delete customers"
  on public.customers for delete
  using (public.is_org_member(org_id, auth.uid()));

-- ── 4. enroll_customer ──────────────────────────────────────────────────────
-- Suma un golpe a un contador de ventana fija en rate_limits y devuelve el total.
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
  insert into public.rate_limits (key, window_start, count)
  values (p_key, v_window, 1)
  on conflict (key, window_start) do update set count = public.rate_limits.count + 1
  returning count into v_count;
  return v_count;
end;
$$;

-- status: 'existing' (ya estaba: nunca se frena), 'created', 'cap' (tope del
-- plan) o 'throttled' (freno de inscripciones nuevas).
create or replace function public.enroll_customer(
  p_org_id uuid,
  p_phone text,
  p_name text,
  p_max_customers int,          -- clientes que puede llegar a tener tras el alta; null = sin tope
  p_org_throttle_max int default null,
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

  if p_org_throttle_max is not null and p_org_throttle_seconds is not null
     and public.bump_window_counter('enroll:org:' || p_org_id::text, p_org_throttle_seconds) > p_org_throttle_max then
    return query select null::uuid, null::text, 'throttled'::text;
    return;
  end if;

  if p_ip_key is not null and p_ip_throttle_max is not null and p_ip_throttle_seconds is not null
     and public.bump_window_counter('enroll:ip:' || p_ip_key, p_ip_throttle_seconds) > p_ip_throttle_max then
    return query select null::uuid, null::text, 'throttled'::text;
    return;
  end if;

  insert into public.customers (org_id, phone, name)
  values (p_org_id, v_phone, v_name)
  returning id, name into v_id, v_existing_name;

  return query select v_id, v_existing_name, 'created'::text;
end;
$$;

-- Solo el servidor (service_role): el tope y los frenos los decide la app.
revoke all on function public.bump_window_counter(text, int) from public, anon, authenticated;
revoke all on function public.enroll_customer(uuid, text, text, int, int, int, text, int, int) from public, anon, authenticated;
grant execute on function public.bump_window_counter(text, int) to service_role;
grant execute on function public.enroll_customer(uuid, text, text, int, int, int, text, int, int) to service_role;
