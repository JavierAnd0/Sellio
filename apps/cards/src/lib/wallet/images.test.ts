import sharp from 'sharp';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { resolveWalletDesign } from '@sellio/wallet-render';

import { clearPassImageCaches, renderStripPngs } from './images';

const SUPABASE = 'https://proj.supabase.co';
const STAMP = `${SUPABASE}/storage/v1/object/public/card-assets/org1/stamps/a.png`;

async function redPng(): Promise<Buffer> {
  return sharp({ create: { width: 40, height: 40, channels: 4, background: { r: 255, g: 0, b: 0, alpha: 1 } } }).png().toBuffer();
}

beforeEach(() => clearPassImageCaches());

describe('renderStripPngs with a custom stamp (Elite)', () => {
  it('downloads the uploaded image with the logo rules and draws it in the strip', async () => {
    const png = await redPng();
    const fetchImpl = vi.fn(async () => new Response(new Uint8Array(png), { headers: { 'content-type': 'image/png' } }));
    const design = resolveWalletDesign({ cardType: 'stamps', stampIcon: 'custom', customStampUrl: STAMP }, '#1A1A1A');
    const withImage = await renderStripPngs({ design, points: 3, pointsForReward: 5 }, { supabaseUrl: SUPABASE, fetchImpl });
    expect(fetchImpl).toHaveBeenCalledWith(STAMP, expect.objectContaining({ redirect: 'error' }));

    clearPassImageCaches();
    const failing = vi.fn(async () => new Response('nope', { status: 404 }));
    const fallback = await renderStripPngs({ design, points: 3, pointsForReward: 5 }, { supabaseUrl: SUPABASE, fetchImpl: failing });
    expect(withImage!['strip.png']!.equals(fallback!['strip.png']!)).toBe(false);
  });

  it('never fetches an image outside the project Storage', async () => {
    const fetchImpl = vi.fn();
    const design = resolveWalletDesign({ cardType: 'stamps', stampIcon: 'custom', customStampUrl: 'https://evil.test/x.png' }, '#1A1A1A');
    const out = await renderStripPngs({ design, points: 1, pointsForReward: 5 }, { supabaseUrl: SUPABASE, fetchImpl });
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(out!['strip.png']).toBeInstanceOf(Buffer);
  });
});
