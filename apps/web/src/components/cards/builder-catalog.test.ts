import { describe, expect, it } from 'vitest';

import { STAMP_ICON_NODES, WALLET_PALETTES } from '@sellio/wallet-render';

import { BASE_PALETTES, STAMP_ICON_CATALOG } from './builder-catalog';
import * as renderer from './card-renderer';

describe('builder catalog', () => {
  it('STAMP_ICON_CATALOG mirrors STAMP_ICONS_EXTENDED without the icon component', () => {
    expect(STAMP_ICON_CATALOG).toEqual(
      renderer.STAMP_ICONS_EXTENDED.map(({ id, label, tier, category }) => ({ id, label, tier, category })),
    );
  });

  it('card-renderer re-exports the catalog constants unchanged', async () => {
    const catalog = await import('./builder-catalog');
    for (const name of ['TEMPLATES', 'FONTS', 'BASE_PALETTES', 'GRADIENT_STYLES', 'POINTS_STYLES', 'STAMP_SHAPES', 'SPECIAL_EFFECTS', 'TIER_ORDER', 'canUse'] as const) {
      expect(renderer[name]).toBe(catalog[name]);
    }
  });

  it('the Wallet pass knows the same palettes as the builder', () => {
    expect(Object.fromEntries(BASE_PALETTES.map((p) => [p.id, { primary: p.primary, dark: p.dark }]))).toEqual(WALLET_PALETTES);
  });

  it('every stamp icon except the uploaded image has an SVG path for the Wallet strip', () => {
    const missing = STAMP_ICON_CATALOG.filter((i) => i.id !== 'custom' && !STAMP_ICON_NODES[i.id]).map((i) => i.id);
    expect(missing).toEqual([]);
  });
});
