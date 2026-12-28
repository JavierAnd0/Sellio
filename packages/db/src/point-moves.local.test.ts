import { randomUUID } from 'node:crypto';

import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import {
  DuplicatePointTransactionError,
  InsufficientPointsError,
  SupabaseMembershipRepository,
} from './repositories/membership.repository';
import type { Database } from './types';

// El repositorio importa el cliente de sesión (next/headers); aquí siempre se pasa el de servicio.
vi.mock('./server', () => ({ createClient: vi.fn() }));

/**
 * Integración contra un Supabase LOCAL con la migración
 * 20261228000001_atomic_point_moves.sql aplicada. Se omite si no hay
 * SELLIO_LOCAL_SUPABASE_URL / SELLIO_LOCAL_SERVICE_KEY / SELLIO_LOCAL_ANON_KEY.
 * Crea su propio negocio y lo borra al final.
 */
const url = process.env.SELLIO_LOCAL_SUPABASE_URL;
const serviceKey = process.env.SELLIO_LOCAL_SERVICE_KEY;
const anonKey = process.env.SELLIO_LOCAL_ANON_KEY;

const ROUNDS = 10;

describe.skipIf(!url || !serviceKey || !anonKey)('mover puntos a la vez (local Supabase)', () => {
  let admin: SupabaseClient<Database>;
  const repo = new SupabaseMembershipRepository();
  const orgId = randomUUID();
  let cardId = '';

  beforeAll(async () => {
    admin = createClient<Database>(url!, serviceKey!, { auth: { persistSession: false } });
    const { error: orgError } = await admin
      .from('organizations')
      .insert({ id: orgId, slug: `moves-${orgId.slice(0, 8)}`, name: 'Moves test', plan: 'free' });
    if (orgError) throw orgError;
    const { data: card, error: cardError } = await admin
      .from('cards')
      .insert({ org_id: orgId, name: 'Café', points_for_reward: 10, reward_description: 'Café gratis' })
      .select('id')
      .single();
    if (cardError) throw cardError;
    cardId = card.id;
  });

  afterAll(async () => {
    // El ledger es append-only: el negocio se borra con la vía que lo permite.
    await admin?.rpc('delete_organization_for_account', { p_org_id: orgId });
  });

  /** Cliente nuevo con `points` de saldo; sin pasar por el ledger, para poder partir de un saldo negativo. */
  async function member(points: number): Promise<string> {
    const { data: customer, error } = await admin
      .from('customers')
      .insert({ org_id: orgId, phone: `+57${Math.floor(3e9 + Math.random() * 1e9)}` })
      .select('id')
      .single();
    if (error) throw error;
    const { data, error: membershipError } = await admin
      .from('memberships')
      .insert({ card_id: cardId, customer_id: customer.id, points })
      .select('id')
      .single();
    if (membershipError) throw membershipError;
    return data.id;
  }

  const balance = async (id: string) =>
    (await admin.from('memberships').select('points').eq('id', id).single()).data?.points;

  const redeem = (id: string, idempotencyKey = `redeem:${randomUUID()}`) =>
    repo.recordPointTransaction(id, { type: 'redeem', points: -10, source: 'manual', idempotencyKey }, admin);

  const checkIn = (id: string, created_at?: string) =>
    admin.from('point_transactions').insert({
      membership_id: id,
      type: 'earn',
      points: 1,
      source: 'checkin',
      idempotency_key: randomUUID(),
      created_at,
    });

  it('dos cajas canjean el mismo saldo: solo una lo logra', async () => {
    for (let i = 0; i < ROUNDS; i++) {
      const id = await member(10);
      const results = await Promise.allSettled([redeem(id), redeem(id)]);
      const lost = results.filter((r) => r.status === 'rejected');
      expect(lost).toHaveLength(1);
      expect(lost[0]!.reason).toBeInstanceOf(InsufficientPointsError);
      expect(lost[0]!.reason.currentPoints).toBe(0);
      expect(await balance(id)).toBe(0);
    }
  });

  it('dos check-ins simultáneos suman una sola vez', async () => {
    for (let i = 0; i < ROUNDS; i++) {
      const id = await member(0);
      const results = await Promise.all([checkIn(id), checkIn(id)]);
      expect(results.map((r) => (r.error ? r.error.code || r.error.message : 'ok')).sort()).toEqual(['SL002', 'ok']);
      expect(await balance(id)).toBe(1);
    }
  });

  it('pasados 30 minutos se puede volver a hacer check-in', async () => {
    const id = await member(0);
    expect((await checkIn(id, new Date(Date.now() - 31 * 60_000).toISOString())).error).toBeNull();
    expect((await checkIn(id)).error).toBeNull();
    expect(await balance(id)).toBe(2);
  });

  it('el mismo canje enviado dos veces (a la vez o después) es un duplicado, no falta de saldo', async () => {
    for (let i = 0; i < ROUNDS; i++) {
      const id = await member(10);
      const key = `redeem:${randomUUID()}`;
      const results = await Promise.allSettled([redeem(id, key), redeem(id, key)]);
      const repeated = results.filter((r) => r.status === 'rejected');
      expect(repeated).toHaveLength(1);
      expect(repeated[0]!.reason).toBeInstanceOf(DuplicatePointTransactionError);
      await expect(redeem(id, key)).rejects.toBeInstanceOf(DuplicatePointTransactionError);
      expect(await balance(id)).toBe(0);
    }
  });

  it('deshacer un canje devuelve los puntos; deshacer una suma ya gastada no', async () => {
    const id = await member(10);
    await redeem(id);
    const undo = (points: number) => repo.recordPointTransaction(id, { type: 'adjust', points, source: 'manual' }, admin);
    await expect(undo(-1)).rejects.toBeInstanceOf(InsufficientPointsError);
    expect((await undo(10)).newPoints).toBe(10);
    expect((await undo(-1)).newPoints).toBe(9);
  });

  it('un saldo que ya era negativo puede sumar, pero no canjear', async () => {
    const id = await member(-10);
    expect((await checkIn(id)).error).toBeNull();
    const { newPoints } = await repo.recordPointTransaction(id, { type: 'earn', points: 2, source: 'manual' }, admin);
    expect(newPoints).toBe(-7);
    await expect(redeem(id)).rejects.toMatchObject({ currentPoints: -7 });
    expect(await balance(id)).toBe(-7);
  });
});
