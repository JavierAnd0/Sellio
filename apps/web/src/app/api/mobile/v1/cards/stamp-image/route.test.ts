import { beforeEach, describe, expect, it, vi } from 'vitest';

const getMobileContext = vi.fn();
vi.mock('@/lib/mobile/context', () => ({ getMobileContext }));

const upload = vi.fn();
const getPublicUrl = vi.fn((path: string) => ({ data: { publicUrl: `https://proj.supabase.co/storage/v1/object/public/card-assets/${path}` } }));
const from = vi.fn(() => ({ upload, getPublicUrl }));
const db = { storage: { from } };

const elite = { id: 'org1', slug: 'cafe', plan: 'elite', trialEndsAt: null };

function ctx(overrides: Record<string, unknown> = {}) {
  return { ok: true, ctx: { db, user: { id: 'u1', email: 'a@b.co', fullName: null }, org: elite, role: 'owner', ...overrides } };
}

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPEG = [0xff, 0xd8, 0xff, 0xe0];
const WEBP = [0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50];

function bytes(sig: number[], size = 64): Uint8Array {
  const out = new Uint8Array(size);
  out.set(sig);
  return out;
}

function req(image: Uint8Array | string | null, name = 'sello.png') {
  const form = new FormData();
  if (typeof image === 'string') form.set('image', image);
  else if (image) form.set('image', new File([image as BlobPart], name, { type: 'image/png' }));
  return new Request('https://app.sellio.test/api/mobile/v1/cards/stamp-image', {
    method: 'POST',
    headers: { authorization: 'Bearer t' },
    body: form,
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  getMobileContext.mockResolvedValue(ctx());
  upload.mockResolvedValue({ data: { path: 'x' }, error: null });
});

describe('POST /cards/stamp-image', () => {
  it('uploads a PNG to the org folder of card-assets and returns its public URL', async () => {
    const { POST } = await import('./route');
    const res = await POST(req(bytes(PNG)));
    expect(res.status).toBe(201);
    const { url } = await res.json();
    expect(from).toHaveBeenCalledWith('card-assets');
    const [path, , opts] = upload.mock.calls[0]!;
    expect(path).toMatch(/^org1\/stamps\/[0-9a-f-]{36}\.png$/);
    expect(opts).toMatchObject({ contentType: 'image/png', upsert: false });
    expect(url).toBe(`https://proj.supabase.co/storage/v1/object/public/card-assets/${path}`);
  });

  it('accepts JPEG and WebP by their bytes', async () => {
    const { POST } = await import('./route');
    expect((await POST(req(bytes(JPEG), 'a.bin'))).status).toBe(201);
    expect(upload.mock.calls[0]![2]).toMatchObject({ contentType: 'image/jpeg' });
    expect((await POST(req(bytes(WEBP), 'a.png'))).status).toBe(201);
    expect(upload.mock.calls[1]![2]).toMatchObject({ contentType: 'image/webp' });
  });

  it('rejects anything that is not PNG/JPEG/WebP by magic bytes, whatever the name says', async () => {
    const { POST } = await import('./route');
    const svg = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>');
    const res = await POST(req(svg, 'sello.png'));
    expect(res.status).toBe(422);
    expect((await res.json()).error).toMatchObject({ code: 'invalid_input', field: 'image' });
    expect(upload).not.toHaveBeenCalled();
  });

  it('rejects images over 1 MB', async () => {
    const { POST } = await import('./route');
    const res = await POST(req(bytes(PNG, 1024 * 1024 + 1)));
    expect(res.status).toBe(422);
    expect((await res.json()).error.message).toContain('1 MB');
    expect(upload).not.toHaveBeenCalled();
  });

  it('accepts exactly 1 MB', async () => {
    const { POST } = await import('./route');
    expect((await POST(req(bytes(PNG, 1024 * 1024)))).status).toBe(201);
  });

  it('returns 403 locked_option below Elite (basic, or free after the trial)', async () => {
    const { POST } = await import('./route');
    getMobileContext.mockResolvedValue(ctx({ org: { ...elite, plan: 'basic' } }));
    const res = await POST(req(bytes(PNG)));
    expect(res.status).toBe(403);
    expect((await res.json()).error).toMatchObject({ code: 'locked_option', message: '«Imagen propia» es del plan Elite.' });
    getMobileContext.mockResolvedValue(ctx({ org: { ...elite, plan: 'free', trialEndsAt: new Date('2020-01-01') } }));
    expect((await POST(req(bytes(PNG)))).status).toBe(403);
    expect(upload).not.toHaveBeenCalled();
  });

  it('allows it during the Elite trial', async () => {
    getMobileContext.mockResolvedValue(ctx({ org: { ...elite, plan: 'free', trialEndsAt: new Date(Date.now() + 86_400_000) } }));
    const { POST } = await import('./route');
    expect((await POST(req(bytes(PNG)))).status).toBe(201);
  });

  it('returns 403 for a cashier', async () => {
    getMobileContext.mockResolvedValue(ctx({ role: 'cashier' }));
    const { POST } = await import('./route');
    expect((await POST(req(bytes(PNG)))).status).toBe(403);
    expect(upload).not.toHaveBeenCalled();
  });

  it('returns 422 without a file', async () => {
    const { POST } = await import('./route');
    expect((await POST(req(null))).status).toBe(422);
    expect((await POST(req('texto'))).status).toBe(422);
  });

  it('returns 500 when Storage fails', async () => {
    upload.mockResolvedValue({ data: null, error: { message: 'boom' } });
    const { POST } = await import('./route');
    expect((await POST(req(bytes(PNG)))).status).toBe(500);
  });

  it('returns the auth failure as-is', async () => {
    getMobileContext.mockResolvedValue({ ok: false, response: Response.json({}, { status: 401 }) });
    const { POST } = await import('./route');
    expect((await POST(req(bytes(PNG)))).status).toBe(401);
  });
});
