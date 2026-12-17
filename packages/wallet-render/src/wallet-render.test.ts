import { describe, expect, it } from 'vitest';

import {
  rewardsListText,
  FADED_OPACITY,
  MAX_STAMP_ICONS,
  READY_LABEL,
  STAMP_ICON_NODES,
  STRIP_PT,
  barcodeAltText,
  buildFrontFields,
  buildStripSvg,
  contrastRatio,
  layoutStrip,
  resolveWalletDesign,
  walletBusinessName,
} from './index';

const CATALOG_IDS = [
  'check',
  'star',
  'heart',
  'gift',
  'crown',
  'gem',
  'shield',
  'flame',
  'zap',
  'coffee',
  'croissant',
  'cup-soda',
  'ice-cream',
  'cake',
  'bean',
  'milk',
  'cookie',
  'utensils',
  'pizza',
  'chef-hat',
  'sandwich',
  'beef',
  'fish',
  'salad',
  'soup',
  'scissors',
  'sparkles',
  'flower',
  'droplets',
  'wind',
  'smile',
  'moon',
  'sun',
  'shopping-bag',
  'tag',
  'shirt',
  'glasses',
  'watch',
  'footprints',
  'dumbbell',
  'bike',
  'trophy',
  'music',
  'headphones',
  'gamepad2',
  'camera',
  'car',
  'plane',
  'home',
  'leaf',
  'globe',
  'rocket',
  'graduation-cap',
  'book-open',
  'pencil',
  'laptop',
  'smartphone',
  'heart-pulse',
  'pill',
  'stethoscope',
  'banknote',
  'credit-card',
  'coins',
  'paw-print',
  'bird',
  'rabbit',
  'popcorn',
  'film',
  'dices',
  'map-pin',
  'bus',
  'train',
  'palette',
  'brush',
  'mountain',
  'trees',
  'wheat',
  'apple',
  'wine',
  'beer',
  'candy',
  'lollipop',
  'hammer',
  'wrench',
  'baby',
  'waves',
];

describe('stamp icons', () => {
  it('has an SVG path for every builder stamp icon', () => {
    for (const id of CATALOG_IDS) expect(STAMP_ICON_NODES[id], id).toBeDefined();
  });

  it('falls back to the check for custom images and unknown ids', () => {
    expect(resolveWalletDesign({ stampIcon: 'custom', customStampUrl: 'https://x/y.png' }, '#E8341A').stampIcon).toBe(
      'check',
    );
    expect(resolveWalletDesign({ stampIcon: 'toucan' }, '#E8341A').stampIcon).toBe('check');
    expect(resolveWalletDesign({ stampIcon: 'coffee' }, '#E8341A').stampIcon).toBe('coffee');
  });
});

describe('resolveWalletDesign', () => {
  it('uses the merchant color for the coral palette and the palette primary otherwise', () => {
    expect(resolveWalletDesign({ palette: 'coral' }, '#123456').background).toBe('#123456');
    expect(resolveWalletDesign({ palette: 'indigo' }, '#123456').background).toBe('#5B3FE8');
    expect(resolveWalletDesign({ palette: 'coral', primaryColor: '#00ff00' }, '#123456').background).toBe('#00FF00');
  });

  it('prefers the custom gradient, then the custom primary (same order as the builder)', () => {
    expect(
      resolveWalletDesign(
        {
          palette: 'teal',
          customPrimary: '#111111',
          customGradient: { primary: '#abcdef' },
        },
        '#E8341A',
      ).background,
    ).toBe('#ABCDEF');
    expect(resolveWalletDesign({ palette: 'teal', customPrimary: '#222222' }, '#E8341A').background).toBe('#222222');
  });

  it('switches to dark text on very light backgrounds', () => {
    expect(resolveWalletDesign({ customPrimary: '#F5F0E6' }, '#E8341A').foreground).toBe('#111111');
    const coral = resolveWalletDesign(null, '#E8341A');
    expect(coral.foreground).toBe('#FFFFFF');
    expect(contrastRatio(coral.background, coral.foreground)).toBeGreaterThan(3);
  });

  it('defaults to a stamps card and treats the stars display as filled stars', () => {
    expect(resolveWalletDesign({}, '#E8341A').cardType).toBe('stamps');
    const stars = resolveWalletDesign({ pointsStyle: 'stars', stampIcon: 'coffee' }, '#E8341A');
    expect(stars).toMatchObject({ stampIcon: 'star', filledIcon: true });
  });
});

describe('layoutStrip', () => {
  it('draws one stamp per point needed, earned first', () => {
    const layout = layoutStrip('stamps', 3, 10);
    expect(layout.kind).toBe('stamps');
    if (layout.kind !== 'stamps') return;
    expect(layout.slots).toHaveLength(10);
    expect(layout.slots.filter((s) => s.earned)).toHaveLength(3);
    expect(layout.slots.slice(0, 3).every((s) => s.earned)).toBe(true);
    expect(layout).toMatchObject({ rows: 2, cols: 5 });
  });

  it('uses one row up to 6 stamps and two rows up to 12', () => {
    expect(layoutStrip('stamps', 0, 6)).toMatchObject({ rows: 1, cols: 6 });
    expect(layoutStrip('stamps', 0, 7)).toMatchObject({ rows: 2, cols: 4 });
    expect(layoutStrip('stamps', 0, MAX_STAMP_ICONS)).toMatchObject({
      rows: 2,
      cols: 6,
    });
  });

  it('keeps every stamp inside the strip', () => {
    for (const total of [1, 3, 5, 8, 10, 12]) {
      for (const shape of ['square', 'pill'] as const) {
        const layout = layoutStrip('stamps', 1, total, shape);
        if (layout.kind !== 'stamps') throw new Error('expected stamps');
        for (const s of layout.slots) {
          const half = (s.size * (shape === 'pill' ? 1.5 : 1)) / 2;
          expect(s.cx - half).toBeGreaterThanOrEqual(0);
          expect(s.cx + half).toBeLessThanOrEqual(STRIP_PT.width);
          expect(s.cy - s.size / 2).toBeGreaterThanOrEqual(0);
          expect(s.cy + s.size / 2).toBeLessThanOrEqual(STRIP_PT.height);
        }
      }
    }
  });

  it('switches to a progress bar above 12 stamps instead of drawing hundreds of icons', () => {
    const layout = layoutStrip('stamps', 25, 100);
    expect(layout).toMatchObject({
      kind: 'progress',
      earned: 25,
      total: 100,
      ratio: 0.25,
    });
  });

  it('clamps the count to the reward and ignores negatives', () => {
    const over = layoutStrip('stamps', 15, 10);
    if (over.kind !== 'stamps') throw new Error('expected stamps');
    expect(over.slots.every((s) => s.earned)).toBe(true);
    const neg = layoutStrip('stamps', -2, 4);
    if (neg.kind !== 'stamps') throw new Error('expected stamps');
    expect(neg.slots.some((s) => s.earned)).toBe(false);
  });

  it('gives points cards no strip', () => {
    expect(layoutStrip('points', 40, 100)).toEqual({ kind: 'none' });
  });
});

describe('buildStripSvg', () => {
  const design = resolveWalletDesign({ stampIcon: 'coffee', stampShape: 'circle' }, '#E8341A');

  it('is sized in pixels for the scale with a 375×123 pt viewBox', () => {
    const svg = buildStripSvg({ design, points: 3, pointsForReward: 10 }, 2)!;
    expect(svg).toContain('width="750" height="246" viewBox="0 0 375 123"');
  });

  it('draws earned stamps solid and the rest faded', () => {
    const svg = buildStripSvg({ design, points: 3, pointsForReward: 10 })!;
    expect(svg.match(new RegExp(`<g opacity="${FADED_OPACITY}">`, 'g'))).toHaveLength(7);
    expect(svg.match(/<circle [^>]*fill="#FFFFFF"/g)).toHaveLength(3);
  });

  it('has no text, so the server PNG does not depend on installed fonts', () => {
    expect(buildStripSvg({ design, points: 30, pointsForReward: 50 })).not.toContain('<text');
  });

  it('returns null for points cards', () => {
    expect(
      buildStripSvg({
        design: { ...design, cardType: 'points' },
        points: 3,
        pointsForReward: 10,
      }),
    ).toBeNull();
  });
});

describe('buildFrontFields', () => {
  const base = {
    cardType: 'stamps' as const,
    rewardDescription: 'Bowl gratis',
    customerName: 'Ana',
  };

  it('leaves the primary field empty on stamp cards so the strip stays readable', () => {
    const f = buildFrontFields({ ...base, points: 3, pointsForReward: 10 });
    expect(f.primaryFields).toEqual([]);
    expect(f.headerFields[0]).toMatchObject({
      label: 'SELLOS',
      value: '3 / 10',
    });
    expect(f.secondaryFields[0]).toMatchObject({
      label: 'TE FALTAN',
      value: '7 sellos para tu premio',
    });
    expect(f.auxiliaryFields.map((x) => x.value)).toEqual(['Bowl gratis', 'Ana']);
  });

  it('says the reward is ready when nothing is missing', () => {
    const f = buildFrontFields({ ...base, points: 10, pointsForReward: 10 });
    expect(f.secondaryFields[0]?.label).toBe(READY_LABEL);
    expect(f.secondaryFields[0]?.value).toBe('Reclámalo en tu próxima visita');
  });

  it('uses the singular for one missing stamp or point', () => {
    expect(buildFrontFields({ ...base, points: 9, pointsForReward: 10 }).secondaryFields[0]?.value).toBe(
      '1 sello para tu premio',
    );
    expect(
      buildFrontFields({
        ...base,
        cardType: 'points',
        points: 99,
        pointsForReward: 100,
      }).secondaryFields[0]?.value,
    ).toBe('1 punto para tu premio');
  });

  it('puts the points count in the primary field on points cards', () => {
    const f = buildFrontFields({
      ...base,
      cardType: 'points',
      points: 70,
      pointsForReward: 100,
      customerName: null,
    });
    expect(f.primaryFields).toEqual([{ key: 'points', label: 'PUNTOS', value: '70 / 100' }]);
    expect(f.headerFields).toEqual([]);
    expect(f.auxiliaryFields[1]?.value).toBe('Cliente Sellio');
  });
});

describe('walletBusinessName', () => {
  it('uses the builder name unless it is the placeholder', () => {
    expect(walletBusinessName({ businessName: 'Amazonía açaí bowls' }, 'Amazonia SAS')).toBe('Amazonía açaí bowls');
    expect(walletBusinessName({ businessName: 'Tu Negocio' }, 'Amazonia SAS')).toBe('Amazonia SAS');
    expect(walletBusinessName(null, null)).toBe('Sellio');
  });
});

describe('barcodeAltText', () => {
  it('says stamps or points to match the card', () => {
    expect(barcodeAltText('stamps')).toBe('Escanea para sumar sellos');
    expect(barcodeAltText('points')).toBe('Escanea para sumar puntos');
  });
});

describe('custom stamp image (Elite)', () => {
  const url = 'https://proj.supabase.co/storage/v1/object/public/card-assets/org1/stamps/a.png';

  it('carries the uploaded image URL only for the custom icon', () => {
    expect(resolveWalletDesign({ stampIcon: 'custom', customStampUrl: url }, '#E8341A').stampImageUrl).toBe(url);
    expect(resolveWalletDesign({ stampIcon: 'coffee', customStampUrl: url }, '#E8341A').stampImageUrl).toBeNull();
    // Las data: URL que guardaba la web no van al pase.
    expect(resolveWalletDesign({ stampIcon: 'custom', customStampUrl: 'data:image/png;base64,AAA' }, '#E8341A').stampImageUrl).toBeNull();
    // Con estrellas manda la estrella.
    expect(resolveWalletDesign({ stampIcon: 'custom', customStampUrl: url, pointsStyle: 'stars' }, '#E8341A').stampImageUrl).toBeNull();
  });

  it('draws the image instead of the icon when the strip gets a validated href', () => {
    const design = resolveWalletDesign({ stampIcon: 'custom', customStampUrl: url, cardType: 'stamps' }, '#E8341A');
    const svg = buildStripSvg({ design, points: 2, pointsForReward: 5, stampImageHref: 'data:image/png;base64,QUJD' })!;
    expect(svg.match(/<image /g)).toHaveLength(5);
    expect(svg).toContain('href="data:image/png;base64,QUJD"');
    // Sin la imagen validada, el sello cae al check.
    expect(buildStripSvg({ design, points: 2, pointsForReward: 5 })).not.toContain('<image ');
  });
});

describe('rewardsListText', () => {
  it('names the unit of the card type', () => {
    const extra = [{ points: 12, description: 'Desayuno' }];
    expect(rewardsListText({ points: 10, description: 'Café' }, extra, 'stamps')).toBe('10 sellos: Café\n12 sellos: Desayuno');
    expect(rewardsListText({ points: 10, description: 'Café' }, extra, 'points')).toBe('10 puntos: Café\n12 puntos: Desayuno');
  });
});
