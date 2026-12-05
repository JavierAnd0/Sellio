import { randomUUID } from 'node:crypto';

import {
  CHECKIN_NEW_CUSTOMER_THROTTLE,
  checkInOrgThrottle,
  maxCustomersForEnrollment,
  type PlanId,
} from '@sellio/domain';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { Database } from './types';

/**
 * Integración contra un Supabase LOCAL con la migración
 * 20261204000010_customer_enrollment.sql a 20261205000001 aplicadas. Se omite si no hay
 * SELLIO_LOCAL_SUPABASE_URL / SELLIO_LOCAL_SERVICE_KEY / SELLIO_LOCAL_ANON_KEY.
 * Crea su propio negocio y usuario y los borra al final.
 */
const url = process.env.SELLIO_LOCAL_SUPABASE_URL;
const serviceKey = process.env.SELLIO_LOCAL_SERVICE_KEY;
const anonKey = process.env.SELLIO_LOCAL_ANON_KEY;

describe.skipIf(!url || !serviceKey || !anonKey)('enroll_customer (local Supabase)', () => {
  let admin: SupabaseClient<Database>;
  const orgId = randomUUID();
  const email = `enroll-${orgId.slice(0, 8)}@sellio.test`;
  const password = `T-${randomUUID()}`;
  let userId = '';
  const max = maxCustomersForEnrollment('free'); // 59

  // rate_limits no está en los tipos generados (solo service_role la usa).
  const rateLimits = () => (admin as unknown as SupabaseClient).from('rate_limits');

  const enroll = (phone: string, extra: Partial<Database['public']['Functions']['enroll_customer']['Args']> = {}) =>
    admin.rpc('enroll_customer', { p_org_id: orgId, p_phone: phone, p_name: 'Cliente', p_max_customers: max, ...extra });

  beforeAll(async () => {
    admin = createClient<Database>(url!, serviceKey!, { auth: { persistSession: false } });
    const { data: user, error: userError } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    if (userError) throw userError;
    userId = user.user.id;
    const { error: orgError } = await admin
      .from('organizations')
      .insert({ id: orgId, slug: `enroll-${orgId.slice(0, 8)}`, name: 'Enroll test', plan: 'free' });
    if (orgError) throw orgError;
    const { error: memberError } = await admin
      .from('organization_members')
      .insert({ org_id: orgId, user_id: userId, role: 'owner', invited_by: null });
    if (memberError) throw memberError;
  });

  afterAll(async () => {
    if (!admin) return;
    await rateLimits().delete().like('key', `enroll:%${orgId}%`);
    await admin.from('organizations').delete().eq('id', orgId);
    if (userId) await admin.auth.admin.deleteUser(userId);
  });

  it('an imported "300 123 4567" checks in as "3001234567" at 59/60 and is not capped', async () => {
    const first = await enroll('300 123 4567', { p_max_customers: 50 });
    expect(first.data?.[0]).toMatchObject({ status: 'created' });

    // Llena el negocio hasta 59 clientes.
    const rows = Array.from({ length: 58 }, (_, i) => ({ org_id: orgId, phone: `+5731000${String(i).padStart(5, '0')}`, name: `C${i}` }));
    const { error } = await admin.from('customers').insert(rows);
    expect(error).toBeNull();

    const again = await enroll('3001234567');
    expect(again.error).toBeNull();
    expect(again.data?.[0]).toMatchObject({ status: 'existing', customer_id: first.data?.[0]?.customer_id });

    const newcomer = await enroll('3209999999');
    expect(newcomer.data?.[0]).toMatchObject({ status: 'cap', customer_id: null });

    const { count } = await admin.from('customers').select('id', { count: 'exact', head: true }).eq('org_id', orgId);
    expect(count).toBe(59);
  });

  it('finds a legacy row that could not be normalized (collision) without merging it', async () => {
    // Dos filas viejas que normalizan igual: el backfill las deja tal cual.
    await admin.from('customers').delete().eq('org_id', orgId);
    const { error } = await admin.from('customers').insert([
      { org_id: orgId, phone: '311 222 3344', name: 'Vieja A' },
      { org_id: orgId, phone: '311-222-3344', name: 'Vieja B' },
    ]);
    expect(error).toBeNull();
    const res = await enroll('+57 311 222 3344');
    expect(res.data?.[0]).toMatchObject({ status: 'existing', customer_name: 'Vieja A' });
    const { count } = await admin.from('customers').select('id', { count: 'exact', head: true }).eq('org_id', orgId);
    expect(count).toBe(2);
  });

  it('serializes concurrent sign-ups: never more than the cap', async () => {
    await admin.from('customers').delete().eq('org_id', orgId);
    const rows = Array.from({ length: 55 }, (_, i) => ({ org_id: orgId, phone: `+5731100${String(i).padStart(5, '0')}` }));
    await admin.from('customers').insert(rows);
    const results = await Promise.all(
      Array.from({ length: 12 }, (_, i) => enroll(`+5731200${String(i).padStart(5, '0')}`)),
    );
    const statuses = results.map((r) => r.data?.[0]?.status);
    expect(statuses.filter((s) => s === 'created')).toHaveLength(4);
    expect(statuses.filter((s) => s === 'cap')).toHaveLength(8);
    const { count } = await admin.from('customers').select('id', { count: 'exact', head: true }).eq('org_id', orgId);
    expect(count).toBe(59);
  });

  it('throttles new sign-ups per org but never existing customers', async () => {
    await admin.from('customers').delete().eq('org_id', orgId);
    const throttle = { p_max_customers: null, p_org_throttle_max: 2, p_org_throttle_seconds: 3600 };
    const a = await enroll('+573130000001', throttle);
    const b = await enroll('+573130000002', throttle);
    const c = await enroll('+573130000003', throttle);
    expect([a, b, c].map((r) => r.data?.[0]?.status)).toEqual(['created', 'created', 'throttled']);
    const existing = await enroll('+573130000001', throttle);
    expect(existing.data?.[0]?.status).toBe('existing');
  });

  /** Los mismos argumentos de tope y frenos que arma el check-in público para `plan`. */
  const checkInLimits = (plan: PlanId, ipKey: string) => {
    const perOrg = checkInOrgThrottle(plan);
    const { perIp } = CHECKIN_NEW_CUSTOMER_THROTTLE;
    return {
      p_max_customers: maxCustomersForEnrollment(plan),
      p_org_throttle_max: perOrg?.max ?? null,
      p_org_throttle_seconds: perOrg?.windowSeconds ?? null,
      p_ip_key: ipKey,
      p_ip_throttle_max: perIp.max,
      p_ip_throttle_seconds: perIp.windowSeconds,
    };
  };

  it('an Elite business takes more than the per-org throttle of new customers from different IPs', async () => {
    await admin.from('customers').delete().eq('org_id', orgId);
    const n = CHECKIN_NEW_CUSTOMER_THROTTLE.perOrg.max + 5;
    const statuses: (string | undefined)[] = [];
    for (let i = 0; i < n; i++) {
      const r = await enroll(`+5731400${String(i).padStart(5, '0')}`, checkInLimits('elite', `elite-ip-${orgId}-${i}`));
      statuses.push(r.data?.[0]?.status);
    }
    expect(statuses.every((s) => s === 'created')).toBe(true);
    // Un plan con tope sí se frena en el mismo número.
    const freeLimits = checkInLimits('free', `free-ip-${orgId}`);
    expect(freeLimits.p_org_throttle_max).toBe(CHECKIN_NEW_CUSTOMER_THROTTLE.perOrg.max);
  });

  it('a sign-up rejected by the IP throttle does not use up the per-org throttle', async () => {
    await admin.from('customers').delete().eq('org_id', orgId);
    // El test de freno por negocio ya gastó el contador de este negocio en la ventana.
    await rateLimits().delete().eq('key', `enroll:org:${orgId}`);
    const limits = (ip: string) => ({
      p_max_customers: null,
      p_org_throttle_max: 2,
      p_org_throttle_seconds: 3600,
      p_ip_key: `${ip}-${orgId}`,
      p_ip_throttle_max: 1,
      p_ip_throttle_seconds: 3600,
    });
    const run = async (phone: string, ip: string) => (await enroll(phone, limits(ip))).data?.[0]?.status;
    expect(await run('+573150000001', 'ip-x')).toBe('created');
    expect(await run('+573150000002', 'ip-x')).toBe('throttled'); // por IP
    expect(await run('+573150000003', 'ip-y')).toBe('created'); // el negocio aún tiene cupo de freno
    expect(await run('+573150000004', 'ip-z')).toBe('throttled'); // ahora sí, por negocio
  });

  it('stores the data authorization on sign-up, on the first check-in of an imported customer, and never overwrites it', async () => {
    await admin.from('customers').delete().eq('org_id', orgId);
    const consentOf = async (id: string | null | undefined) =>
      (await admin.from('customers').select('data_consent_at, data_consent_version').eq('id', id!).single()).data;

    // Alta nueva con autorización: queda guardada en la misma transacción.
    const created = await enroll('+573160000001', { p_max_customers: null, p_consent_version: 'v1' });
    expect(created.data?.[0]).toMatchObject({ status: 'created' });
    const first = await consentOf(created.data?.[0]?.customer_id);
    expect(first).toMatchObject({ data_consent_version: 'v1' });
    expect(first?.data_consent_at).not.toBeNull();

    // Otro check-in, con otra versión: la prueba original no cambia.
    await enroll('+573160000001', { p_max_customers: null, p_consent_version: 'v2' });
    expect(await consentOf(created.data?.[0]?.customer_id)).toEqual(first);

    // Cliente importado por el negocio (sin autorización): la guarda su primer check-in.
    const { data: imported } = await admin
      .from('customers')
      .insert({ org_id: orgId, phone: '+573160000002', name: 'Importado' })
      .select('id')
      .single();
    expect(await consentOf(imported?.id)).toEqual({ data_consent_at: null, data_consent_version: null });
    const checkIn = await enroll('+573160000002', { p_max_customers: null, p_consent_version: 'v2' });
    expect(checkIn.data?.[0]).toMatchObject({ status: 'existing', customer_id: imported?.id });
    expect(await consentOf(imported?.id)).toMatchObject({ data_consent_version: 'v2' });

    // Sin versión (p. ej. la importación): no se inventa una autorización.
    const noConsent = await enroll('+573160000003', { p_max_customers: null });
    expect(await consentOf(noConsent.data?.[0]?.customer_id)).toEqual({ data_consent_at: null, data_consent_version: null });

    // Fecha y versión van juntas.
    const half = await admin.from('customers').update({ data_consent_at: new Date().toISOString() }).eq('id', noConsent.data![0]!.customer_id!);
    expect(half.error).not.toBeNull();
  });

  it('members cannot insert customers directly through PostgREST, and cannot call the RPC', async () => {
    const member = createClient<Database>(url!, anonKey!, { auth: { persistSession: false } });
    const { error: signInError } = await member.auth.signInWithPassword({ email, password });
    expect(signInError).toBeNull();

    const insert = await member.from('customers').insert({ org_id: orgId, phone: '+573140000000' });
    expect(insert.error).not.toBeNull();

    const rpc = await member.rpc('enroll_customer', { p_org_id: orgId, p_phone: '+573140000001', p_name: null, p_max_customers: null });
    expect(rpc.error).not.toBeNull();

    // Siguen pudiendo ver y editar a sus clientes.
    const { data: seen } = await member.from('customers').select('id').eq('org_id', orgId).limit(1);
    expect(seen?.length).toBe(1);
  });
});
