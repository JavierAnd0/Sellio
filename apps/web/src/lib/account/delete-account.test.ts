import { beforeEach, describe, expect, it, vi } from 'vitest';

const captureException = vi.fn();
vi.mock('@sentry/nextjs', () => ({ captureException: (...args: unknown[]) => captureException(...args) }));

import type { MobileContext } from '@/lib/mobile/context';

import { deleteAccount } from './delete-account';

const calls: string[] = [];
let failOn: string | null = null;

function result(step: string) {
  calls.push(step);
  return Promise.resolve({ error: failOn === step ? { message: `${step} failed` } : null });
}

function fakeAdmin() {
  return {
    rpc: vi.fn((fn: string, args: { p_org_id: string }) => result(`rpc ${fn} ${args.p_org_id}`)),
    from: vi.fn((table: string) => ({
      delete: vi.fn(() => {
        const filters: string[] = [];
        const chain = {
          eq: vi.fn((column: string, value: string) => {
            filters.push(`${column}=${value}`);
            // Resolve on the last eq of each known query shape.
            const done = filters.length === 2;
            return done ? result(`delete ${table} ${filters.join(' ')}`) : chain;
          }),
        };
        return chain;
      }),
    })),
    auth: { admin: { deleteUser: vi.fn((id: string) => result(`deleteUser ${id}`)) } },
  };
}

function ctx(role: MobileContext['role']): MobileContext {
  return {
    db: {} as MobileContext['db'],
    user: { id: 'user-1', email: 'a@b.co', fullName: null },
    org: { id: 'org-1', name: 'Café Aurora' } as MobileContext['org'],
    role,
  };
}

describe('deleteAccount', () => {
  beforeEach(() => {
    calls.length = 0;
    failOn = null;
    vi.clearAllMocks();
  });

  it('rejects a wrong confirmation name without deleting', async () => {
    const admin = fakeAdmin();
    for (const wrong of ['', 'cafe aurora', 'Café Aurora 2']) {
      const res = await deleteAccount(admin as never, ctx('owner'), wrong);
      expect(res).toEqual({
        ok: false,
        code: 'invalid_input',
        error: 'Escribe el nombre de tu negocio tal cual para confirmar.',
      });
    }
    expect(admin.from).not.toHaveBeenCalled();
    expect(admin.rpc).not.toHaveBeenCalled();
    expect(admin.auth.admin.deleteUser).not.toHaveBeenCalled();
  });

  it('owner deletes the organization before the user', async () => {
    const admin = fakeAdmin();
    const res = await deleteAccount(admin as never, ctx('owner'), '  Café Aurora  ');
    expect(res).toEqual({ ok: true });
    expect(calls).toEqual(['rpc delete_organization_for_account org-1', 'deleteUser user-1']);
  });

  it('trims both sides of the name comparison', async () => {
    const c = ctx('owner');
    c.org = { ...c.org, name: ' Café Aurora ' } as MobileContext['org'];
    const res = await deleteAccount(fakeAdmin() as never, c, 'Café Aurora');
    expect(res).toEqual({ ok: true });
  });

  it('owner: does not delete the user when deleting the organization fails', async () => {
    failOn = 'rpc delete_organization_for_account org-1';
    const admin = fakeAdmin();
    await expect(deleteAccount(admin as never, ctx('owner'), 'Café Aurora')).rejects.toThrow();
    expect(admin.auth.admin.deleteUser).not.toHaveBeenCalled();
    expect(captureException).not.toHaveBeenCalled();
  });

  it('owner: reports to Sentry and throws when the user delete fails after the org is gone', async () => {
    failOn = 'deleteUser user-1';
    const admin = fakeAdmin();
    await expect(deleteAccount(admin as never, ctx('owner'), 'Café Aurora')).rejects.toThrow();
    expect(calls).toEqual(['rpc delete_organization_for_account org-1', 'deleteUser user-1']);
    expect(captureException).toHaveBeenCalledTimes(1);
  });

  it.each(['admin', 'cashier'] as const)('%s only leaves the organization', async (role) => {
    const admin = fakeAdmin();
    const res = await deleteAccount(admin as never, ctx(role), 'Café Aurora');
    expect(res).toEqual({ ok: true });
    expect(calls).toEqual([
      'delete organization_members org_id=org-1 user_id=user-1',
      'deleteUser user-1',
    ]);
    expect(calls.some((c) => c.startsWith('rpc '))).toBe(false);
  });

  it('admin: does not delete the user when removing the membership fails', async () => {
    failOn = 'delete organization_members org_id=org-1 user_id=user-1';
    const admin = fakeAdmin();
    await expect(deleteAccount(admin as never, ctx('admin'), 'Café Aurora')).rejects.toThrow();
    expect(admin.auth.admin.deleteUser).not.toHaveBeenCalled();
  });

  it('admin: reports to Sentry and throws when the user delete fails', async () => {
    failOn = 'deleteUser user-1';
    const admin = fakeAdmin();
    await expect(deleteAccount(admin as never, ctx('cashier'), 'Café Aurora')).rejects.toThrow();
    expect(captureException).toHaveBeenCalledTimes(1);
  });
});
