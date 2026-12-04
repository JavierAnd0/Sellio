import { describe, expect, it } from 'vitest';

import { STAMP_ICON_CATALOG } from './builder-catalog';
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
});
