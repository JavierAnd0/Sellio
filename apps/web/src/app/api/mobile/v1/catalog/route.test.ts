import { beforeEach, describe, expect, it, vi } from 'vitest';

import fixture from '../../../../../../../../docs/api/mobile-v1/fixtures/catalog.json';

const getMobileContext = vi.fn();
vi.mock('@/lib/mobile/context', () => ({ getMobileContext }));

beforeEach(() => {
  vi.clearAllMocks();
  getMobileContext.mockResolvedValue({ ok: true, ctx: {} });
});

describe('GET /catalog', () => {
  it('returns every builder list, with no icon components', async () => {
    const { GET } = await import('./route');
    const res = await GET(new Request('https://x.test/api/mobile/v1/catalog'));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(Object.keys(json).sort()).toEqual(Object.keys(fixture).sort());
    for (const key of Object.keys(fixture) as Array<keyof typeof fixture>) {
      expect(json[key].length).toBeGreaterThan(0);
      expect(Object.keys(json[key][0]).sort()).toEqual(Object.keys(fixture[key][0]!).sort());
    }
    expect(json.stampIcons[0]).toEqual({ id: 'check', label: 'Check', tier: 'free', category: 'Genéricos' });
  });

  it('returns 401 without a session', async () => {
    getMobileContext.mockResolvedValue({ ok: false, response: Response.json({}, { status: 401 }) });
    const { GET } = await import('./route');
    expect((await GET(new Request('https://x.test'))).status).toBe(401);
  });
});
