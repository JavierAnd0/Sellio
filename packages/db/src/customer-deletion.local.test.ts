import { randomUUID } from 'node:crypto';

import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { Database } from './types';

/**
 * Integración contra un Supabase LOCAL con la migración
 * 20261204000012_customer_deletion_atomic_enroll.sql aplicada. Se omite si no
 * hay SELLIO_LOCAL_SUPABASE_URL / SELLIO_LOCAL_SERVICE_KEY / SELLIO_LOCAL_ANON_KEY.
 * Crea su propio negocio, tarjetas y usuarios (dueño y cajero) y los borra al final.
 */
const url = process.env.SELLIO_LOCAL_SUPABASE_URL;
const serviceKey = process.env.SELLIO_LOCAL_SERVICE_KEY;
const anonKey = process.env.SELLIO_LOCAL_ANON_KEY;

describe.skipIf(!url || !serviceKey || !anonKey)('delete_customer y enroll_customer con tarjeta (local Supabase)', () => {
  let admin: SupabaseClient<Database>;
  let owner: SupabaseClient<Database>;
  let cashier: SupabaseClient<Database>;
  const orgId = randomUUID();
  const otherOrgId = randomUUID();
  const cardId = randomUUID();
  const otherCardId = randomUUID();
  const users: { id: string; email: string; password: string }[] = [];

  const enroll = (phone: string, extra: Partial<Database['public']['Functions']['enroll_customer']['Args']> = {}) =>
    admin.rpc('enroll_customer', { p_org_id: orgId, p_phone: phone, p_name: 'Cliente', p_max_customers: null, ...extra });

  const aliveCount = async () => {
    const { count } = await admin
      .from('customers')
      .select('id', { count: 'exact', head: true })
      .eq('org_id', orgId)
      .is('deleted_at', null);
    return count;
  };

  async function signedIn(role: 'owner' | 'cashier') {
    const email = `del-${role}-${orgId.slice(0, 8)}@sellio.test`;
    const password = `T-${randomUUID()}`;
    const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    if (error) throw error;
    users.push({ id: data.user.id, email, password });
    const { error: memberError } = await admin
      .from('organization_members')
      .insert({ org_id: orgId, user_id: data.user.id, role, invited_by: null });
    if (memberError) throw memberError;
    const client = createClient<Database>(url!, anonKey!, { auth: { persistSession: false } });
    const { error: signInError } = await client.auth.signInWithPassword({ email, password });
    if (signInError) throw signInError;
    return client;
  }

  beforeAll(async () => {
    admin = createClient<Database>(url!, serviceKey!, { auth: { persistSession: false } });
    for (const [id, slug] of [
      [orgId, `del-${orgId.slice(0, 8)}`],
      [otherOrgId, `del-${otherOrgId.slice(0, 8)}`],
    ] as const) {
      const { error } = await admin.from('organizations').insert({ id, slug, name: 'Delete test', plan: 'free' });
      if (error) throw error;
    }
    const { error: cardError } = await admin.from('cards').insert([
      { id: cardId, org_id: orgId, name: 'Café', points_for_reward: 10, reward_description: 'Un café' },
      { id: otherCardId, org_id: otherOrgId, name: 'Otra', points_for_reward: 10, reward_description: 'Otra' },
    ]);
    if (cardError) throw cardError;
    owner = await signedIn('owner');
    cashier = await signedIn('cashier');
  });

  afterAll(async () => {
    if (!admin) return;
    // El ledger es append-only: el negocio se borra con la vía que lo permite.
    await admin.rpc('delete_organization_for_account', { p_org_id: orgId });
    await admin.rpc('delete_organization_for_account', { p_org_id: otherOrgId });
    for (const u of users) await admin.auth.admin.deleteUser(u.id);
  });

  describe('enroll_customer con p_card_id (R-M4)', () => {
    it('creates the customer and the membership in the same call, and reuses both', async () => {
      const first = await enroll('3005550001', { p_card_id: cardId });
      expect(first.error).toBeNull();
      const row = first.data![0]!;
      expect(row).toMatchObject({ status: 'created', membership_points: 0 });
      expect(row.membership_id).toBeTruthy();
      expect(row.membership_slug).toBeTruthy();

      const again = await enroll('+57 300 555 0001', { p_card_id: cardId });
      expect(again.data![0]).toMatchObject({
        status: 'existing',
        customer_id: row.customer_id,
        membership_id: row.membership_id,
      });
    });

    it('refuses a card of another business without creating anyone', async () => {
      const before = await aliveCount();
      const res = await enroll('3005550002', { p_card_id: otherCardId });
      expect(res.error).not.toBeNull();
      expect(await aliveCount()).toBe(before);
    });
  });

  describe('enroll_customer con p_allow_create = false (Turnstile)', () => {
    it('a new phone gets "verify" and nothing is created nor throttled', async () => {
      const before = await aliveCount();
      const ipKey = `verify-ip-${orgId}`;
      const res = await enroll('3005550003', {
        p_card_id: cardId,
        p_allow_create: false,
        p_ip_key: ipKey,
        p_ip_throttle_max: 1,
        p_ip_throttle_seconds: 3600,
      });
      expect(res.data![0]).toMatchObject({ status: 'verify', customer_id: null, membership_id: null });
      expect(await aliveCount()).toBe(before);
      // El freno por IP no gastó nada: la primera alta verificada pasa.
      const ok = await enroll('3005550003', { p_ip_key: ipKey, p_ip_throttle_max: 1, p_ip_throttle_seconds: 3600 });
      expect(ok.data![0]!.status).toBe('created');
    });

    it('an existing customer passes without the challenge', async () => {
      const res = await enroll('3005550001', { p_card_id: cardId, p_allow_create: false });
      expect(res.data![0]!.status).toBe('existing');
    });

    it('a full business answers "cap" before asking for the challenge', async () => {
      const alive = (await aliveCount())!;
      const res = await enroll('3005550004', { p_allow_create: false, p_max_customers: alive });
      expect(res.data![0]!.status).toBe('cap');
    });
  });

  describe('delete_customer', () => {
    it('a cashier cannot delete: neither through the RPC nor directly', async () => {
      const { data } = await enroll('3005550010', { p_card_id: cardId });
      const id = data![0]!.customer_id!;

      const rpc = await cashier.rpc('delete_customer', { p_customer_id: id });
      expect(rpc.error).not.toBeNull();

      await cashier.from('customers').delete().eq('id', id);
      const { data: still } = await admin.from('customers').select('id').eq('id', id).maybeSingle();
      expect(still?.id).toBe(id);

      // Tampoco puede "borrar" marcando deleted_at.
      await cashier.from('customers').update({ deleted_at: new Date().toISOString() }).eq('id', id);
      const { data: alive } = await admin.from('customers').select('deleted_at').eq('id', id).single();
      expect(alive?.deleted_at).toBeNull();
    });

    it('the owner cannot delete a customer of another business', async () => {
      const { data } = await admin.rpc('enroll_customer', {
        p_org_id: otherOrgId,
        p_phone: '3005550011',
        p_name: null,
        p_max_customers: null,
      });
      const res = await owner.rpc('delete_customer', { p_customer_id: data![0]!.customer_id! });
      expect(res.error).not.toBeNull();
    });

    it('without ledger rows the customer is really deleted (cascade) and frees the slot', async () => {
      const { data } = await enroll('3005550012', { p_card_id: cardId });
      const row = data![0]!;
      const before = (await aliveCount())!;

      const res = await owner.rpc('delete_customer', { p_customer_id: row.customer_id! });
      expect(res.error).toBeNull();
      expect(res.data).toBe('deleted');

      const { data: gone } = await admin.from('customers').select('id').eq('id', row.customer_id!).maybeSingle();
      expect(gone).toBeNull();
      const { data: membership } = await admin.from('memberships').select('id').eq('id', row.membership_id!).maybeSingle();
      expect(membership).toBeNull();
      expect(await aliveCount()).toBe(before - 1);
    });

    it('with ledger rows the customer is anonymized: ledger intact, link dead, slot freed', async () => {
      const { data } = await enroll('3005550013', { p_card_id: cardId, p_name: 'Bot' });
      const row = data![0]!;
      const { error: txError } = await admin.from('point_transactions').insert({
        membership_id: row.membership_id!,
        type: 'earn',
        points: 1,
        source: 'checkin',
        idempotency_key: randomUUID(),
      });
      expect(txError).toBeNull();
      await admin.from('wallet_registrations').insert({ membership_slug: row.membership_slug!, platform: 'google' });

      // Negocio lleno justo con este cliente.
      const full = (await aliveCount())!;
      expect((await enroll('3005550014', { p_max_customers: full })).data![0]!.status).toBe('cap');

      const res = await owner.rpc('delete_customer', { p_customer_id: row.customer_id! });
      expect(res.error).toBeNull();
      expect(res.data).toBe('anonymized');

      const { data: customer } = await admin.from('customers').select('*').eq('id', row.customer_id!).single();
      expect(customer?.deleted_at).not.toBeNull();
      expect(customer?.name).toBeNull();
      expect(customer?.email).toBeNull();
      expect(customer?.phone).not.toContain('3005550013');

      // El ledger sigue ahí, con la misma membresía.
      const { count: txCount } = await admin
        .from('point_transactions')
        .select('id', { count: 'exact', head: true })
        .eq('membership_id', row.membership_id!);
      expect(txCount).toBe(1);

      // El enlace público y los pases de Wallet de ese cliente ya no sirven.
      const { data: membership } = await admin.from('memberships').select('slug').eq('id', row.membership_id!).single();
      expect(membership?.slug).not.toBe(row.membership_slug);
      const { count: regs } = await admin
        .from('wallet_registrations')
        .select('id', { count: 'exact', head: true })
        .eq('membership_slug', row.membership_slug!);
      expect(regs).toBe(0);

      // Cupo liberado: entra un cliente nuevo con el mismo tope.
      expect(await aliveCount()).toBe(full - 1);
      expect((await enroll('3005550014', { p_max_customers: full })).data![0]!.status).toBe('created');

      // El mismo teléfono vuelve como cliente nuevo, sin el historial anterior.
      const back = await enroll('3005550013', { p_card_id: cardId });
      expect(back.data![0]).toMatchObject({ status: 'created', membership_points: 0 });
      expect(back.data![0]!.customer_id).not.toBe(row.customer_id);

      // Los miembros no ven al cliente borrado, y no se puede borrar dos veces.
      const { data: seen } = await owner.from('customers').select('id').eq('id', row.customer_id!);
      expect(seen).toEqual([]);
      const twice = await owner.rpc('delete_customer', { p_customer_id: row.customer_id! });
      expect(twice.error).not.toBeNull();
    });
  });
});
