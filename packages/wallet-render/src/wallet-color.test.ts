import { describe, expect, it } from 'vitest';

import { WALLET_PALETTES, walletColor } from './design';

describe('walletColor', () => {
  it('uses the palette the builder saves, not the merchant color', () => {
    expect(walletColor({ palette: 'amber' }, '#E8341A')).toBe(WALLET_PALETTES.amber!.primary);
  });

  it('uses a custom color when the merchant picked one', () => {
    expect(walletColor({ palette: 'amber', customPrimary: '#123456' }, '#E8341A')).toBe('#123456');
  });

  it('falls back to the merchant color for the coral palette or no design', () => {
    expect(walletColor({ palette: 'coral' }, '#1E6B47')).toBe('#1E6B47');
    expect(walletColor(null, '#1E6B47')).toBe('#1E6B47');
  });
});
