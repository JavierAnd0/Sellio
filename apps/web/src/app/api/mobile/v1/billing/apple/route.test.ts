import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const getMobileContext = vi.fn();
const verifyAppleTransaction = vi.fn();
const applyAppleTransaction = vi.fn();
const getActiveBilling = vi.fn();
const loadBillingSummary = vi.fn();
const otherOrgLookup = vi.fn();

class AppleVerificationError extends Error {}

vi.mock('@/lib/mobile/context', () => ({ getMobileContext }));
vi.mock('@/lib/mobile/me', () => ({ loadBillingSummary }));
vi.mock('@/lib/billing/apple-sync', () => ({ applyAppleTransaction }));
vi.mock('@/lib/billing/billing-guard', () => ({ getActiveBilling }));
vi.mock('@sellio/payments/apple', () => ({
  verifyAppleTransaction,
  planForProduct: (id: string) =>
    ({ 'co.sellio.app.basic.monthly': 'basic', 'co.sellio.app.elite.monthly': 'elite' })[id] ?? null,
  AppleVerificationError,
}));

const admin = {
  from: vi.fn(() => {
    const api: Record<string, unknown> = {};
    for (const m of ['select', 'eq', 'neq', 'limit']) api[m] = vi.fn(() => api);
    api.maybeSingle = otherOrgLookup;
    return api;
  }),
};
vi.mock('@sellio/db/admin', () => ({ createAdminClient: vi.fn(() => admin) }));

const ORG = 'b2f4d8a0-5e6c-4b7a-8c1d-3a9e0f12c345';
const NOW = new Date('2026-12-03T12:00:00Z');
const tx = {
  originalTransactionId: '2000000111',
  transactionId: '2000000999',
  productId: 'co.sellio.app.elite.monthly',
  appAccountToken: ORG,
  purchaseDate: NOW,
  expiresDate: new Date('2027-01-03T12:00:00Z'),
  revocationDate: null,
  environment: 'Sandbox',
};

function post(body: unknown = { signedTransaction: 'jws' }) {
  return new Request('https://app.sellio.test/api/mobile/v1/billing/apple', {
    method: 'POST',
    headers: { authorization: 'Bearer t', 'content-type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

describe('POST /api/mobile/v1/billing/apple', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    getMobileContext.mockResolvedValue({ ok: true, ctx: { org: { id: ORG }, role: 'owner' } });
    verifyAppleTransaction.mockResolvedValue(tx);
    getActiveBilling.mockResolvedValue(null);
    applyAppleTransaction.mockResolvedValue(undefined);
    otherOrgLookup.mockResolvedValue({ data: null, error: null });
    loadBillingSummary.mockResolvedValue({
      provider: 'apple',
      status: 'active',
      currentPeriodEnd: '2027-01-03T12:00:00.000Z',
      managedIn: 'app_store',
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('passes through the auth failure', async () => {
    const response = new Response('{}', { status: 401 });
    getMobileContext.mockResolvedValue({ ok: false, response });
    const { POST } = await import('./route');
    expect(await POST(post())).toBe(response);
  });

  it('activates elite and returns managedIn app_store', async () => {
    const { POST } = await import('./route');
    const res = await POST(post());
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      provider: 'apple',
      status: 'active',
      currentPeriodEnd: '2027-01-03T12:00:00.000Z',
      managedIn: 'app_store',
    });
    expect(verifyAppleTransaction).toHaveBeenCalledWith('jws');
    expect(applyAppleTransaction).toHaveBeenCalledWith(admin, ORG, tx, NOW);
    expect(loadBillingSummary).toHaveBeenCalledWith(ORG, NOW);
  });

  it('rejects when the user is not the owner', async () => {
    getMobileContext.mockResolvedValue({ ok: true, ctx: { org: { id: ORG }, role: 'admin' } });
    const { POST } = await import('./route');
    const res = await POST(post());
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({
      error: { code: 'forbidden', message: 'Solo el dueño del negocio puede cambiar el plan.' },
    });
    expect(verifyAppleTransaction).not.toHaveBeenCalled();
    expect(applyAppleTransaction).not.toHaveBeenCalled();
  });

  it('rejects a transaction for another org', async () => {
    verifyAppleTransaction.mockResolvedValue({ ...tx, appAccountToken: '11111111-2222-4333-8444-555555555555' });
    const { POST } = await import('./route');
    const res = await POST(post());
    expect(res.status).toBe(403);
    expect((await res.json()).error.code).toBe('forbidden');
    expect(applyAppleTransaction).not.toHaveBeenCalled();
  });

  it('rejects a transaction without appAccountToken', async () => {
    verifyAppleTransaction.mockResolvedValue({ ...tx, appAccountToken: null });
    const { POST } = await import('./route');
    const res = await POST(post());
    expect(res.status).toBe(403);
    expect(applyAppleTransaction).not.toHaveBeenCalled();
  });

  it('rejects an Apple subscription already linked to another org', async () => {
    otherOrgLookup.mockResolvedValue({ data: { org_id: 'other-org' }, error: null });
    const { POST } = await import('./route');
    const res = await POST(post());
    expect(res.status).toBe(403);
    expect(applyAppleTransaction).not.toHaveBeenCalled();
  });

  it('rejects when a Wompi subscription is active', async () => {
    getActiveBilling.mockResolvedValue({ provider: 'wompi', currentPeriodEnd: new Date('2026-12-28T00:00:00Z') });
    const { POST } = await import('./route');
    const res = await POST(post());
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({
      error: {
        code: 'managed_elsewhere',
        message: 'Tu plan ya se paga desde la web. Puedes seguir usándolo aquí.',
      },
    });
    expect(applyAppleTransaction).not.toHaveBeenCalled();
  });

  it('rejects when the plan is already paid by another Apple account', async () => {
    getActiveBilling.mockResolvedValue({
      provider: 'apple',
      currentPeriodEnd: new Date('2026-12-28T00:00:00Z'),
      providerSubscriptionId: '1999999999',
    });
    const { POST } = await import('./route');
    const res = await POST(post());
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({
      error: {
        code: 'managed_elsewhere',
        message: 'Tu negocio ya tiene una suscripción activa con otra cuenta de Apple.',
      },
    });
    expect(applyAppleTransaction).not.toHaveBeenCalled();
  });

  it('accepts a renewal of the same Apple subscription', async () => {
    getActiveBilling.mockResolvedValue({
      provider: 'apple',
      currentPeriodEnd: new Date('2026-12-28T00:00:00Z'),
      providerSubscriptionId: '2000000111',
    });
    const { POST } = await import('./route');
    expect((await POST(post())).status).toBe(200);
    expect(applyAppleTransaction).toHaveBeenCalledTimes(1);
  });

  it('returns 422 when the signature does not validate', async () => {
    verifyAppleTransaction.mockRejectedValue(new AppleVerificationError('bad'));
    const { POST } = await import('./route');
    const res = await POST(post());
    expect(res.status).toBe(422);
    expect((await res.json()).error.code).toBe('invalid_input');
    expect(applyAppleTransaction).not.toHaveBeenCalled();
  });

  it('returns 422 for a missing or malformed body', async () => {
    const { POST } = await import('./route');
    expect((await POST(post({}))).status).toBe(422);
    expect((await POST(post('not json'))).status).toBe(422);
    expect(verifyAppleTransaction).not.toHaveBeenCalled();
  });

  it('returns 422 for a product Sellio does not sell', async () => {
    verifyAppleTransaction.mockResolvedValue({ ...tx, productId: 'x' });
    const { POST } = await import('./route');
    const res = await POST(post());
    expect(res.status).toBe(422);
    expect(applyAppleTransaction).not.toHaveBeenCalled();
  });

  it('returns 500 server_error when Apple config is missing', async () => {
    verifyAppleTransaction.mockRejectedValue(new Error('Missing APPLE_IAP_BUNDLE_ID'));
    const { POST } = await import('./route');
    const res = await POST(post());
    expect(res.status).toBe(500);
    expect((await res.json()).error.code).toBe('server_error');
  });
});
