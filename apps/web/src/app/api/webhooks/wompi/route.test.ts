import { beforeEach, describe, expect, it, vi } from 'vitest';

const verifyWebhook = vi.fn();
const from = vi.fn();
const captureMessage = vi.fn();

vi.mock('@sentry/nextjs', () => ({
  captureMessage,
  captureException: vi.fn(),
  addBreadcrumb: vi.fn(),
}));

vi.mock('@sellio/payments', () => ({
  getPaymentProvider: vi.fn(() => ({ verifyWebhook })),
}));

vi.mock('@sellio/db/admin', () => ({
  createAdminClient: vi.fn(() => ({ from })),
}));

function chain(result: unknown = { data: null, error: null }) {
  const api: Record<string, unknown> = {};
  for (const method of ['select', 'eq', 'update', 'insert']) {
    api[method] = vi.fn(() => api);
  }
  api.maybeSingle = vi.fn(async () => result);
  api.single = vi.fn(async () => result);
  return api;
}

describe('Wompi webhook route', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  it('rejects invalid signatures before touching the database', async () => {
    verifyWebhook.mockReturnValue({ ok: false, reason: 'invalid_signature' });

    const { POST } = await import('./route');
    const response = await POST(
      new Request('https://app.sellio.test/api/webhooks/wompi', {
        method: 'POST',
        body: '{}',
        headers: { 'x-event-checksum': 'bad' },
      }),
    );

    expect(response.status).toBe(401);
    expect(from).not.toHaveBeenCalled();
  });

  it('processes an approved transaction once and records the webhook', async () => {
    verifyWebhook.mockReturnValue({
      ok: true,
      event: {
        eventId: 'txn_123',
        eventType: 'transaction.updated',
        createdAt: new Date('2026-05-27T00:00:00Z'),
        data: {
          transaction: {
            id: 'txn_123',
            amount_in_cents: 9500000,
            reference: 'org_123_1710000000000',
            status: 'APPROVED',
            currency: 'COP',
          },
        },
      },
    });

    from.mockImplementation((table: string) => {
      if (table === 'webhook_events') return chain({ data: null, error: null });
      if (table === 'organizations') return chain({ data: null, error: null });
      if (table === 'subscriptions') {
        const sub = chain({ data: null, error: null });
        sub.single = vi.fn(async () => ({ data: { id: 'sub_123' }, error: null }));
        return sub;
      }
      if (table === 'invoices') return chain({ data: null, error: null });
      return chain();
    });

    const { POST } = await import('./route');
    const response = await POST(
      new Request('https://app.sellio.test/api/webhooks/wompi', {
        method: 'POST',
        body: JSON.stringify({ event: 'transaction.updated' }),
        headers: { 'x-event-checksum': 'ok' },
      }),
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toEqual({ ok: true });
    expect(from).toHaveBeenCalledWith('webhook_events');
    expect(from).toHaveBeenCalledWith('organizations');
    expect(from).toHaveBeenCalledWith('subscriptions');
    expect(from).toHaveBeenCalledWith('invoices');
  });

  it('takes over a previous Apple subscription row when Wompi gets paid', async () => {
    verifyWebhook.mockReturnValue({
      ok: true,
      event: {
        eventId: 'txn_456',
        eventType: 'transaction.updated',
        createdAt: new Date('2026-12-03T00:00:00Z'),
        data: {
          transaction: {
            id: 'txn_456',
            amount_in_cents: 3500000,
            reference: 'b2f4d8a0-5e6c-4b7a-8c1d-3a9e0f12c345_1710000000000',
            status: 'APPROVED',
            currency: 'COP',
          },
        },
      },
    });

    const subUpdates: unknown[] = [];
    from.mockImplementation((table: string) => {
      if (table === 'subscriptions') {
        const sub = chain({ data: { id: 'sub_9', provider: 'apple', provider_subscription_id: '2000000111', status: 'canceled', current_period_end: '2026-11-01T00:00:00Z' }, error: null });
        sub.update = vi.fn((values: unknown) => {
          subUpdates.push(values);
          return sub;
        });
        return sub;
      }
      return chain({ data: null, error: null });
    });

    const { POST } = await import('./route');
    const response = await POST(
      new Request('https://app.sellio.test/api/webhooks/wompi', {
        method: 'POST',
        body: JSON.stringify({ event: 'transaction.updated' }),
        headers: { 'x-event-checksum': 'ok' },
      }),
    );

    expect(response.status).toBe(200);
    expect(subUpdates[0]).toMatchObject({ provider: 'wompi', status: 'active', plan: 'basic' });
    expect((subUpdates[0] as { provider_subscription_id: string }).provider_subscription_id).toMatch(/^sub_b2f4d8a0-5e6c-4b7a-8c1d-3a9e0f12c345_\d+$/);
  });

  it('leaves an App Store-managed row untouched, still upgrades and invoices, and alerts for a refund', async () => {
    const ORG = 'b2f4d8a0-5e6c-4b7a-8c1d-3a9e0f12c345';
    verifyWebhook.mockReturnValue({
      ok: true,
      event: {
        eventId: 'txn_789',
        eventType: 'transaction.updated',
        createdAt: new Date(),
        data: {
          transaction: {
            id: 'txn_789',
            amount_in_cents: 9500000,
            reference: `${ORG}_1710000000000`,
            status: 'APPROVED',
            currency: 'COP',
          },
        },
      },
    });

    const subUpdates: unknown[] = [];
    const orgUpdates: unknown[] = [];
    const invoices: unknown[] = [];
    from.mockImplementation((table: string) => {
      const api = chain({ data: null, error: null });
      if (table === 'subscriptions') {
        api.maybeSingle = vi.fn(async () => ({
          data: {
            id: 'sub_apple',
            provider: 'apple',
            provider_subscription_id: '2000000111',
            status: 'past_due',
            current_period_end: new Date(Date.now() - 3 * 86_400_000).toISOString(),
          },
          error: null,
        }));
        api.update = vi.fn((v: unknown) => {
          subUpdates.push(v);
          return api;
        });
        api.insert = vi.fn((v: unknown) => {
          subUpdates.push(v);
          return api;
        });
      }
      if (table === 'organizations') {
        api.update = vi.fn((v: unknown) => {
          orgUpdates.push(v);
          return api;
        });
      }
      if (table === 'invoices') {
        api.insert = vi.fn((v: unknown) => {
          invoices.push(v);
          return api;
        });
      }
      return api;
    });

    const { POST } = await import('./route');
    const response = await POST(
      new Request('https://app.sellio.test/api/webhooks/wompi', {
        method: 'POST',
        body: JSON.stringify({ event: 'transaction.updated' }),
        headers: { 'x-event-checksum': 'ok' },
      }),
    );

    expect(response.status).toBe(200);
    expect(subUpdates).toEqual([]);
    expect(orgUpdates[0]).toEqual({ plan: 'elite', trial_ends_at: null });
    expect(invoices[0]).toMatchObject({
      org_id: ORG,
      subscription_id: null,
      provider: 'wompi',
      provider_invoice_id: 'inv_txn_789',
      amount_cents: 9500000,
    });
    expect(captureMessage).toHaveBeenCalledWith(
      expect.stringContaining('App Store'),
      expect.objectContaining({
        level: 'error',
        extra: expect.objectContaining({
          orgId: ORG,
          appleOriginalTransactionId: '2000000111',
          wompiTransactionId: 'txn_789',
        }),
      }),
    );
  });
});
