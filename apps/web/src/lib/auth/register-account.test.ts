import { beforeEach, describe, expect, it, vi } from 'vitest';

const create = vi.fn();
const signUp = vi.fn();

vi.mock('@sellio/db/repositories', () => ({
  SupabaseOrganizationRepository: class {
    create = create;
  },
}));
// organization_members del dueño: from().select().eq().eq().limit() → ownedResult.
let ownedResult: { data: { org_id: string }[] | null; error: unknown } = { data: [], error: null };
const memberQuery = {
  select: vi.fn(() => memberQuery),
  eq: vi.fn(() => memberQuery),
  limit: vi.fn(() => Promise.resolve(ownedResult)),
};
const adminClient = { admin: true, from: vi.fn(() => memberQuery) };
vi.mock('@sellio/db/admin', () => ({ createAdminClient: vi.fn(() => adminClient) }));

import { TRIAL_DAYS } from '@/lib/trial';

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
    ownedResult = { data: [], error: null };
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

  it('gives a new organization the 20-day trial', async () => {
    const before = Date.now();
    await registerAccount(db, valid);
    const trialEndsAt = create.mock.calls[0]![0].trialEndsAt as Date;
    expect(trialEndsAt).toBeInstanceOf(Date);
    const days = (trialEndsAt.getTime() - before) / (24 * 60 * 60 * 1000);
    expect(days).toBeGreaterThanOrEqual(TRIAL_DAYS - 0.001);
    expect(days).toBeLessThan(TRIAL_DAYS + 0.001);
  });

  it('does not create a second organization when the user already owns one (unconfirmed re-register)', async () => {
    signUp.mockResolvedValue({ data: { user: { id: 'u1', identities: [{ id: 'i1' }] } }, error: null });
    ownedResult = { data: [{ org_id: 'org-1' }], error: null };
    expect(await registerAccount(db, valid)).toEqual({ ok: true });
    expect(signUp).toHaveBeenCalledTimes(1);
    expect(create).not.toHaveBeenCalled();
    expect(adminClient.from).toHaveBeenCalledWith('organization_members');
    expect(memberQuery.eq).toHaveBeenCalledWith('user_id', 'u1');
    expect(memberQuery.eq).toHaveBeenCalledWith('role', 'owner');
  });

  it('fails without creating an organization when the ownership check errors', async () => {
    ownedResult = { data: null, error: { code: 'XX000', message: 'boom' } };
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(await registerAccount(db, valid)).toEqual({
      ok: false,
      error: 'No se pudo crear tu organización. Intenta de nuevo.',
    });
    expect(create).not.toHaveBeenCalled();
  });
});
