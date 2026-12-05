import { describe, expect, it, vi } from 'vitest';

import { fetchLogo, isAllowedLogoUrl, isRasterLogo, renderLogoImages } from './logo';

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

const PNG_SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const pngBytes = (bytes: number) => {
  const b = new Uint8Array(bytes);
  b.set(PNG_SIG);
  return b;
};
const png = (bytes: number, type: string | null = 'image/png') =>
  new Response(pngBytes(bytes), { headers: type ? { 'content-type': type } : {} });

describe('fetchLogo', () => {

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
    // Bytes que no son PNG/JPEG/GIF/WebP: no se aceptan, diga lo que diga el Content-Type.
    expect(await fetchLogo(OK_URL, { ...opts, fetchImpl: async () => new Response(new Uint8Array(10)) })).toBeNull();
    expect(
      await fetchLogo(OK_URL, {
        ...opts,
        fetchImpl: async () => new Response('<svg/>', { headers: { 'content-type': 'application/octet-stream' } }),
      }),
    ).toBeNull();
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

  it('accepts raster logos whatever Content-Type Storage saved', async () => {
    const opts = { supabaseUrl: SUPABASE };
    for (const type of ['image/jpg', 'application/octet-stream', 'binary/octet-stream', null]) {
      expect((await fetchLogo(OK_URL, { ...opts, fetchImpl: async () => png(20, type) }))?.length).toBe(20);
    }
  });
});

describe('isRasterLogo', () => {
  it('recognises PNG, JPEG, GIF and WebP by their first bytes', () => {
    expect(isRasterLogo(Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]))).toBe(true);
    expect(isRasterLogo(Uint8Array.from([0xff, 0xd8, 0xff, 0xe0]))).toBe(true);
    expect(isRasterLogo(new TextEncoder().encode('GIF89a'))).toBe(true);
    expect(isRasterLogo(new TextEncoder().encode('RIFF\0\0\0\0WEBPVP8 '))).toBe(true);
    expect(isRasterLogo(new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"/>'))).toBe(false);
    expect(isRasterLogo(new Uint8Array(0))).toBe(false);
  });
});
