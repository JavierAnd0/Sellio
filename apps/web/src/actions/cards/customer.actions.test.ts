import { beforeEach, describe, expect, it, vi } from 'vitest';

const findManagedBy = vi.fn();
const findCard = vi.fn();
const enroll = vi.fn();
const findByCardAndCustomer = vi.fn();
const createMembership = vi.fn();
const deleteCustomer = vi.fn();
const getUser = vi.fn();
const adminClient = { admin: true };
const sessionClient = { auth: { getUser } };

vi.mock('@sellio/db/server', () => ({
  createClient: vi.fn(async () => sessionClient),
}));
vi.mock('@sellio/db/admin', () => ({ createAdminClient: vi.fn(() => adminClient) }));
vi.mock('@sellio/db/apple-wallet', () => ({ notifyAppleWalletPassUpdated: vi.fn() }));
vi.mock('@sellio/db/google-wallet', () => ({ updateGoogleWalletPass: vi.fn() }));
vi.mock('@sellio/db/repositories', () => ({
  DuplicatePointTransactionError: class extends Error {},
  InsufficientPointsError: class extends Error {},
  SupabaseOrganizationRepository: class { findManagedBy = findManagedBy; },
  SupabaseCardRepository: class { findById = findCard; },
  SupabaseCustomerRepository: class { enroll = enroll; delete = deleteCustomer; },
  SupabaseMembershipRepository: class { findByCardAndCustomer = findByCardAndCustomer; create = createMembership; },
}));

import { addCustomerAction, deleteCustomerAction, importCustomersAction } from './customer.actions';

const org = { id: 'org1', plan: 'free', trialEndsAt: new Date('2020-01-01') };

function form(phone: string, name = 'Ana') {
  const f = new FormData();
  f.set('phone', phone);
  f.set('name', name);
  return f;
}

const created = (id = 'c1') => ({
  status: 'created',
  customerId: id,
  customerName: 'Ana',
  membership: { id: `m-${id}`, slug: `s-${id}`, points: 0 },
});

beforeEach(() => {
  vi.clearAllMocks();
  getUser.mockResolvedValue({ data: { user: { id: 'u1' } } });
  findManagedBy.mockResolvedValue(org);
  findCard.mockResolvedValue({ id: 'card1', orgId: 'org1' });
  enroll.mockResolvedValue(created());
  findByCardAndCustomer.mockResolvedValue({ id: 'm1' });
  createMembership.mockResolvedValue({ id: 'm1' });
});

describe('addCustomerAction', () => {
  it('enrolls and links the card atomically through the RPC (free: up to 59)', async () => {
    const res = await addCustomerAction('card1', form('300 123 4567'));
    expect(res).toEqual({ ok: true, membership: { id: 'm1' } });
    expect(enroll).toHaveBeenCalledWith(
      { orgId: 'org1', phone: '300 123 4567', name: 'Ana' },
      { maxCustomers: 59 },
      adminClient,
      { cardId: 'card1' },
    );
    // La membresía la crea la RPC en la misma transacción, no un insert aparte.
    expect(createMembership).not.toHaveBeenCalled();
    expect(findByCardAndCustomer).toHaveBeenCalledWith('card1', 'c1');
  });

  it('refuses a new customer at the hard cut with an upgrade message', async () => {
    enroll.mockResolvedValue({ status: 'cap' });
    const res = await addCustomerAction('card1', form('3001234567'));
    expect(res).toEqual({
      ok: false,
      error: 'Llegaste al tope de 50 clientes del plan Gratis. Mejora tu plan para inscribir clientes nuevos.',
    });
    expect(createMembership).not.toHaveBeenCalled();
  });

  it('reuses an existing customer (never capped) and its membership', async () => {
    enroll.mockResolvedValue({ status: 'existing', customerId: 'c-old', customerName: 'Ana', membership: { id: 'm-old', slug: 's', points: 3 } });
    findByCardAndCustomer.mockResolvedValue({ id: 'm-old' });
    const res = await addCustomerAction('card1', form('3001234567'));
    expect(res).toEqual({ ok: true, membership: { id: 'm-old' } });
  });

  it('passes no cap for elite', async () => {
    findManagedBy.mockResolvedValue({ ...org, plan: 'elite' });
    await addCustomerAction('card1', form('3001234567'));
    expect(enroll.mock.calls[0]![1]).toEqual({ maxCustomers: null });
  });
});

describe('importCustomersAction', () => {
  const rows = (n: number) => Array.from({ length: n }, (_, i) => ({ name: `C${i}`, phone: `30000000${String(i).padStart(2, '0')}` }));

  it('fills up to the plan limit (50, no grace) and reports how many were left out', async () => {
    enroll
      .mockResolvedValueOnce(created('a'))
      .mockResolvedValueOnce(created('b'))
      .mockResolvedValueOnce(created('c'))
      .mockResolvedValue({ status: 'cap' });
    const res = await importCustomersAction('card1', rows(5));
    expect(res).toMatchObject({ ok: true, imported: 3, skipped: 0, overCap: 2 });
    expect(res.error).toBe('2 clientes quedaron fuera por el tope de 50 clientes del plan Gratis. Mejora tu plan para importarlos.');
    expect(enroll.mock.calls[0]![1]).toEqual({ maxCustomers: 50 });
    expect(enroll.mock.calls[0]![2]).toBe(adminClient);
  });

  it('links each row to the card in the same RPC call (R-M4: never a customer without a card)', async () => {
    const res = await importCustomersAction('card1', rows(3));
    expect(res).toMatchObject({ ok: true, imported: 3, skipped: 0 });
    for (const call of enroll.mock.calls) expect(call[3]).toEqual({ cardId: 'card1' });
    expect(createMembership).not.toHaveBeenCalled();
    expect(findByCardAndCustomer).not.toHaveBeenCalled();
  });

  it('a failed row is skipped without costing a cap slot', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    enroll.mockRejectedValueOnce(new Error('boom')).mockResolvedValue(created());
    const res = await importCustomersAction('card1', rows(2));
    expect(res).toMatchObject({ ok: true, imported: 1, skipped: 1, overCap: 0 });
    expect(res.error).toBeUndefined();
  });

  it('existing customers still import when the plan is full', async () => {
    enroll
      .mockResolvedValueOnce({ status: 'existing', customerId: 'c-old', customerName: null, membership: { id: 'm', slug: 's', points: 0 } })
      .mockResolvedValue({ status: 'cap' });
    const res = await importCustomersAction('card1', rows(2));
    expect(res).toMatchObject({ ok: true, imported: 1, overCap: 1 });
  });

  it('does not cap elite', async () => {
    findManagedBy.mockResolvedValue({ ...org, plan: 'elite' });
    const res = await importCustomersAction('card1', rows(3));
    expect(res).toMatchObject({ ok: true, imported: 3, overCap: 0 });
    expect(enroll.mock.calls[0]![1]).toEqual({ maxCustomers: null });
  });
});

describe('deleteCustomerAction', () => {
  const id = '6f1c2a4e-1b2c-4d3e-8f90-0a1b2c3d4e5f';

  it('lets the owner or an admin delete, through the RPC with their session', async () => {
    deleteCustomer.mockResolvedValue('anonymized');
    const res = await deleteCustomerAction(id);
    expect(res).toEqual({ ok: true, outcome: 'anonymized' });
    expect(deleteCustomer).toHaveBeenCalledWith(id, sessionClient);
  });

  it('refuses cashiers (findManagedBy only returns owner/admin orgs)', async () => {
    findManagedBy.mockResolvedValue(null);
    const res = await deleteCustomerAction(id);
    expect(res).toEqual({ ok: false, error: 'Solo el dueño o un administrador puede borrar clientes.' });
    expect(deleteCustomer).not.toHaveBeenCalled();
  });

  it('asks to log in again without a session', async () => {
    getUser.mockResolvedValue({ data: { user: null } });
    const res = await deleteCustomerAction(id);
    expect(res).toMatchObject({ ok: false, needsLogin: true });
    expect(deleteCustomer).not.toHaveBeenCalled();
  });

  it('rejects ids that are not UUIDs before touching the database', async () => {
    const res = await deleteCustomerAction('nope');
    expect(res).toEqual({ ok: false, error: 'Solicitud inválida.' });
    expect(getUser).not.toHaveBeenCalled();
  });

  it('reports a generic error when the RPC fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    deleteCustomer.mockRejectedValue(new Error('customer not found or not allowed'));
    const res = await deleteCustomerAction(id);
    expect(res).toEqual({ ok: false, error: 'No pudimos borrar al cliente. Intenta de nuevo.' });
  });
});
