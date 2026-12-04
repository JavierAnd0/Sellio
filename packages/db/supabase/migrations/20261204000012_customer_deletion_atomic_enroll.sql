-- ============================================================================
-- Sellio — Borrar clientes y alta atómica con tarjeta
-- ============================================================================
-- 1. customers.deleted_at: un cliente con movimientos en el ledger no se puede
--    borrar (point_transactions es append-only), así que se anonimiza: sin
--    nombre, correo ni teléfono, y fuera de todo conteo (incluido el tope del
--    plan). Sus membresías cambian de slug: el enlace público y los pases de
--    Wallet de ese cliente dejan de funcionar.
-- 2. RLS: los miembros no ven clientes borrados, nadie marca deleted_at por
--    PostgREST, y borrar directo queda solo para dueño/admin (antes, cualquier
--    miembro, incluido el cajero).
-- 3. delete_customer(): la vía del panel y la app. Dueño o admin del negocio.
--    Sin movimientos en el ledger: borra de verdad (cascada). Con movimientos:
--    anonimiza. Toma el mismo lock por negocio que enroll_customer, así una
--    baja y un alta simultáneas cuentan bien el tope.
-- 4. enroll_customer():
--    - ignora clientes borrados (al buscar y al contar el tope);
--    - p_card_id: crea (o encuentra) la membresía en la misma transacción que
--      el cliente. Una importación ya no deja clientes sin tarjeta (R-M4);
--    - p_allow_create = false: si el teléfono no es de un cliente, no lo crea y
--      responde 'verify'. El check-in público lo usa para pedir el reto
--      anti-bots (Turnstile) solo a clientes nuevos.
-- ============================================================================

-- ── 1. deleted_at ───────────────────────────────────────────────────────────
alter table public.customers add column if not exists deleted_at timestamptz;

-- El tope cuenta solo clientes vivos.
create index if not exists customers_org_alive_idx
  on public.customers (org_id) where deleted_at is null;

-- ── 2. RLS ──────────────────────────────────────────────────────────────────
drop policy if exists "org members see customers" on public.customers;
create policy "org members see customers"
  on public.customers for select
  using (deleted_at is null and public.is_org_member(org_id, auth.uid()));

drop policy if exists "org members update customers" on public.customers;
create policy "org members update customers"
  on public.customers for update
  using (deleted_at is null and public.is_org_member(org_id, auth.uid()))
  with check (deleted_at is null and public.is_org_member(org_id, auth.uid()));

drop policy if exists "org members delete customers" on public.customers;
drop policy if exists "org admins delete customers" on public.customers;
create policy "org admins delete customers"
  on public.customers for delete
  using (public.org_role_of(org_id, auth.uid()) in ('owner', 'admin'));

-- ── 3. delete_customer ──────────────────────────────────────────────────────
-- 'deleted' (borrado de verdad) o 'anonymized' (tenía movimientos).
create or replace function public.delete_customer(p_customer_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_org_id uuid;
  v_slugs text[];
begin
  select org_id into v_org_id
  from public.customers
  where id = p_customer_id and deleted_at is null;

  -- Mismo mensaje si no existe o no es de su negocio: no se revela nada.
  if v_org_id is null
     or coalesce(public.org_role_of(v_org_id, auth.uid())::text, '') not in ('owner', 'admin') then
    raise exception 'customer not found or not allowed' using errcode = '42501';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('enroll_customer:' || v_org_id::text, 0));

  select coalesce(array_agg(m.slug), '{}') into v_slugs
  from public.memberships m
  where m.customer_id = p_customer_id;

  -- Pases de Wallet registrados: se olvidan (la tabla guarda el slug, sin FK).
  delete from public.wallet_registrations where membership_slug = any(v_slugs);

  if not exists (
    select 1 from public.point_transactions t
    join public.memberships m on m.id = t.membership_id
    where m.customer_id = p_customer_id
  ) then
    delete from public.customers where id = p_customer_id;
    return 'deleted';
  end if;

  -- Con historial: el ledger queda intacto y el cliente, anónimo.
  delete from public.qr_nonces q
  using public.memberships m
  where q.membership_id = m.id and m.customer_id = p_customer_id;

  update public.memberships
  set slug = 'x' || replace(id::text, '-', '')
  where customer_id = p_customer_id;

  update public.customers
  set deleted_at = now(),
      phone = 'deleted:' || id::text,
      name = null,
      email = null
  where id = p_customer_id;

  return 'anonymized';
end;
$$;

revoke all on function public.delete_customer(uuid) from public, anon;
grant execute on function public.delete_customer(uuid) to authenticated, service_role;

-- ── 4. enroll_customer ──────────────────────────────────────────────────────
-- Cambia el tipo de retorno: hay que borrar la versión anterior.
drop function if exists public.enroll_customer(uuid, text, text, int, int, int, text, int, int);

-- status: 'existing' (ya estaba: nunca se frena), 'created', 'cap' (tope del
-- plan), 'throttled' (freno de inscripciones nuevas) o 'verify' (cliente nuevo
-- y p_allow_create = false: hay que pasar el reto anti-bots primero).
-- Con p_card_id, membership_* trae la membresía de esa tarjeta (creada si no
-- existía) en 'existing' y 'created'.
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
  p_allow_create boolean default true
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

    insert into public.customers (org_id, phone, name)
    values (p_org_id, v_phone, v_name)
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
revoke all on function public.enroll_customer(uuid, text, text, int, int, int, text, int, int, uuid, boolean)
  from public, anon, authenticated;
grant execute on function public.enroll_customer(uuid, text, text, int, int, int, text, int, int, uuid, boolean)
  to service_role;
