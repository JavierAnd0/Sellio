import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { QrPoster, loadQrPosterData } from './qr-poster';

const card = { name: 'Club Aurora', rewardDescription: 'Un café gratis', pointsPerCheckin: 1, pointsForReward: 10, design: { qrStyle: 'logo' } };
const org = { name: 'Café Aurora', slug: 'cafe-aurora', logoUrl: 'https://proj.supabase.co/storage/v1/object/public/logos/a.png', primaryColor: '#E8341A', plan: 'free' as const, trialEndsAt: new Date('2020-01-01') };

describe('QrPoster', () => {
  it('renders the QR, the logo in the center for qrStyle logo and "Hecho con Sellio" on free', async () => {
    const data = await loadQrPosterData(card, org);
    expect(data.qrCodeDataUrl).toMatch(/^data:image\/png;base64,/);
    const html = renderToStaticMarkup(<QrPoster {...data} />);
    expect(html).toContain('Club Aurora');
    expect(html).toContain('Junta 10 sellos y te llevas');
    // Cabecera y centro del QR (qrStyle logo).
    expect(html.match(/<img[^>]+a\.png/g)?.length).toBe(2);
    expect(html).toContain('Hecho con Sellio');
  });

  it('hides the Sellio brand on paid plans', async () => {
    const data = await loadQrPosterData({ ...card, design: {} }, { ...org, plan: 'basic' });
    expect(renderToStaticMarkup(<QrPoster {...data} />)).not.toContain('Hecho con Sellio');
  });
});
