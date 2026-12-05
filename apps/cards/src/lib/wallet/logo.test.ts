import { describe, expect, it, vi } from 'vitest';

import { fetchLogo, isAllowedLogoUrl, renderLogoImages } from './logo';

const SUPABASE = 'https://proj.supabase.co';
const OK_URL = `${SUPABASE}/storage/v1/object/public/logos/a.png`;

describe('isAllowedLogoUrl', () => {
  it('only allows the project Supabase public storage', () => {
    expect(isAllowedLogoUrl(OK_URL, SUPABASE)).toBe(true);
    expect(isAllowedLogoUrl(`${SUPABASE}/storage/v1/render/image/public/logos/a.png`, SUPABASE)).toBe(true);
  });

  it('rejects missing, malformed and foreign URLs', () => {
    expect(isAllowedLogoUrl(null, SUPABASE)).toBe(false);
    expect(isAllowedLogoUrl('', SUPABASE)).toBe(false);
    expect(isAllowedLogoUrl('not a url', SUPABASE)).toBe(false);
    expect(isAllowedLogoUrl(OK_URL, undefined)).toBe(false);
    expect(isAllowedLogoUrl('https://evil.example/storage/v1/object/public/a.png', SUPABASE)).toBe(false);
    expect(isAllowedLogoUrl('https://proj.supabase.co.evil.example/storage/v1/object/public/a.png', SUPABASE)).toBe(
      false,
    );
    expect(isAllowedLogoUrl('http://169.254.169.254/latest/meta-data', SUPABASE)).toBe(false);
  });

  it('rejects other Supabase endpoints, credentials and protocol downgrades', () => {
    expect(isAllowedLogoUrl(`${SUPABASE}/rest/v1/organizations`, SUPABASE)).toBe(false);
    expect(isAllowedLogoUrl(`${SUPABASE}/storage/v1/object/sign/logos/a.png`, SUPABASE)).toBe(false);
    expect(isAllowedLogoUrl('https://user:pw@proj.supabase.co/storage/v1/object/public/a.png', SUPABASE)).toBe(false);
    expect(isAllowedLogoUrl('http://proj.supabase.co/storage/v1/object/public/a.png', SUPABASE)).toBe(false);
  });

  it('allows the local Supabase over http', () => {
    expect(isAllowedLogoUrl('http://127.0.0.1:54321/storage/v1/object/public/a.png', 'http://127.0.0.1:54321')).toBe(
      true,
    );
  });
});

describe('fetchLogo', () => {
  const png = (bytes: number) =>
    new Response(new Uint8Array(bytes), {
      headers: { 'content-type': 'image/png' },
    });

  it('does not follow redirects and passes a timeout', async () => {
    const fetchImpl = vi.fn(async () => png(10));
    await fetchLogo(OK_URL, { supabaseUrl: SUPABASE, fetchImpl });
    const init = (fetchImpl.mock.calls[0] as unknown as [string, RequestInit])[1];
    expect(init.redirect).toBe('error');
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it('returns null on errors, non-images and oversized bodies', async () => {
    const opts = { supabaseUrl: SUPABASE, maxBytes: 100 };
    expect(
      await fetchLogo(OK_URL, {
        ...opts,
        fetchImpl: async () => new Response('x', { status: 404 }),
      }),
    ).toBeNull();
    expect(
      await fetchLogo(OK_URL, {
        ...opts,
        fetchImpl: async () => new Response('<html>', { headers: { 'content-type': 'text/html' } }),
      }),
    ).toBeNull();
    expect(await fetchLogo(OK_URL, { ...opts, fetchImpl: async () => png(101) })).toBeNull();
    // Sin Content-Type, o SVG: no se acepta (solo raster).
    expect(await fetchLogo(OK_URL, { ...opts, fetchImpl: async () => new Response(new Uint8Array(10)) })).toBeNull();
    expect(
      await fetchLogo(OK_URL, {
        ...opts,
        fetchImpl: async () => new Response('<svg/>', { headers: { 'content-type': 'image/svg+xml' } }),
      }),
    ).toBeNull();
    expect(
      await fetchLogo(OK_URL, {
        ...opts,
        fetchImpl: async () => {
          throw new DOMException('timeout', 'TimeoutError');
        },
      }),
    ).toBeNull();
    expect((await fetchLogo(OK_URL, { ...opts, fetchImpl: async () => png(100) }))?.length).toBe(100);
  });
});

describe('renderLogoImages', () => {
  it('rejects SVG logos even when the bytes are a valid image', async () => {
    const svg = Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10"/></svg>',
    );
    expect(await renderLogoImages(svg)).toBeNull();
  });

  it('returns null for bytes that are not an image', async () => {
    expect(await renderLogoImages(Buffer.from('garbage'))).toBeNull();
  });
});
