import { describe, expect, it } from 'vitest';

import { safeNextPath } from './safe-next';

describe('safeNextPath', () => {
  it('acepta rutas del panel', () => {
    expect(safeNextPath('/app')).toBe('/app');
    expect(safeNextPath('/app/cards/123/customers')).toBe('/app/cards/123/customers');
    expect(safeNextPath('/app/cards?x=1')).toBe('/app/cards?x=1');
  });

  it('rechaza redirecciones abiertas y rutas fuera del panel', () => {
    for (const bad of ['https://evil.co', '//evil.co', '/app//evil.co', '/\\evil.co', '/appx', '/admin', '/app\\..', '', null, 42, '/app/\u0000']) {
      expect(safeNextPath(bad)).toBeNull();
    }
  });
});
