import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { STAMP_ICON_NODES } from '@sellio/wallet-render';

import { BUSINESS_PRESETS, TEMPLATES, canUse, optionTier } from '@/components/cards/builder-catalog';

const FIXTURE = fileURLToPath(new URL('../../../../../../../../docs/api/mobile-v1/fixtures/catalog.json', import.meta.url));

const getMobileContext = vi.fn();
vi.mock('@/lib/mobile/context', () => ({ getMobileContext }));

beforeEach(() => {
  vi.clearAllMocks();
  getMobileContext.mockResolvedValue({ ok: true, ctx: {} });
});

async function fetchCatalog() {
  const { GET } = await import('./route');
  const res = await GET(new Request('https://x.test/api/mobile/v1/catalog'));
  expect(res.status).toBe(200);
  return res.json();
}

describe('GET /catalog', () => {
  it('matches the documented fixture exactly (UPDATE_FIXTURES=1 rewrites it)', async () => {
    const json = await fetchCatalog();
    if (process.env.UPDATE_FIXTURES === '1') writeFileSync(FIXTURE, `${JSON.stringify(json, null, 2)}\n`);
    expect(json).toEqual(JSON.parse(readFileSync(FIXTURE, 'utf8')));
  });

  it('keeps the legacy fonts list for old app versions', async () => {
    const json = await fetchCatalog();
    expect(json.fonts.length).toBeGreaterThan(0);
  });

  it('sends every stamp icon with its category and lucide nodes (custom has none)', async () => {
    const json = await fetchCatalog();
    expect(json.stampIcons[0]).toMatchObject({ id: 'check', label: 'Check', tier: 'free', category: 'Genéricos' });
    expect(json.stampIcons[0].nodes).toEqual([['path', { d: 'M20 6 9 17l-5-5' }]]);
    for (const icon of json.stampIcons) {
      expect(icon.nodes).toEqual(icon.id === 'custom' ? [] : STAMP_ICON_NODES[icon.id]);
    }
  });

  it('includes presets without the old font, with the tier of their highest option', async () => {
    const json = await fetchCatalog();
    expect(json.businessPresets).toHaveLength(BUSINESS_PRESETS.length);
    for (const preset of json.businessPresets) {
      expect(preset.design).not.toHaveProperty('font');
      for (const [key, value] of Object.entries(preset.design)) {
        expect(canUse(preset.tier, optionTier(key, value))).toBe(true);
      }
    }
    const gym = json.businessPresets.find((p: { id: string }) => p.id === 'gym');
    expect(gym).toMatchObject({ cardType: 'stamps', tier: 'elite', design: { template: 'carbon' } });
  });

  it('includes badge options, patterns with tiers, combos, QR styles and custom/free options', async () => {
    const json = await fetchCatalog();
    expect(json.badgeOptions[0]).toBe('Cliente VIP');
    expect(json.badgeMaxLength).toBe(24);
    expect(json.patterns).toContainEqual({ id: 'dots', label: 'Puntos', tier: 'elite' });
    expect(json.patterns[0]).toEqual({ id: 'none', label: 'Sin patrón', tier: 'free' });
    expect(json.gradientCombos).toHaveLength(8);
    expect(json.qrStyles.map((q: { id: string }) => q.id)).toEqual(['simple', 'colored', 'logo']);
    expect(json.customLayouts.map((q: { id: string }) => q.id)).toEqual(['stack', 'centered', 'split']);
    expect(json.customElements).toHaveLength(6);
    expect(json.freeElements.front.map((e: { id: string }) => e.id)).toEqual(['biz', 'cardname', 'logo', 'points', 'member', 'qr']);
    expect(json.defaults).toMatchObject({ template: 'classic', badgeText: 'Cliente VIP', stampShape: 'square' });
    expect(json.templates).toEqual(TEMPLATES);
  });

  it('returns 401 without a session', async () => {
    getMobileContext.mockResolvedValue({ ok: false, response: Response.json({}, { status: 401 }) });
    const { GET } = await import('./route');
    expect((await GET(new Request('https://x.test'))).status).toBe(401);
  });
});
