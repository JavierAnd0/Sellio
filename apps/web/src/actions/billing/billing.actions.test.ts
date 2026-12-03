import { beforeEach, describe, expect, it, vi } from 'vitest';

const getUser = vi.fn();
const findByOwner = vi.fn();
const createCheckout = vi.fn();
const getActiveBilling = vi.fn();
const admin = { from: vi.fn() };

vi.mock('@sellio/db/server', () => ({ createClient: vi.fn(async () => ({ auth: { getUser } })) }));
vi.mock('@sellio/db/admin', () => ({ createAdminClient: vi.fn(() => admin) }));
vi.mock('@sellio/db/repositories', () => ({
  SupabaseOrganizationRepository: class {
    findByOwner = findByOwner;
  },
}));
vi.mock('@sellio/payments', () => ({ getPaymentProvider: vi.fn(() => ({ createCheckout })) }));
vi.mock('@/lib/billing/billing-guard', () => ({ getActiveBilling }));

const ORG = { id: 'org-1', country: 'CO' };

describe('createCheckoutSessionAction', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getUser.mockResolvedValue({ data: { user: { id: 'u1', email: 'dueno@cafe.co' } } });
    findByOwner.mockResolvedValue(ORG);
    getActiveBilling.mockResolvedValue(null);
    createCheckout.mockResolvedValue({ url: 'https://checkout.wompi.co/x' });
  });

  it('starts a Wompi checkout when nobody else manages the plan', async () => {
    const { createCheckoutSessionAction } = await import('./billing.actions');
    expect(await createCheckoutSessionAction('elite')).toEqual({ ok: true, url: 'https://checkout.wompi.co/x' });
    expect(getActiveBilling).toHaveBeenCalledWith(admin, 'org-1', expect.any(Date));
  });

  it('refuses checkout while App Store manages the plan', async () => {
    getActiveBilling.mockResolvedValue({ provider: 'apple', currentPeriodEnd: new Date('2027-01-01') });
    const { createCheckoutSessionAction } = await import('./billing.actions');
    expect(await createCheckoutSessionAction('basic')).toEqual({
      ok: false,
      error: 'Tu plan se paga con App Store desde tu iPhone. Cámbialo o cancélalo allí.',
    });
    expect(createCheckout).not.toHaveBeenCalled();
  });
});
