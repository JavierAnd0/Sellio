import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import fixture from '../../../../../../../../docs/api/mobile-v1/fixtures/me.json';

const getUser = vi.fn();
const maybeSingle = vi.fn();
const findForMember = vi.fn();

function subscriptionsQuery() {
  const api: Record<string, unknown> = {};
  for (const method of ['select', 'eq', 'order', 'limit']) {
    api[method] = vi.fn(() => api);
  }
  api.maybeSingle = maybeSingle;
  return api;
}

vi.mock('@sellio/db/bearer', () => ({
  createBearerClient: vi.fn(() => ({
    auth: { getUser },
  })),
}));

vi.mock('@sellio/db/admin', () => ({
  createAdminClient: vi.fn(() => ({ from: vi.fn(() => subscriptionsQuery()) })),
}));

vi.mock('@sellio/db/repositories', () => ({
  SupabaseOrganizationRepository: class {
    findForMember = findForMember;
  },
}));

const org = {
  id: 'b2f4d8a0-5e6c-4b7a-8c1d-3a9e0f12c345',
  slug: 'cafe-aurora',
  name: 'Café Aurora',
  logoUrl: null,
  primaryColor: '#E8341A',
  country: 'CO',
  timezone: 'America/Bogota',
  plan: 'basic',
  trialEndsAt: null,
  createdAt: new Date('2026-01-01T00:00:00Z'),
  updatedAt: new Date('2026-01-01T00:00:00Z'),
};

function authed() {
  return new Request('https://app.sellio.test/api/mobile/v1/me', {
    headers: { authorization: 'Bearer good-token' },
  });
}

describe('GET /api/mobile/v1/me', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-03T12:00:00Z'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    getUser.mockResolvedValue({
      data: { user: { id: '7c1f3a52-0d0e-4a39-9a55-2b1d7f6c9e01', email: 'dueno@cafeaurora.co', user_metadata: { full_name: 'Camila Rojas' } } },
      error: null,
    });
    findForMember.mockResolvedValue({ org, role: 'owner' });
    maybeSingle.mockResolvedValue({
      data: { provider: 'wompi', status: 'active', current_period_end: '2026-12-28T00:00:00.000Z' },
      error: null,
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('returns 401 without a bearer token', async () => {
    const { GET } = await import('./route');
    const res = await GET(new Request('https://app.sellio.test/api/mobile/v1/me'));
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({
      error: { code: 'unauthorized', message: 'Tu sesión venció. Ingresa de nuevo.' },
    });
  });

  it('returns 401 when the token is rejected by Supabase', async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: { message: 'bad jwt' } });
    const { GET } = await import('./route');
    const res = await GET(authed());
    expect(res.status).toBe(401);
    expect(findForMember).not.toHaveBeenCalled();
  });

  it('returns 403 when the user has no organization', async () => {
    findForMember.mockResolvedValue(null);
    const { GET } = await import('./route');
    const res = await GET(authed());
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({
      error: { code: 'forbidden', message: 'No encontramos tu negocio.' },
    });
  });

  it('matches the me.json fixture shape', async () => {
    const { GET } = await import('./route');
    const res = await GET(authed());
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(Object.keys(body).sort()).toEqual(Object.keys(fixture).sort());
    expect(Object.keys(body.billing).sort()).toEqual(Object.keys(fixture.billing).sort());
    expect(body).toEqual(fixture);
  });

  it('reports managedIn app_store for an active apple subscription', async () => {
    maybeSingle.mockResolvedValue({
      data: { provider: 'apple', status: 'active', current_period_end: '2026-12-28T00:00:00.000Z' },
      error: null,
    });
    const { GET } = await import('./route');
    const body = await (await GET(authed())).json();
    expect(body.billing.provider).toBe('apple');
    expect(body.billing.managedIn).toBe('app_store');
  });

  it('reports managedIn null for an active row whose paid period already ended', async () => {
    maybeSingle.mockResolvedValue({
      data: { provider: 'wompi', status: 'active', current_period_end: '2026-12-01T00:00:00.000Z' },
      error: null,
    });
    const { GET } = await import('./route');
    const body = await (await GET(authed())).json();
    expect(body.billing).toEqual({
      provider: 'wompi',
      status: 'active',
      currentPeriodEnd: '2026-12-01T00:00:00.000Z',
      cancelAtPeriodEnd: false,
      managedIn: null,
    });
  });

  it('reports managedIn app_store while Apple retries a past_due subscription', async () => {
    maybeSingle.mockResolvedValue({
      data: { provider: 'apple', status: 'past_due', current_period_end: '2026-11-28T00:00:00.000Z' },
      error: null,
    });
    const { GET } = await import('./route');
    const body = await (await GET(authed())).json();
    expect(body.billing).toEqual({
      provider: 'apple',
      status: 'past_due',
      currentPeriodEnd: '2026-11-28T00:00:00.000Z',
      cancelAtPeriodEnd: false,
      managedIn: 'app_store',
    });
  });

  it('reports cancelAtPeriodEnd when auto-renew is off, still managed in the App Store', async () => {
    maybeSingle.mockResolvedValue({
      data: {
        provider: 'apple',
        status: 'active',
        current_period_end: '2026-12-28T00:00:00.000Z',
        cancel_at_period_end: true,
      },
      error: null,
    });
    const { GET } = await import('./route');
    const body = await (await GET(authed())).json();
    expect(body.billing).toMatchObject({ status: 'active', cancelAtPeriodEnd: true, managedIn: 'app_store' });
  });

  it('reports managedIn null once the Apple retry window (60 days) is over', async () => {
    maybeSingle.mockResolvedValue({
      data: { provider: 'apple', status: 'past_due', current_period_end: '2026-09-01T00:00:00.000Z' },
      error: null,
    });
    const { GET } = await import('./route');
    const body = await (await GET(authed())).json();
    expect(body.billing.managedIn).toBeNull();
  });

  it('reads billing for an admin (RLS only lets owners read subscriptions)', async () => {
    findForMember.mockResolvedValue({ org, role: 'admin' });
    const { GET } = await import('./route');
    const body = await (await GET(authed())).json();
    expect(body.role).toBe('admin');
    expect(body.billing.managedIn).toBe('web');
  });

  it('returns 500 server_error when the subscription query fails', async () => {
    maybeSingle.mockResolvedValue({ data: null, error: { message: 'db down' } });
    const { GET } = await import('./route');
    const res = await GET(authed());
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({
      error: { code: 'server_error', message: 'No pudimos cargar tu información. Intenta de nuevo.' },
    });
  });

  it('returns the standard 500 body on an unexpected throw', async () => {
    findForMember.mockRejectedValue(new Error('boom'));
    const { GET } = await import('./route');
    const res = await GET(authed());
    expect(res.status).toBe(500);
    expect((await res.json()).error.code).toBe('server_error');
  });

  it('returns empty billing and null provider for unknown providers', async () => {
    maybeSingle.mockResolvedValue({ data: null, error: null });
    const { GET } = await import('./route');
    const body = await (await GET(authed())).json();
    expect(body.billing).toEqual({
      provider: null,
      status: null,
      currentPeriodEnd: null,
      cancelAtPeriodEnd: false,
      managedIn: null,
    });

    maybeSingle.mockResolvedValue({
      data: { provider: 'stripe', status: 'active', current_period_end: null },
      error: null,
    });
    const body2 = await (await GET(authed())).json();
    expect(body2.billing.provider).toBeNull();
    expect(body2.billing.managedIn).toBeNull();
  });
});
