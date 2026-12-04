import { beforeEach, describe, expect, it, vi } from 'vitest';

import homeFixture from '../../../../../../../../docs/api/mobile-v1/fixtures/home.json';

const getMobileContext = vi.fn();
const loadHomeData = vi.fn();
const findByOrg = vi.fn();

vi.mock('@/lib/mobile/context', () => ({ getMobileContext }));
vi.mock('@/lib/dashboard/home-data', () => ({ loadHomeData }));
vi.mock('@sellio/db/repositories', () => ({
  SupabaseCardRepository: class { findByOrg = findByOrg; },
}));

const dbStub = {};
function ctx(role = 'owner') {
  return { ok: true, ctx: { db: dbStub, user: { id: 'u1', email: 'a@b.co', fullName: null }, org: { id: 'org1' }, role } };
}
const req = () =>
  new Request('https://app.sellio.test/api/mobile/v1/home', { headers: { authorization: 'Bearer t' } });

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  getMobileContext.mockResolvedValue(ctx());
  findByOrg.mockResolvedValue([{ id: 'c1' }, { id: 'c2' }]);
  loadHomeData.mockResolvedValue({
    ...homeFixture,
    recent: homeFixture.recent!.map((r) => ({ ...r, createdAt: new Date(r.createdAt) })),
  });
});

describe('GET /home', () => {
  it('serializes HomeData with ISO dates in the fixture shape', async () => {
    const { GET } = await import('./route');
    const res = await GET(req());
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(homeFixture);
  });

  it('loads data with the bearer client, card ids and Bogota time zone', async () => {
    const { GET } = await import('./route');
    await GET(req());
    expect(findByOrg).toHaveBeenCalledWith('org1', dbStub);
    expect(loadHomeData).toHaveBeenCalledWith(dbStub, {
      orgId: 'org1',
      cardIds: ['c1', 'c2'],
      timeZone: 'America/Bogota',
      now: expect.any(Date),
    });
  });

  it('keeps null figures as null', async () => {
    loadHomeData.mockResolvedValue({ ...homeFixture, visitsToday: null, recent: null, hasEarnedPoints: null });
    const { GET } = await import('./route');
    const json = await (await GET(req())).json();
    expect(json.visitsToday).toBeNull();
    expect(json.recent).toBeNull();
  });

  it('returns 403 forbidden for cashiers', async () => {
    getMobileContext.mockResolvedValue(ctx('cashier'));
    const { GET } = await import('./route');
    const res = await GET(req());
    expect(res.status).toBe(403);
    expect((await res.json()).error).toEqual({ code: 'forbidden', message: 'Tu rol no tiene acceso a estas cifras.' });
    expect(loadHomeData).not.toHaveBeenCalled();
  });

  it('returns 500 when loading fails', async () => {
    findByOrg.mockRejectedValue(new Error('boom'));
    const { GET } = await import('./route');
    const res = await GET(req());
    expect(res.status).toBe(500);
    expect((await res.json()).error.code).toBe('server_error');
  });
});
