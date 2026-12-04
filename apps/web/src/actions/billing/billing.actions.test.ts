import { beforeEach, describe, expect, it, vi } from 'vitest';

const getUser = vi.fn();
const findByOwner = vi.fn();
const createCheckout = vi.fn();
const subscriptionRow = vi.fn();

// Real billing guard: only the subscriptions row read with the admin client is faked.
const admin = {
  from: vi.fn(() => {
    const api: Record<string, unknown> = {};
    for (const m of ['select', 'eq']) api[m] = vi.fn(() => api);
    api.maybeSingle = subscriptionRow;
    return api;
  }),
};

vi.mock('@sellio/db/server', () => ({ createClient: vi.fn(async () => ({ auth: { getUser } })) }));
vi.mock('@sellio/db/admin', () => ({ createAdminClient: vi.fn(() => admin) }));
vi.mock('@sellio/db/repositories', () => ({
  SupabaseOrganizationRepository: class {
    findByOwner = findByOwner;
  },
}));
vi.mock('@sellio/payments', () => ({ getPaymentProvider: vi.fn(() => ({ createCheckout })) }));

const ORG = { id: 'org-1', country: 'CO' };
const APPLE_REFUSAL = {
  ok: false,
  error: 'Tu plan se paga con App Store desde tu iPhone. Cámbialo o cancélalo allí.',
};
const daysFromNow = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString();

describe('createCheckoutSessionAction', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getUser.mockResolvedValue({ data: { user: { id: 'u1', email: 'dueno@cafe.co' } } });
    findByOwner.mockResolvedValue(ORG);
    subscriptionRow.mockResolvedValue({ data: null, error: null });
    createCheckout.mockResolvedValue({ url: 'https://checkout.wompi.co/x' });
  });

  it('starts a Wompi checkout when nobody else manages the plan', async () => {
    const { createCheckoutSessionAction } = await import('./billing.actions');
    expect(await createCheckoutSessionAction('elite')).toEqual({ ok: true, url: 'https://checkout.wompi.co/x' });
    expect(admin.from).toHaveBeenCalledWith('subscriptions');
  });

  it('refuses checkout while App Store manages the plan', async () => {
    subscriptionRow.mockResolvedValue({
      data: { provider: 'apple', provider_subscription_id: '1', status: 'active', current_period_end: daysFromNow(20) },
      error: null,
    });
    const { createCheckoutSessionAction } = await import('./billing.actions');
    expect(await createCheckoutSessionAction('basic')).toEqual(APPLE_REFUSAL);
    expect(createCheckout).not.toHaveBeenCalled();
  });

  it('refuses checkout while Apple is retrying a past_due subscription', async () => {
    subscriptionRow.mockResolvedValue({
      data: { provider: 'apple', provider_subscription_id: '1', status: 'past_due', current_period_end: daysFromNow(-3) },
      error: null,
    });
    const { createCheckoutSessionAction } = await import('./billing.actions');
    expect(await createCheckoutSessionAction('basic')).toEqual(APPLE_REFUSAL);
    expect(createCheckout).not.toHaveBeenCalled();
  });

  it('allows checkout after an Apple subscription was canceled', async () => {
    subscriptionRow.mockResolvedValue({
      data: { provider: 'apple', provider_subscription_id: '1', status: 'canceled', current_period_end: daysFromNow(-3) },
      error: null,
    });
    const { createCheckoutSessionAction } = await import('./billing.actions');
    expect((await createCheckoutSessionAction('basic')).ok).toBe(true);
  });
});
