import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { WalletPassPreview, sampleProgress } from './wallet-pass-preview';

const props = {
  design: { cardType: 'stamps', palette: 'violet', stampIcon: 'coffee', businessName: 'Amazonía açaí bowls' },
  merchantPrimary: '#E8341A',
  pointsForReward: 10,
  rewardDescription: 'Bowl gratis',
};
const render = (extra: Record<string, unknown> = {}) =>
  renderToStaticMarkup(createElement(WalletPassPreview, { ...props, ...extra }));

describe('WalletPassPreview', () => {
  it('shows about 3 of 10 stamps earned with the same fields as the real pass', () => {
    expect(sampleProgress(10)).toBe(3);
    const html = render();
    expect(html).toContain('Amazonía açaí bowls');
    expect(html).toContain('3 / 10');
    expect(html).toContain('7 sellos para tu premio');
    expect(html).toContain('Bowl gratis');
    expect(html).toContain('Ana García');
    expect(html).toContain('data:image/svg+xml');
    expect(html).toContain('background:#9B3FE8');
  });

  it('has no strip and a big points field on points cards', () => {
    const html = render({ design: { ...props.design, cardType: 'points' }, pointsForReward: 100 });
    expect(html).not.toContain('data:image/svg+xml');
    expect(html).toContain('30 / 100');
  });

  it('only shows a logo the pass can actually download', () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://proj.supabase.co';
    expect(render({ logoUrl: 'https://cdn.example.com/logo.png' })).not.toContain('cdn.example.com');
    expect(render({ logoUrl: 'https://proj.supabase.co/storage/v1/object/public/logos/a.png' })).toContain(
      'proj.supabase.co/storage',
    );
  });
});
