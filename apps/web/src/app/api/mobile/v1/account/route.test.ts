import { beforeEach, describe, expect, it, vi } from 'vitest';

const getMobileContext = vi.fn();
const deleteAccount = vi.fn();
const admin = { marker: 'admin' };

vi.mock('@/lib/mobile/context', () => ({ getMobileContext: (...a: unknown[]) => getMobileContext(...a) }));
vi.mock('@/lib/account/delete-account', () => ({ deleteAccount: (...a: unknown[]) => deleteAccount(...a) }));
vi.mock('@sellio/db/admin', () => ({ createAdminClient: vi.fn(() => admin) }));

const ctx = { user: { id: 'u' }, org: { id: 'o', name: 'Café Aurora' }, role: 'owner' };

function req(body: unknown, raw = false) {
  return new Request('https://app.sellio.test/api/mobile/v1/account', {
    method: 'DELETE',
    headers: { authorization: 'Bearer t', 'content-type': 'application/json' },
    body: raw ? (body as string) : JSON.stringify(body),
  });
}

describe('DELETE /api/mobile/v1/account', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    getMobileContext.mockResolvedValue({ ok: true, ctx });
    deleteAccount.mockResolvedValue({ ok: true });
  });

  it('returns the auth response when unauthenticated', async () => {
    getMobileContext.mockResolvedValue({ ok: false, response: new Response(null, { status: 401 }) });
    const { DELETE } = await import('./route');
    expect((await DELETE(req({ confirmName: 'x' }))).status).toBe(401);
    expect(deleteAccount).not.toHaveBeenCalled();
  });

  it('returns 204 on success and passes the admin client', async () => {
    const { DELETE } = await import('./route');
    const res = await DELETE(req({ confirmName: 'Café Aurora' }));
    expect(res.status).toBe(204);
    expect(deleteAccount).toHaveBeenCalledWith(admin, ctx, 'Café Aurora');
  });

  it('returns 422 for malformed bodies', async () => {
    const { DELETE } = await import('./route');
    for (const [b, raw] of [[{}, false], [{ confirmName: 5 }, false], ['not json', true]] as const) {
      const res = await DELETE(req(b, raw));
      expect(res.status).toBe(422);
      const body = await res.json();
      expect(body.error.code).toBe('invalid_input');
      expect(body.error.message).toBe('No pudimos leer la confirmación. Intenta de nuevo.');
    }
    expect(deleteAccount).not.toHaveBeenCalled();
  });

  it('returns 422 when the confirmation name is wrong', async () => {
    deleteAccount.mockResolvedValue({ ok: false, code: 'invalid_input', error: 'Escribe el nombre de tu negocio tal cual para confirmar.' });
    const { DELETE } = await import('./route');
    const res = await DELETE(req({ confirmName: 'nope' }));
    expect(res.status).toBe(422);
    expect(await res.json()).toEqual({
      error: { code: 'invalid_input', message: 'Escribe el nombre de tu negocio tal cual para confirmar.', field: 'confirmName' },
    });
  });

  it('returns 500 server_error when deletion throws', async () => {
    deleteAccount.mockRejectedValue(new Error('boom'));
    const { DELETE } = await import('./route');
    const res = await DELETE(req({ confirmName: 'Café Aurora' }));
    expect(res.status).toBe(500);
    expect((await res.json()).error.code).toBe('server_error');
  });
});
