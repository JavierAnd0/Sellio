import { beforeEach, describe, expect, it, vi } from 'vitest';

import analyticsFixture from '../../../../../../../../docs/api/mobile-v1/fixtures/analytics.json';

const getMobileContext = vi.fn();
const loadAnalytics = vi.fn();

vi.mock('@/lib/mobile/context', () => ({ getMobileContext }));
vi.mock('@/lib/analytics/compute', () => ({ loadAnalytics }));

const dbStub = {};
function ctx(org: Record<string, unknown> = {}, role = 'owner') {
  return {
    ok: true,
    ctx: { db: dbStub, user: { id: 'u1', email: 'a@b.co', fullName: null }, org: { id: 'org1', plan: 'elite', ...org }, role },
  };
}
const req = () =>
  new Request('https://app.sellio.test/api/mobile/v1/analytics', { headers: { authorization: 'Bearer t' } });

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  getMobileContext.mockResolvedValue(ctx());
  loadAnalytics.mockResolvedValue(analyticsFixture);
});

describe('GET /analytics', () => {
  it('returns the summary with the shape of the fixture', async () => {
    const { GET } = await import('./route');
    const res = await GET(req());
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(Object.keys(json).sort()).toEqual(Object.keys(analyticsFixture).sort());
    expect(loadAnalytics).toHaveBeenCalledWith(dbStub, 'org1', expect.any(Date));
  });

  it('returns 403 plan_required for basic', async () => {
    getMobileContext.mockResolvedValue(ctx({ plan: 'basic' }));
    const { GET } = await import('./route');
    const res = await GET(req());
    expect(res.status).toBe(403);
    expect((await res.json()).error).toEqual({
      code: 'plan_required',
      message: 'Las estadísticas avanzadas son del plan Elite.',
    });
    expect(loadAnalytics).not.toHaveBeenCalled();
  });

  it('allows a free org during its Elite trial, and blocks it after', async () => {
    getMobileContext.mockResolvedValue(ctx({ plan: 'free', trialEndsAt: new Date(Date.now() + 86_400_000) }));
    const { GET } = await import('./route');
    expect((await GET(req())).status).toBe(200);
    getMobileContext.mockResolvedValue(ctx({ plan: 'free', trialEndsAt: new Date(Date.now() - 86_400_000) }));
    expect((await GET(req())).status).toBe(403);
  });

  it('allows enterprise', async () => {
    getMobileContext.mockResolvedValue(ctx({ plan: 'enterprise' }));
    const { GET } = await import('./route');
    expect((await GET(req())).status).toBe(200);
  });

  it('returns 403 forbidden for cashiers', async () => {
    getMobileContext.mockResolvedValue(ctx({}, 'cashier'));
    const { GET } = await import('./route');
    const res = await GET(req());
    expect(res.status).toBe(403);
    expect((await res.json()).error.code).toBe('forbidden');
  });

  it('returns 500 instead of zeros when a query fails', async () => {
    loadAnalytics.mockRejectedValue(new Error('boom'));
    const { GET } = await import('./route');
    const res = await GET(req());
    expect(res.status).toBe(500);
    expect((await res.json()).error.code).toBe('server_error');
  });

  it('passes through the auth failure response', async () => {
    getMobileContext.mockResolvedValue({ ok: false, response: new Response('x', { status: 401 }) });
    const { GET } = await import('./route');
    expect((await GET(req())).status).toBe(401);
  });
});
