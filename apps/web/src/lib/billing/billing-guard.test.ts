import { describe, expect, it, vi } from 'vitest';

import { billingManagedBy, getActiveBilling } from './billing-guard';

const NOW = new Date('2026-12-03T12:00:00Z');
const days = (n: number) => new Date(NOW.getTime() + n * 86_400_000).toISOString();

function db(result: { data: unknown; error: unknown }) {
  const api: Record<string, unknown> = {};
  for (const m of ['select', 'eq']) api[m] = vi.fn(() => api);
  api.maybeSingle = vi.fn(async () => result);
  return { from: vi.fn(() => api) } as never;
}

describe('billingManagedBy', () => {
  it('Wompi manages the plan only while active and inside the paid period', () => {
    expect(billingManagedBy({ provider: 'wompi', status: 'active', current_period_end: days(1) }, NOW)).toBe('wompi');
    expect(billingManagedBy({ provider: 'wompi', status: 'active', current_period_end: days(-1) }, NOW)).toBeNull();
    expect(billingManagedBy({ provider: 'wompi', status: 'past_due', current_period_end: days(1) }, NOW)).toBeNull();
    expect(billingManagedBy({ provider: 'wompi', status: 'active', current_period_end: null }, NOW)).toBeNull();
  });

  it('App Store manages the plan while active or past_due, up to 60 days after the period end', () => {
    expect(billingManagedBy({ provider: 'apple', status: 'active', current_period_end: days(10) }, NOW)).toBe('apple');
    expect(billingManagedBy({ provider: 'apple', status: 'past_due', current_period_end: days(-5) }, NOW)).toBe('apple');
    expect(billingManagedBy({ provider: 'apple', status: 'active', current_period_end: days(-59) }, NOW)).toBe('apple');
    expect(billingManagedBy({ provider: 'apple', status: 'past_due', current_period_end: days(-61) }, NOW)).toBeNull();
    expect(billingManagedBy({ provider: 'apple', status: 'canceled', current_period_end: days(10) }, NOW)).toBeNull();
    expect(billingManagedBy({ provider: 'apple', status: 'past_due', current_period_end: null }, NOW)).toBeNull();
  });

  it('ignores other providers', () => {
    expect(billingManagedBy({ provider: 'stripe', status: 'active', current_period_end: days(10) }, NOW)).toBeNull();
  });
});

describe('getActiveBilling', () => {
  it('returns provider, period end and subscription id of the managing subscription', async () => {
    const res = await getActiveBilling(
      db({
        data: { provider: 'apple', provider_subscription_id: '2000000111', status: 'past_due', current_period_end: days(-3) },
        error: null,
      }),
      'org',
      NOW,
    );
    expect(res).toEqual({ provider: 'apple', currentPeriodEnd: new Date(days(-3)), providerSubscriptionId: '2000000111' });
  });

  it('returns null when nothing manages the plan', async () => {
    expect(
      await getActiveBilling(db({ data: { provider: 'wompi', status: 'active', current_period_end: days(-2) }, error: null }), 'org', NOW),
    ).toBeNull();
    expect(await getActiveBilling(db({ data: null, error: null }), 'org', NOW)).toBeNull();
  });

  it('throws when the query fails', async () => {
    await expect(getActiveBilling(db({ data: null, error: { message: 'db down' } }), 'org', NOW)).rejects.toThrow('db down');
  });
});
