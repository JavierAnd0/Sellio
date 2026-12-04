import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const verifyAppleNotification = vi.fn();
const applyAppleTransaction = vi.fn();
const from = vi.fn();

class AppleVerificationError extends Error {}

vi.mock('@sellio/payments/apple', () => ({ verifyAppleNotification, AppleVerificationError }));
vi.mock('@/lib/billing/apple-sync', () => ({ applyAppleTransaction }));
vi.mock('@sellio/db/admin', () => ({ createAdminClient: vi.fn(() => ({ from })) }));
vi.mock('@sentry/nextjs', () => ({ captureException: vi.fn(), addBreadcrumb: vi.fn() }));

const ORG = 'b2f4d8a0-5e6c-4b7a-8c1d-3a9e0f12c345';
const NOW = new Date('2026-12-03T12:00:00Z');
const tx = {
  originalTransactionId: '2000000111',
  transactionId: '2000000999',
  productId: 'co.sellio.app.elite.monthly',
  appAccountToken: ORG,
  expiresDate: new Date('2026-12-01T12:00:00Z'),
  revocationDate: null,
  environment: 'Sandbox',
};

interface TableCalls {
  inserts: unknown[];
  updates: unknown[];
}

function setupDb(opts: {
  existingEvent?: { id: string; processed_at: string | null } | null;
  subscriptionOrg?: string | null;
  orgExists?: boolean;
}) {
  const calls: Record<string, TableCalls> = {};
  from.mockImplementation((table: string) => {
    calls[table] ??= { inserts: [], updates: [] };
    const api: Record<string, unknown> = {};
    for (const m of ['select', 'eq', 'limit']) api[m] = vi.fn(() => api);
    api.insert = vi.fn((v: unknown) => {
      calls[table]!.inserts.push(v);
      return api;
    });
    api.update = vi.fn((v: unknown) => {
      calls[table]!.updates.push(v);
      return api;
    });
    api.maybeSingle = vi.fn(async () => {
      if (table === 'webhook_events') return { data: opts.existingEvent ?? null, error: null };
      if (table === 'subscriptions')
        return { data: opts.subscriptionOrg ? { org_id: opts.subscriptionOrg } : null, error: null };
      if (table === 'organizations') return { data: opts.orgExists ? { id: ORG } : null, error: null };
      return { data: null, error: null };
    });
    api.then = (resolve: (v: unknown) => unknown) => Promise.resolve({ data: null, error: null }).then(resolve);
    return api;
  });
  return calls;
}

function notify(type: string, subtype: string | null = null, transaction: unknown = tx) {
  verifyAppleNotification.mockResolvedValue({ notificationUUID: 'uuid-1', type, subtype, transaction });
}

function post(body: unknown = { signedPayload: 'jws' }) {
  return new Request('https://app.sellio.test/api/webhooks/apple', {
    method: 'POST',
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

describe('Apple webhook route', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(console, 'log').mockImplementation(() => {});
    applyAppleTransaction.mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('rejects an invalid signature before touching the database', async () => {
    verifyAppleNotification.mockRejectedValue(new AppleVerificationError('bad'));
    const { POST } = await import('./route');
    const res = await POST(post());
    expect(res.status).toBe(401);
    expect(from).not.toHaveBeenCalled();
  });

  it('rejects a body without signedPayload', async () => {
    const { POST } = await import('./route');
    expect((await POST(post({}))).status).toBe(400);
    expect((await POST(post('nope'))).status).toBe(400);
    expect(verifyAppleNotification).not.toHaveBeenCalled();
  });

  it('ignores an already processed notification', async () => {
    notify('DID_RENEW');
    setupDb({ existingEvent: { id: 'e1', processed_at: '2026-12-02T00:00:00Z' }, subscriptionOrg: ORG });
    const { POST } = await import('./route');
    const res = await POST(post());
    expect(res.status).toBe(200);
    expect(applyAppleTransaction).not.toHaveBeenCalled();
  });

  it('records the event, applies it and marks it processed', async () => {
    notify('DID_RENEW');
    const calls = setupDb({ subscriptionOrg: ORG });
    const { POST } = await import('./route');
    const res = await POST(post());
    expect(res.status).toBe(200);
    expect(calls.webhook_events!.inserts[0]).toMatchObject({
      provider: 'apple',
      event_id: 'uuid-1',
      event_type: 'DID_RENEW',
      processed_at: null,
    });
    expect(applyAppleTransaction).toHaveBeenCalledWith(expect.anything(), ORG, tx, NOW, { cancelAtPeriodEnd: false });
    expect(calls.webhook_events!.updates.at(-1)).toMatchObject({ processed_at: NOW.toISOString(), error: null });
  });

  it('retries an event that was recorded but not processed', async () => {
    notify('SUBSCRIBED', 'INITIAL_BUY');
    const calls = setupDb({ existingEvent: { id: 'e1', processed_at: null }, subscriptionOrg: ORG });
    const { POST } = await import('./route');
    expect((await POST(post())).status).toBe(200);
    expect(calls.webhook_events!.inserts).toEqual([]);
    expect(applyAppleTransaction).toHaveBeenCalledTimes(1);
  });

  it('downgrades to free on EXPIRED', async () => {
    notify('EXPIRED', 'VOLUNTARY');
    setupDb({ subscriptionOrg: ORG });
    const { POST } = await import('./route');
    expect((await POST(post())).status).toBe(200);
    expect(applyAppleTransaction).toHaveBeenCalledWith(expect.anything(), ORG, tx, NOW, { event: 'expired' });
  });

  it('keeps the plan and marks past_due on DID_FAIL_TO_RENEW', async () => {
    notify('DID_FAIL_TO_RENEW', 'GRACE_PERIOD');
    setupDb({ subscriptionOrg: ORG });
    const { POST } = await import('./route');
    expect((await POST(post())).status).toBe(200);
    expect(applyAppleTransaction).toHaveBeenCalledWith(expect.anything(), ORG, tx, NOW, { event: 'grace_period' });
  });

  it('marks billing retry (plan free) on DID_FAIL_TO_RENEW without grace and on GRACE_PERIOD_EXPIRED', async () => {
    const { POST } = await import('./route');
    notify('DID_FAIL_TO_RENEW');
    setupDb({ subscriptionOrg: ORG });
    await POST(post());
    notify('GRACE_PERIOD_EXPIRED');
    await POST(post());
    expect(applyAppleTransaction).toHaveBeenNthCalledWith(1, expect.anything(), ORG, tx, NOW, { event: 'billing_retry' });
    expect(applyAppleTransaction).toHaveBeenNthCalledWith(2, expect.anything(), ORG, tx, NOW, { event: 'billing_retry' });
  });

  it.each(['REFUND', 'REVOKE', 'DID_CHANGE_RENEWAL_PREF'])('applies %s with the transaction as-is', async (type) => {
    notify(type);
    setupDb({ subscriptionOrg: ORG });
    const { POST } = await import('./route');
    expect((await POST(post())).status).toBe(200);
    expect(applyAppleTransaction).toHaveBeenCalledWith(expect.anything(), ORG, tx, NOW, {});
  });

  it('falls back to appAccountToken when no subscription matches', async () => {
    notify('SUBSCRIBED', 'INITIAL_BUY');
    setupDb({ subscriptionOrg: null, orgExists: true });
    const { POST } = await import('./route');
    expect((await POST(post())).status).toBe(200);
    expect(applyAppleTransaction).toHaveBeenCalledWith(expect.anything(), ORG, tx, NOW, { cancelAtPeriodEnd: false });
  });

  it('acknowledges but does not apply when no org can be found', async () => {
    notify('SUBSCRIBED', 'INITIAL_BUY', { ...tx, appAccountToken: null });
    const calls = setupDb({ subscriptionOrg: null });
    const { POST } = await import('./route');
    expect((await POST(post())).status).toBe(200);
    expect(applyAppleTransaction).not.toHaveBeenCalled();
    expect(calls.webhook_events!.updates.at(-1)).toMatchObject({ processed_at: NOW.toISOString() });
  });

  it.each([
    ['AUTO_RENEW_DISABLED', true],
    ['AUTO_RENEW_ENABLED', false],
  ] as const)('applies DID_CHANGE_RENEWAL_STATUS %s as cancelAtPeriodEnd=%s', async (subtype, cancel) => {
    notify('DID_CHANGE_RENEWAL_STATUS', subtype);
    setupDb({ subscriptionOrg: ORG });
    const { POST } = await import('./route');
    expect((await POST(post())).status).toBe(200);
    expect(applyAppleTransaction).toHaveBeenCalledWith(expect.anything(), ORG, tx, NOW, { cancelAtPeriodEnd: cancel });
  });

  it('logs and acknowledges other notification types', async () => {
    notify('PRICE_INCREASE', 'PENDING');
    setupDb({ subscriptionOrg: ORG });
    const { POST } = await import('./route');
    expect((await POST(post())).status).toBe(200);
    expect(applyAppleTransaction).not.toHaveBeenCalled();
  });

  it('answers 500 and leaves the event unprocessed when applying fails', async () => {
    notify('DID_RENEW');
    const calls = setupDb({ subscriptionOrg: ORG });
    applyAppleTransaction.mockRejectedValue(new Error('db down'));
    const { POST } = await import('./route');
    expect((await POST(post())).status).toBe(500);
    expect(calls.webhook_events!.updates.at(-1)).toEqual({ error: 'db down' });
  });
});
