import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const members = vi.fn();

vi.mock('@supabase/ssr', () => ({
  createServerClient: vi.fn(() => ({
    auth: { getSession: async () => ({ data: { session: { user: { id: 'u1' } } } }) },
    from: () => ({ select: () => ({ eq: async () => ({ data: members() }) }) }),
  })),
}));

import { isCashierPath, proxy } from './proxy';

const card = '3f2a9c1e-8b4d-4e6f-9a1b-2c3d4e5f6a7b';

describe('isCashierPath', () => {
  it('deja entrar a la caja y a Clientes de una tarjeta', () => {
    expect(isCashierPath('/app/caja')).toBe(true);
    expect(isCashierPath(`/app/cards/${card}/customers`)).toBe(true);
    expect(isCashierPath(`/app/cards/${card}/customers/`)).toBe(true);
  });

  it('bloquea el resto del panel', () => {
    for (const p of [
      '/app',
      '/app/dashboard',
      '/app/cards',
      `/app/cards/${card}`,
      `/app/cards/${card}/builder`,
      `/app/cards/${card}/customers/export`,
      '/app/settings/team',
      '/app/campaigns',
      '/onboarding',
    ]) {
      expect(isCashierPath(p), p).toBe(false);
    }
  });
});

describe('proxy', () => {
  beforeEach(() => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://127.0.0.1:54321';
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon';
  });

  const expiredFreeOrg = { plan: 'free', trial_ends_at: '2020-01-01T00:00:00Z', subscriptions: [] };

  it('lets an owner whose trial ended use the panel (no billing redirect)', async () => {
    members.mockReturnValue([{ role: 'owner', organizations: expiredFreeOrg }]);
    const res = await proxy(new NextRequest('http://localhost:3100/app/dashboard'));
    expect(res.headers.get('location')).toBeNull();
  });

  it('still sends cashiers to the register', async () => {
    members.mockReturnValue([{ role: 'cashier', organizations: expiredFreeOrg }]);
    const res = await proxy(new NextRequest('http://localhost:3100/app/dashboard'));
    expect(res.headers.get('location')).toBe('http://localhost:3100/app/caja');
  });
});
