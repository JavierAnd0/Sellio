import { describe, expect, it } from 'vitest';

import { isCashierPath } from './proxy';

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
