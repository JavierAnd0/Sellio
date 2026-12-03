import { describe, expect, it } from 'vitest';

import { APPLE_PRODUCT_PLAN, planForProduct } from './products';

describe('planForProduct', () => {
  it('maps product ids to plans', () => {
    expect(planForProduct('co.sellio.app.elite.monthly')).toBe('elite');
    expect(planForProduct('co.sellio.app.basic.monthly')).toBe('basic');
    expect(planForProduct('x')).toBeNull();
  });

  it('only knows the two StoreKit products', () => {
    expect(APPLE_PRODUCT_PLAN).toEqual({
      'co.sellio.app.basic.monthly': 'basic',
      'co.sellio.app.elite.monthly': 'elite',
    });
  });

  it('does not resolve inherited object keys', () => {
    expect(planForProduct('__proto__')).toBeNull();
    expect(planForProduct('toString')).toBeNull();
  });
});
