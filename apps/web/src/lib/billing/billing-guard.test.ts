import { describe, expect, it, vi } from 'vitest';

import { getActiveBilling, isActiveSubscription } from './billing-guard';

const NOW = new Date('2026-12-03T12:00:00Z');

function db(result: { data: unknown; error: unknown }) {
  const api: Record<string, unknown> = {};
  for (const m of ['select', 'eq']) api[m] = vi.fn(() => api);
  api.maybeSingle = vi.fn(async () => result);
  return { from: vi.fn(() => api) } as never;
}

describe('isActiveSubscription', () => {
  it('requires status active and a period end in the future', () => {
    expect(isActiveSubscription({ status: 'active', current_period_end: '2026-12-04T00:00:00Z' }, NOW)).toBe(true);
    expect(isActiveSubscription({ status: 'active', current_period_end: '2026-12-02T00:00:00Z' }, NOW)).toBe(false);
    expect(isActiveSubscription({ status: 'active', current_period_end: null }, NOW)).toBe(false);
    expect(isActiveSubscription({ status: 'past_due', current_period_end: '2026-12-04T00:00:00Z' }, NOW)).toBe(false);
  });
});

describe('getActiveBilling', () => {
  it('returns the provider and period end of an active subscription', async () => {
    const res = await getActiveBilling(
      db({ data: { provider: 'apple', status: 'active', current_period_end: '2026-12-28T00:00:00.000Z' }, error: null }),
      'org',
      NOW,
    );
    expect(res).toEqual({ provider: 'apple', currentPeriodEnd: new Date('2026-12-28T00:00:00.000Z') });
  });

  it('returns null when expired, missing, or from another provider', async () => {
    expect(
      await getActiveBilling(db({ data: { provider: 'wompi', status: 'active', current_period_end: '2026-12-01T00:00:00Z' }, error: null }), 'org', NOW),
    ).toBeNull();
    expect(await getActiveBilling(db({ data: null, error: null }), 'org', NOW)).toBeNull();
    expect(
      await getActiveBilling(db({ data: { provider: 'stripe', status: 'active', current_period_end: '2027-01-01T00:00:00Z' }, error: null }), 'org', NOW),
    ).toBeNull();
  });

  it('throws when the query fails', async () => {
    await expect(getActiveBilling(db({ data: null, error: { message: 'db down' } }), 'org', NOW)).rejects.toThrow('db down');
  });
});
