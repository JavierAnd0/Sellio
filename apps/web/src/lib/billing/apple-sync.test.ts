import type { AppleTx } from '@sellio/payments/apple';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { applyAppleTransaction, decideApplePlan } from './apple-sync';

const NOW = new Date('2026-12-03T12:00:00Z');
const FUTURE = new Date('2027-01-03T12:00:00Z');
const PAST = new Date('2026-12-01T12:00:00Z');
const ORG = 'b2f4d8a0-5e6c-4b7a-8c1d-3a9e0f12c345';

function tx(overrides: Partial<AppleTx> = {}): AppleTx {
  return {
    originalTransactionId: '2000000111',
    transactionId: '2000000999',
    productId: 'co.sellio.app.elite.monthly',
    appAccountToken: ORG,
    purchaseDate: NOW,
    expiresDate: FUTURE,
    revocationDate: null,
    environment: 'Sandbox',
    ...overrides,
  };
}

// ── Fake admin client: records every write and answers the reads we configure ──
type Row = Record<string, unknown> | null;
interface Write {
  table: string;
  op: 'upsert' | 'update' | 'insert';
  values: Record<string, unknown>;
  options?: unknown;
  filters: [string, unknown][];
}

function fakeDb(opts: { existing?: Row; invoiceError?: { code: string; message: string } | null } = {}) {
  const writes: Write[] = [];
  const from = vi.fn((table: string) => {
    let write: Write | null = null;
    const filters: [string, unknown][] = [];
    const result = () => {
      if (table === 'subscriptions' && write?.op === 'upsert') return { data: { id: 'sub_1' }, error: null };
      if (table === 'subscriptions') return { data: opts.existing ?? null, error: null };
      if (table === 'invoices') return { data: null, error: opts.invoiceError ?? null };
      return { data: null, error: null };
    };
    const api: Record<string, unknown> = {
      select: vi.fn(() => api),
      eq: vi.fn((col: string, val: unknown) => {
        filters.push([col, val]);
        return api;
      }),
      upsert: vi.fn((values: Record<string, unknown>, options: unknown) => {
        write = { table, op: 'upsert', values, options, filters };
        writes.push(write);
        return api;
      }),
      update: vi.fn((values: Record<string, unknown>) => {
        write = { table, op: 'update', values, filters };
        writes.push(write);
        return api;
      }),
      insert: vi.fn((values: Record<string, unknown>) => {
        write = { table, op: 'insert', values, filters };
        writes.push(write);
        return api;
      }),
      maybeSingle: vi.fn(async () => result()),
      single: vi.fn(async () => result()),
      then: (resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) =>
        Promise.resolve(result()).then(resolve, reject),
    };
    return api;
  });
  return { db: { from } as never, writes };
}

function write(writes: Write[], table: string) {
  return writes.find((w) => w.table === table);
}

describe('decideApplePlan', () => {
  it('returns the product plan and active while the period is running', () => {
    expect(decideApplePlan(tx(), NOW)).toEqual({ plan: 'elite', status: 'active' });
    expect(decideApplePlan(tx({ productId: 'co.sellio.app.basic.monthly' }), NOW)).toEqual({
      plan: 'basic',
      status: 'active',
    });
  });

  it('decideApplePlan returns free when revoked', () => {
    expect(decideApplePlan(tx({ revocationDate: PAST }), NOW)).toEqual({ plan: 'free', status: 'canceled' });
  });

  it('decideApplePlan returns free when expiresDate is past', () => {
    expect(decideApplePlan(tx({ expiresDate: PAST }), NOW)).toEqual({ plan: 'free', status: 'canceled' });
    expect(decideApplePlan(tx({ expiresDate: NOW }), NOW)).toEqual({ plan: 'free', status: 'canceled' });
  });

  it('returns free when there is no expiry date or the product is unknown', () => {
    expect(decideApplePlan(tx({ expiresDate: null }), NOW)).toEqual({ plan: 'free', status: 'canceled' });
    expect(decideApplePlan(tx({ productId: 'x' }), NOW)).toEqual({ plan: 'free', status: 'canceled' });
  });
});

describe('applyAppleTransaction', () => {
  beforeEach(() => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  it('activates the plan, upserts the apple subscription and records a 0-amount invoice', async () => {
    const { db, writes } = fakeDb();
    await applyAppleTransaction(db, ORG, tx(), NOW);

    const sub = write(writes, 'subscriptions')!;
    expect(sub.op).toBe('upsert');
    expect(sub.options).toEqual({ onConflict: 'org_id' });
    expect(sub.values).toMatchObject({
      org_id: ORG,
      plan: 'elite',
      status: 'active',
      provider: 'apple',
      provider_subscription_id: '2000000111',
      current_period_start: NOW.toISOString(),
      current_period_end: FUTURE.toISOString(),
      cancel_at_period_end: false,
      provider_latest_transaction_id: '2000000999',
    });

    const org = write(writes, 'organizations')!;
    expect(org.values).toEqual({ plan: 'elite', trial_ends_at: null });
    expect(org.filters).toContainEqual(['id', ORG]);

    const invoice = write(writes, 'invoices')!;
    expect(invoice.values).toMatchObject({
      org_id: ORG,
      subscription_id: 'sub_1',
      amount_cents: 0,
      currency: 'COP',
      status: 'paid',
      provider: 'apple',
      provider_invoice_id: 'apple_2000000999',
      period_start: NOW.toISOString(),
      period_end: FUTURE.toISOString(),
    });
  });

  it('ignores a duplicate invoice (23505) so replays stay idempotent', async () => {
    const { db } = fakeDb({ invoiceError: { code: '23505', message: 'duplicate key' } });
    await expect(applyAppleTransaction(db, ORG, tx(), NOW)).resolves.toBeUndefined();
  });

  it('throws on any other invoice error so the caller can retry', async () => {
    const { db } = fakeDb({ invoiceError: { code: '500', message: 'db down' } });
    await expect(applyAppleTransaction(db, ORG, tx(), NOW)).rejects.toThrow('db down');
  });

  it('downgrades to free and cancels on a refund/revocation, without an invoice', async () => {
    const { db, writes } = fakeDb({
      existing: { provider: 'apple', provider_subscription_id: '2000000111', status: 'active', current_period_end: FUTURE.toISOString() },
    });
    await applyAppleTransaction(db, ORG, tx({ revocationDate: PAST }), NOW);

    expect(write(writes, 'subscriptions')!.values).toMatchObject({ status: 'canceled', provider: 'apple' });
    expect(write(writes, 'organizations')!.values).toEqual({ plan: 'free' });
    expect(write(writes, 'invoices')).toBeUndefined();
  });

  it('forces free/canceled for the expired event', async () => {
    const { db, writes } = fakeDb({
      existing: { provider: 'apple', provider_subscription_id: '2000000111', status: 'active', current_period_end: FUTURE.toISOString() },
    });
    await applyAppleTransaction(db, ORG, tx(), NOW, { event: 'expired' });
    expect(write(writes, 'subscriptions')!.values).toMatchObject({ status: 'canceled' });
    expect(write(writes, 'organizations')!.values).toEqual({ plan: 'free' });
  });

  it('marks past_due and keeps the plan during the billing grace period', async () => {
    const { db, writes } = fakeDb({
      existing: { provider: 'apple', provider_subscription_id: '2000000111', status: 'active', current_period_end: PAST.toISOString() },
    });
    await applyAppleTransaction(db, ORG, tx({ expiresDate: PAST }), NOW, { event: 'grace_period' });

    expect(write(writes, 'subscriptions')!.values).toMatchObject({ status: 'past_due', plan: 'elite' });
    expect(write(writes, 'organizations')).toBeUndefined();
    expect(write(writes, 'invoices')).toBeUndefined();
  });

  it('marks past_due and downgrades when billing retry has no grace period', async () => {
    const { db, writes } = fakeDb({
      existing: { provider: 'apple', provider_subscription_id: '2000000111', status: 'active', current_period_end: PAST.toISOString() },
    });
    await applyAppleTransaction(db, ORG, tx({ expiresDate: PAST }), NOW, { event: 'billing_retry' });
    expect(write(writes, 'subscriptions')!.values).toMatchObject({ status: 'past_due' });
    expect(write(writes, 'organizations')!.values).toEqual({ plan: 'free' });
  });

  it('never touches an active Wompi subscription', async () => {
    const { db, writes } = fakeDb({
      existing: { provider: 'wompi', provider_subscription_id: 'sub_x', status: 'active', current_period_end: FUTURE.toISOString() },
    });
    await applyAppleTransaction(db, ORG, tx({ revocationDate: PAST }), NOW);
    await applyAppleTransaction(db, ORG, tx(), NOW);
    expect(writes).toEqual([]);
  });

  it('never lets a different apple subscription override the active one', async () => {
    const { db, writes } = fakeDb({
      existing: { provider: 'apple', provider_subscription_id: '999', status: 'active', current_period_end: FUTURE.toISOString() },
    });
    await applyAppleTransaction(db, ORG, tx({ expiresDate: PAST }), NOW, { event: 'expired' });
    expect(writes).toEqual([]);
  });

  it('takes over an expired Wompi subscription', async () => {
    const { db, writes } = fakeDb({
      existing: { provider: 'wompi', provider_subscription_id: 'sub_x', status: 'active', current_period_end: PAST.toISOString() },
    });
    await applyAppleTransaction(db, ORG, tx(), NOW);
    expect(write(writes, 'subscriptions')!.values).toMatchObject({ provider: 'apple', status: 'active' });
  });

  it('skips a stale transaction older than the stored period', async () => {
    const later = new Date('2027-02-03T12:00:00Z');
    const { db, writes } = fakeDb({
      existing: { provider: 'apple', provider_subscription_id: '2000000111', status: 'active', current_period_end: later.toISOString() },
    });
    await applyAppleTransaction(db, ORG, tx({ expiresDate: PAST }), NOW, { event: 'expired' });
    expect(writes).toEqual([]);
  });

  it('does not downgrade for the refund of an older transaction', async () => {
    const later = new Date('2027-02-03T12:00:00Z');
    const { db, writes } = fakeDb({
      existing: {
        provider: 'apple',
        provider_subscription_id: '2000000111',
        provider_latest_transaction_id: '2000001500',
        status: 'active',
        current_period_end: later.toISOString(),
      },
    });
    await applyAppleTransaction(db, ORG, tx({ transactionId: '2000000999', expiresDate: FUTURE, revocationDate: PAST }), NOW);
    expect(writes).toEqual([]);
  });

  it('downgrades for the refund of the current transaction', async () => {
    const { db, writes } = fakeDb({
      existing: {
        provider: 'apple',
        provider_subscription_id: '2000000111',
        provider_latest_transaction_id: '2000000999',
        status: 'active',
        current_period_end: FUTURE.toISOString(),
      },
    });
    await applyAppleTransaction(db, ORG, tx({ revocationDate: PAST }), NOW);
    expect(write(writes, 'subscriptions')!.values).toMatchObject({ status: 'canceled' });
    expect(write(writes, 'organizations')!.values).toEqual({ plan: 'free' });
  });

  it('downgrades for a refund that covers the stored period even without a stored transaction id', async () => {
    const { db, writes } = fakeDb({
      existing: { provider: 'apple', provider_subscription_id: '2000000111', status: 'active', current_period_end: FUTURE.toISOString() },
    });
    await applyAppleTransaction(db, ORG, tx({ transactionId: 'other', revocationDate: PAST }), NOW);
    expect(write(writes, 'organizations')!.values).toEqual({ plan: 'free' });
  });

  it.each([
    ['no subscription row', null],
    ['an expired Wompi row', { provider: 'wompi', provider_subscription_id: 'sub_x', status: 'active', current_period_end: PAST.toISOString() }],
    ['an old Apple row from another account', { provider: 'apple', provider_subscription_id: '42', status: 'canceled', current_period_end: PAST.toISOString() }],
  ])('ignores an expired or revoked transaction when the org has %s', async (_label, existing) => {
    for (const t of [tx({ expiresDate: PAST }), tx({ revocationDate: PAST })]) {
      const { db, writes } = fakeDb({ existing: existing as Row });
      await applyAppleTransaction(db, ORG, t, NOW);
      await applyAppleTransaction(db, ORG, t, NOW, { event: 'expired' });
      expect(writes).toEqual([]);
    }
  });

  it('does not let another Apple account take over a past_due App Store subscription', async () => {
    const { db, writes } = fakeDb({
      existing: { provider: 'apple', provider_subscription_id: '999', status: 'past_due', current_period_end: PAST.toISOString() },
    });
    await applyAppleTransaction(db, ORG, tx(), NOW);
    expect(writes).toEqual([]);
  });

  it('does nothing for a product Sellio does not sell', async () => {
    const { db, writes } = fakeDb();
    await applyAppleTransaction(db, ORG, tx({ productId: 'x' }), NOW);
    expect(writes).toEqual([]);
  });

  describe('cancel_at_period_end (auto-renew)', () => {
    const stored = {
      provider: 'apple',
      provider_subscription_id: '2000000111',
      provider_latest_transaction_id: '2000000999',
      status: 'active',
      current_period_end: FUTURE.toISOString(),
    };

    it('marks the subscription to end at period end when auto-renew is turned off, keeping the plan', async () => {
      const { db, writes } = fakeDb({ existing: { ...stored, cancel_at_period_end: false } });
      await applyAppleTransaction(db, ORG, tx(), NOW, { cancelAtPeriodEnd: true });
      expect(write(writes, 'subscriptions')!.values).toMatchObject({ status: 'active', cancel_at_period_end: true });
      expect(write(writes, 'organizations')!.values).toEqual({ plan: 'elite', trial_ends_at: null });
    });

    it('clears it when auto-renew is turned back on', async () => {
      const { db, writes } = fakeDb({ existing: { ...stored, cancel_at_period_end: true } });
      await applyAppleTransaction(db, ORG, tx(), NOW, { cancelAtPeriodEnd: false });
      expect(write(writes, 'subscriptions')!.values).toMatchObject({ cancel_at_period_end: false });
    });

    it('keeps the stored value for the same subscription when the caller does not say (app re-sync)', async () => {
      const { db, writes } = fakeDb({ existing: { ...stored, cancel_at_period_end: true } });
      await applyAppleTransaction(db, ORG, tx(), NOW);
      expect(write(writes, 'subscriptions')!.values).toMatchObject({ cancel_at_period_end: true });
    });

    it('starts as false for a new subscription', async () => {
      const { db, writes } = fakeDb({ existing: null });
      await applyAppleTransaction(db, ORG, tx(), NOW);
      expect(write(writes, 'subscriptions')!.values).toMatchObject({ cancel_at_period_end: false });
    });
  });
});
