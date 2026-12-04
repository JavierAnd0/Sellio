import { beforeEach, describe, expect, it, vi } from 'vitest';

const findManagedBy = vi.fn();
const findCard = vi.fn();
const findByPhone = vi.fn();
const countByOrg = vi.fn();
const upsert = vi.fn();
const findByCardAndCustomer = vi.fn();
const createMembership = vi.fn();

vi.mock('@sellio/db/server', () => ({
  createClient: vi.fn(async () => ({ auth: { getUser: async () => ({ data: { user: { id: 'u1' } } }) } })),
}));
vi.mock('@sellio/db/admin', () => ({ createAdminClient: vi.fn() }));
vi.mock('@sellio/db/apple-wallet', () => ({ notifyAppleWalletPassUpdated: vi.fn() }));
vi.mock('@sellio/db/google-wallet', () => ({ updateGoogleWalletPass: vi.fn() }));
vi.mock('@sellio/db/repositories', () => ({
  DuplicatePointTransactionError: class extends Error {},
  InsufficientPointsError: class extends Error {},
  SupabaseOrganizationRepository: class { findManagedBy = findManagedBy; },
  SupabaseCardRepository: class { findById = findCard; },
  SupabaseCustomerRepository: class { findByPhone = findByPhone; countByOrg = countByOrg; upsert = upsert; },
  SupabaseMembershipRepository: class { findByCardAndCustomer = findByCardAndCustomer; create = createMembership; },
}));

import { addCustomerAction, importCustomersAction } from './customer.actions';

const org = { id: 'org1', plan: 'free', trialEndsAt: new Date('2020-01-01') };

function form(phone: string, name = 'Ana') {
  const f = new FormData();
  f.set('phone', phone);
  f.set('name', name);
  return f;
}

beforeEach(() => {
  vi.clearAllMocks();
  findManagedBy.mockResolvedValue(org);
  findCard.mockResolvedValue({ id: 'card1', orgId: 'org1' });
  findByPhone.mockResolvedValue(null);
  countByOrg.mockResolvedValue(0);
  upsert.mockImplementation(async (input: { phone: string }) => ({ id: `c-${input.phone}` }));
  findByCardAndCustomer.mockResolvedValue(null);
  createMembership.mockResolvedValue({ id: 'm1' });
});

describe('addCustomerAction', () => {
  it('adds a new customer within the grace margin (over the limit, under the hard cut)', async () => {
    countByOrg.mockResolvedValue(55);
    const res = await addCustomerAction('card1', form('3001234567'));
    expect(res.ok).toBe(true);
  });

  it('refuses a new customer at the hard cut with an upgrade message', async () => {
    countByOrg.mockResolvedValue(59);
    const res = await addCustomerAction('card1', form('3001234567'));
    expect(res).toEqual({
      ok: false,
      error: 'Llegaste al tope de 50 clientes del plan Gratis. Mejora tu plan para inscribir clientes nuevos.',
    });
    expect(upsert).not.toHaveBeenCalled();
  });

  it('never blocks a customer that is already registered', async () => {
    countByOrg.mockResolvedValue(80);
    findByPhone.mockResolvedValue({ id: 'c-old' });
    const res = await addCustomerAction('card1', form('3001234567'));
    expect(res.ok).toBe(true);
    expect(countByOrg).not.toHaveBeenCalled();
  });
});

describe('importCustomersAction', () => {
  const rows = (n: number) => Array.from({ length: n }, (_, i) => ({ name: `C${i}`, phone: `30000000${String(i).padStart(2, '0')}` }));

  it('imports up to the plan limit and reports how many were left out', async () => {
    countByOrg.mockResolvedValue(47);
    const res = await importCustomersAction('card1', rows(5));
    expect(res).toMatchObject({ ok: true, imported: 3, skipped: 0, overCap: 2 });
    expect(res.error).toBe('2 clientes quedaron fuera por el tope de 50 clientes del plan Gratis. Mejora tu plan para importarlos.');
    expect(upsert).toHaveBeenCalledTimes(3);
  });

  it('still updates customers that already exist when the plan is full', async () => {
    countByOrg.mockResolvedValue(50);
    findByPhone.mockImplementation(async (_org: string, phone: string) => (phone.endsWith('00') ? { id: 'c-old' } : null));
    const res = await importCustomersAction('card1', rows(2));
    expect(res).toMatchObject({ ok: true, imported: 1, overCap: 1 });
  });

  it('does not cap elite', async () => {
    findManagedBy.mockResolvedValue({ ...org, plan: 'elite' });
    countByOrg.mockResolvedValue(10_000);
    const res = await importCustomersAction('card1', rows(3));
    expect(res).toMatchObject({ ok: true, imported: 3, overCap: 0 });
    expect(res.error).toBeUndefined();
  });
});
