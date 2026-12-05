import { describe, expect, it } from 'vitest';

import { resolveWalletDesign, walletExtras } from './design';
import { buildFrontFields } from './fields';
import { buildGoogleFront } from './google';

const base = { cardType: 'stamps' as const, points: 3, pointsForReward: 10, rewardDescription: 'Un tinto', customerName: 'Ana' };

describe('member number and badge on the pass', () => {
  it('reads the builder toggles', () => {
    expect(walletExtras({ showMemberNum: true, showBadge: true, badgeText: ' Cliente VIP ' })).toEqual({ showMemberNumber: true, badge: 'Cliente VIP' });
    expect(walletExtras({ showBadge: false, badgeText: 'VIP' })).toEqual({ showMemberNumber: false, badge: null });
    expect(walletExtras(null)).toEqual({ showMemberNumber: false, badge: null });
  });

  it('Apple: member number next to what is left, badge as the holder label', () => {
    const f = buildFrontFields({ ...base, memberNumber: 42, badge: 'Cliente VIP' });
    expect(f.secondaryFields.map((x) => [x.label, x.value])).toEqual([
      ['TE FALTAN', '7 sellos para tu premio'],
      ['MIEMBRO', 'N.º 42'],
    ]);
    expect(f.auxiliaryFields[1]).toMatchObject({ label: 'CLIENTE VIP', value: 'Ana' });
  });

  it('Apple: unchanged when both are off', () => {
    const f = buildFrontFields(base);
    expect(f.secondaryFields).toHaveLength(1);
    expect(f.auxiliaryFields[1]!.label).toBe('TITULAR');
  });

  it('Google: same data in the text modules', () => {
    const g = buildGoogleFront({
      ...base,
      slug: 's',
      design: resolveWalletDesign(null, '#E8341A'),
      businessName: 'Café',
      cardsBase: 'https://cards.sellio.app',
      hasLogo: false,
      memberNumber: 42,
      badge: 'Cliente VIP',
    });
    expect(g.textModulesData).toEqual([
      { id: 'reward', header: 'Premio', body: 'Un tinto' },
      { id: 'holder', header: 'Cliente VIP', body: 'Ana' },
      { id: 'member', header: 'Miembro', body: 'N.º 42' },
    ]);
  });
});
