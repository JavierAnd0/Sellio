-- ============================================================================
-- Sellio — Prueba de la autorización de datos del cliente
-- ============================================================================
-- El Decreto 1377 de 2013 (art. 7 y 8, compilado en el Decreto 1074 de 2015)
-- pide conservar la prueba de la autorización del titular. El cliente la da en
-- el check-in público, al marcar la casilla de la Ley 1581 de 2012.
--
-- 1. customers.data_consent_at / data_consent_version: cuándo autorizó y qué
--    versión del texto aceptó. Un cliente es por negocio (org_id, phone), así
--    que la prueba queda por cliente y comercio. Las dos van juntas o ninguna.
--    Un cliente anonimizado conserva la prueba: ya no tiene datos personales.
-- 2. enroll_customer(p_consent_version): guarda la autorización en la misma
--    transacción del alta. Si el cliente ya existía sin autorización (importado
--    por el negocio), la guarda en su primer check-in. Nunca la sobrescribe.
-- ============================================================================

-- ── 1. Columnas ─────────────────────────────────────────────────────────────
alter table public.customers
  add column if not exists data_consent_at timestamptz,
  add column if not exists data_consent_version text;

alter table public.customers drop constraint if exists customers_data_consent_pair;
alter table public.customers
  add constraint customers_data_consent_pair
  check ((data_consent_at is null) = (data_consent_version is null));

comment on column public.customers.data_consent_at is
  'Cuándo autorizó el cliente el tratamiento de sus datos en este negocio (Ley 1581 de 2012).';
comment on column public.customers.data_consent_version is
  'Versión del texto de autorización que aceptó.';

-- ── 2. enroll_customer ──────────────────────────────────────────────────────
-- Cambia la firma: hay que borrar la versión anterior.
drop function if exists public.enroll_customer(uuid, text, text, int, int, int, text, int, int, uuid, boolean);

create or replace function public.enroll_customer(
  p_org_id uuid,
  p_phone text,
  p_name text,
  p_max_customers int,          -- clientes que puede llegar a tener tras el alta; null = sin tope
  p_org_throttle_max int default null,     -- null = sin freno por negocio (planes sin tope)
  p_org_throttle_seconds int default null,
  p_ip_key text default null,
  p_ip_throttle_max int default null,
  p_ip_throttle_seconds int default null,
  p_card_id uuid default null,
  p_allow_create boolean default true,
  p_consent_version text default null      -- versión del texto de autorización aceptado; null = sin autorización
)
returns table (
  customer_id uuid,
  customer_name text,
  status text,
  membership_id uuid,
  membership_slug text,
  membership_points int
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_phone text := public.normalize_phone(p_phone);
  v_name text := nullif(btrim(coalesce(p_name, '')), '');
  v_id uuid;
  v_existing_name text;
  v_status text;
  v_count int;
  v_m_id uuid;
  v_m_slug text;
  v_m_points int;
  v_consent_version text := nullif(btrim(coalesce(p_consent_version, '')), '');
begin
  if v_phone = '' then
    raise exception 'invalid phone' using errcode = '22023';
  end if;

  if p_card_id is not null and not exists (
    select 1 from public.cards where id = p_card_id and org_id = p_org_id
  ) then
    raise exception 'card not in org' using errcode = '22023';
  end if;

  -- Serializa las altas y bajas del negocio: buscar, contar e insertar es atómico.
  perform pg_advisory_xact_lock(hashtextextended('enroll_customer:' || p_org_id::text, 0));

  select c.id, c.name into v_id, v_existing_name
  from public.customers c
  where c.org_id = p_org_id
    and c.deleted_at is null
    and (c.phone = v_phone or public.normalize_phone(c.phone) = v_phone)
  order by (c.phone = v_phone) desc, c.created_at asc
  limit 1;

  if v_id is not null then
    -- Ya inscrito: nunca se frena. Solo completa el nombre si no tenía.
    if v_existing_name is null and v_name is not null then
      update public.customers set name = v_name where id = v_id;
      v_existing_name := v_name;
    end if;
    -- Primera autorización en este negocio (p. ej. un cliente importado):
    -- se guarda una vez y nunca se sobrescribe.
    if v_consent_version is not null then
      update public.customers
      set data_consent_at = now(), data_consent_version = v_consent_version
      where id = v_id and data_consent_at is null;
    end if;
    v_status := 'existing';
  else
    if p_max_customers is not null then
      select count(*) into v_count
      from public.customers
      where org_id = p_org_id and deleted_at is null;
      if v_count + 1 > p_max_customers then
        return query select null::uuid, null::text, 'cap'::text, null::uuid, null::text, null::int;
        return;
      end if;
    end if;

    -- Cliente nuevo sin reto anti-bots aprobado: no se crea ni gasta frenos.
    if not coalesce(p_allow_create, true) then
      return query select null::uuid, null::text, 'verify'::text, null::uuid, null::text, null::int;
      return;
    end if;

    -- Por IP primero: un rechazo por IP no gasta el cupo del freno del negocio.
    if p_ip_key is not null and p_ip_throttle_max is not null and p_ip_throttle_seconds is not null
       and public.bump_window_counter('enroll:ip:' || p_ip_key, p_ip_throttle_seconds) > p_ip_throttle_max then
      return query select null::uuid, null::text, 'throttled'::text, null::uuid, null::text, null::int;
      return;
    end if;

    if p_org_throttle_max is not null and p_org_throttle_seconds is not null
       and public.bump_window_counter('enroll:org:' || p_org_id::text, p_org_throttle_seconds) > p_org_throttle_max then
      return query select null::uuid, null::text, 'throttled'::text, null::uuid, null::text, null::int;
      return;
    end if;

    insert into public.customers (org_id, phone, name, data_consent_at, data_consent_version)
    values (
      p_org_id, v_phone, v_name,
      case when v_consent_version is not null then now() end,
      v_consent_version
    )
    returning id, name into v_id, v_existing_name;
    v_status := 'created';
  end if;

  if p_card_id is not null then
    insert into public.memberships (card_id, customer_id)
    values (p_card_id, v_id)
    -- Por nombre: customer_id también es columna de salida de la función.
    on conflict on constraint memberships_card_id_customer_id_key do nothing;

    select m.id, m.slug, m.points into v_m_id, v_m_slug, v_m_points
    from public.memberships m
    where m.card_id = p_card_id and m.customer_id = v_id;
  end if;

  return query select v_id, v_existing_name, v_status, v_m_id, v_m_slug, v_m_points;
end;
$$;

-- Solo el servidor (service_role): el tope y los frenos los decide la app.
revoke all on function public.enroll_customer(uuid, text, text, int, int, int, text, int, int, uuid, boolean, text)
  from public, anon, authenticated;
grant execute on function public.enroll_customer(uuid, text, text, int, int, int, text, int, int, uuid, boolean, text)
  to service_role;
