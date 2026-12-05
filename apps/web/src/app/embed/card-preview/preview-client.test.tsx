import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { PreviewContent, type PreviewPayload } from './preview-client';

const LOGO = 'https://proj.supabase.co/storage/v1/object/public/logos/aurora.png';

const render = (payload: PreviewPayload) =>
  renderToStaticMarkup(createElement(PreviewContent, { payload, urlView: 'card', width: 340, walletWidth: 300 }));

describe('embed card preview', () => {
  it('shows the org name and logo in the Wallet view, like the real pass', () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://proj.supabase.co';
    const html = render({
      design: { cardType: 'stamps', businessName: 'Tu Negocio' },
      primaryColor: '#E8341A',
      side: 'front',
      view: 'wallet',
      pointsForReward: 10,
      rewardDescription: 'Un café gratis',
      orgName: 'Café Aurora',
      logoUrl: LOGO,
    });
    expect(html).toContain('Café Aurora');
    expect(html).not.toContain('Tu Negocio');
    expect(html).toContain(`src="${LOGO}"`);
    expect(html).toContain('Escanea para sumar sellos');
  });

  it('keeps rendering the card when an older app sends no view', () => {
    const html = render({ design: { businessName: 'Café Aurora' }, primaryColor: '#E8341A', side: 'front' });
    expect(html).not.toContain('Escanea para sumar');
  });
});
