import { beforeEach, describe, expect, it, vi } from 'vitest';

const registerAccount = vi.fn();
const createClient = vi.fn(() => ({}));

vi.mock('@/lib/auth/register-account', () => ({ registerAccount }));
vi.mock('@supabase/supabase-js', () => ({ createClient }));

const body = {
  email: 'dueno@cafeaurora.co',
  password: 'Abcdefg1',
  fullName: 'Camila Rojas',
  businessName: 'Café Aurora',
};

function post(payload: unknown) {
  return new Request('https://app.sellio.test/api/mobile/v1/register', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: typeof payload === 'string' ? payload : JSON.stringify(payload),
  });
}

describe('POST /api/mobile/v1/register', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://x.supabase.test');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon');
    registerAccount.mockResolvedValue({ ok: true });
  });

  it('returns 201 needsVerification on success', async () => {
    const { POST } = await import('./route');
    const res = await POST(post({ ...body, inviteToken: 'ignored' }));
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ needsVerification: true, email: body.email });
    expect(registerAccount.mock.calls[0]![1]).not.toHaveProperty('inviteToken');
  });

  it('returns 422 invalid_input with field on validation errors', async () => {
    registerAccount.mockResolvedValue({ ok: false, error: 'Mínimo 8 caracteres', field: 'password' });
    const { POST } = await import('./route');
    const res = await POST(post({ ...body, password: 'a' }));
    expect(res.status).toBe(422);
    expect(await res.json()).toEqual({
      error: { code: 'invalid_input', message: 'Mínimo 8 caracteres', field: 'password' },
    });
  });

  it('returns 409 with field email when already registered', async () => {
    registerAccount.mockResolvedValue({ ok: false, error: 'Este email ya está registrado', field: 'email' });
    const { POST } = await import('./route');
    const res = await POST(post(body));
    expect(res.status).toBe(409);
    expect((await res.json()).error).toMatchObject({ code: 'invalid_input', field: 'email' });
  });

  it('returns 500 server_error when the error has no field', async () => {
    registerAccount.mockResolvedValue({ ok: false, error: 'No se pudo crear tu organización. Intenta de nuevo.' });
    const { POST } = await import('./route');
    const res = await POST(post(body));
    expect(res.status).toBe(500);
    expect((await res.json()).error.code).toBe('server_error');
  });

  it('returns 422 for a malformed body', async () => {
    const { POST } = await import('./route');
    const res = await POST(post('not json'));
    expect(res.status).toBe(422);
    expect(registerAccount).not.toHaveBeenCalled();
  });

  it('returns the standard 500 body on an unexpected throw', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    registerAccount.mockRejectedValue(new Error('boom'));
    const { POST } = await import('./route');
    const res = await POST(post(body));
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({
      error: { code: 'server_error', message: 'No pudimos completar el registro. Intenta de nuevo.' },
    });
  });
});
