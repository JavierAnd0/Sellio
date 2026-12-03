import { beforeEach, describe, expect, it, vi } from 'vitest';

const create = vi.fn();
const signUp = vi.fn();

vi.mock('@sellio/db/repositories', () => ({
  SupabaseOrganizationRepository: class {
    create = create;
  },
}));
const adminClient = { admin: true };
vi.mock('@sellio/db/admin', () => ({ createAdminClient: vi.fn(() => adminClient) }));

import { registerAccount } from './register-account';

const db = { auth: { signUp } } as never;
const valid = {
  email: 'dueno@cafeaurora.co',
  password: 'Abcdefg1',
  fullName: 'Camila Rojas',
  businessName: 'Café Aurora',
};

describe('registerAccount', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    signUp.mockResolvedValue({ data: { user: { id: 'u1' } }, error: null });
    create.mockResolvedValue({});
  });

  it('rejects a password without uppercase with the web message', async () => {
    expect(await registerAccount(db, { ...valid, password: 'abcdefg1' })).toEqual({
      ok: false,
      error: 'Debe tener al menos una mayúscula',
      field: 'password',
    });
    expect(signUp).not.toHaveBeenCalled();
  });

  it('requires businessName when there is no invite', async () => {
    expect(await registerAccount(db, { ...valid, businessName: undefined })).toEqual({
      ok: false,
      error: 'Ingresa el nombre de tu negocio',
      field: 'businessName',
    });
  });

  it('creates the account and organization', async () => {
    expect(await registerAccount(db, valid)).toEqual({ ok: true });
    expect(signUp).toHaveBeenCalledTimes(1);
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ ownerId: 'u1', name: 'Café Aurora' }), adminClient);
  });

  it('retries with a suffixed slug when the slug is taken', async () => {
    create.mockRejectedValueOnce(Object.assign(new Error('x'), { code: 'slug_taken' }));
    expect(await registerAccount(db, valid)).toEqual({ ok: true });
    expect(create).toHaveBeenCalledTimes(2);
    const firstSlug = create.mock.calls[0]![0].slug as string;
    expect(create.mock.calls[1]![0].slug).toMatch(new RegExp(`^${firstSlug}-[a-z0-9]+$`));
  });

  it('creates the organization with the admin client', async () => {
    await registerAccount(db, valid);
    expect(create.mock.calls[0]![1]).toBe(adminClient);
  });

  it('treats a user with empty identities as already registered', async () => {
    signUp.mockResolvedValue({ data: { user: { id: 'u2', identities: [] } }, error: null });
    expect(await registerAccount(db, valid)).toEqual({
      ok: false,
      error: 'Este email ya está registrado',
      field: 'email',
    });
    expect(create).not.toHaveBeenCalled();
  });

  it('reports an already registered email', async () => {
    signUp.mockResolvedValue({ data: { user: null }, error: { message: 'User already registered' } });
    expect(await registerAccount(db, valid)).toEqual({
      ok: false,
      error: 'Este email ya está registrado',
      field: 'email',
    });
  });

  it('returns an error without field when the organization cannot be created', async () => {
    create.mockRejectedValue(Object.assign(new Error('x'), { code: 'org_insert_failed' }));
    expect(await registerAccount(db, valid)).toEqual({
      ok: false,
      error: 'No se pudo crear tu organización. Intenta de nuevo.',
    });
  });
});
