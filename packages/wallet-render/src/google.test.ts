import { describe, expect, it } from 'vitest';

import { resolveWalletDesign } from './design';
import { buildGoogleFront, buildGoogleProgress } from './google';

const stamps = resolveWalletDesign({ cardType: 'stamps', palette: 'amber', stampIcon: 'croissant' }, '#E8341A');
const points = resolveWalletDesign({ cardType: 'points' }, '#E8341A');
const base = { slug: 'ana-1', cardsBase: 'https://cards.sellio.app', pointsForReward: 10 };

describe('buildGoogleFront', () => {
  it('matches the Apple pass and the builder preview for stamp cards', () => {
    const f = buildGoogleFront({
      ...base,
      design: stamps,
      points: 3,
      rewardDescription: 'Un croissant',
      customerName: 'Ana García',
      businessName: 'La Boulangerie',
      hasLogo: true,
    });
    expect(f.cardTitle.defaultValue.value).toBe('La Boulangerie');
    expect(f.header.defaultValue.value).toBe('3 / 10 sellos');
    expect(f.subheader.defaultValue.value).toBe('Te faltan 7 sellos para tu premio');
    expect(f.hexBackgroundColor).toBe(stamps.background);
    expect(f.heroImage?.sourceUri.uri).toBe('https://cards.sellio.app/api/wallet/google/ana-1/strip?v=3-10');
    expect(f.logo?.sourceUri.uri).toBe('https://cards.sellio.app/api/wallet/google/ana-1/logo');
    expect(f.textModulesData).toEqual([
      { id: 'reward', header: 'Premio', body: 'Un croissant' },
      { id: 'holder', header: 'Titular', body: 'Ana García' },
    ]);
    expect(f.barcodeAltText).toBe('Escanea para sumar sellos');
  });

  it('leaves the logo out when the merchant has none (Google shows the name)', () => {
    const f = buildGoogleFront({ ...base, design: stamps, points: 0, rewardDescription: null, customerName: null, businessName: 'X', hasLogo: false });
    expect(f.logo).toBeUndefined();
    expect(f.textModulesData[1]!.body).toBe('Cliente Sellio');
  });

  it('says the reward is ready at the goal', () => {
    const p = buildGoogleProgress({ ...base, design: stamps, points: 12 });
    expect(p.header.defaultValue.value).toBe('10 / 10 sellos');
    expect(p.subheader.defaultValue.value).toMatch(/PREMIO LISTO/);
  });

  it('uses points wording on points cards', () => {
    const p = buildGoogleProgress({ ...base, design: points, points: 4 });
    expect(p.header.defaultValue.value).toBe('4 / 10 puntos');
    expect(p.subheader.defaultValue.value).toBe('Te faltan 6 puntos para tu premio');
  });

  it('changes the strip URL when the count changes, so Google does not show a stale one', () => {
    const a = buildGoogleProgress({ ...base, design: stamps, points: 3 }).heroImage?.sourceUri.uri;
    const b = buildGoogleProgress({ ...base, design: stamps, points: 4 }).heroImage?.sourceUri.uri;
    expect(a).not.toBe(b);
  });
});
