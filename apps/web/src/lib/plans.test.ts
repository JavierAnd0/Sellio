import { describe, expect, it } from 'vitest';

import { PLAN_FEATURES, TRIAL_ENDED_MESSAGE, TRIAL_PITCH, customerCapState } from './plans';

describe('plans (web)', () => {
  it('re-exports the shared rules', () => {
    expect(customerCapState('free', 50)).toBe('over');
  });

  it('builds the sales copy from the limits', () => {
    expect(TRIAL_ENDED_MESSAGE).toBe('Tu prueba de Elite terminó. Sigues en el plan Gratis: 1 tarjeta y hasta 50 clientes.');
    expect(TRIAL_PITCH).toBe('Empieza con 20 días de Elite gratis. Sin tarjeta de crédito.');
    expect(PLAN_FEATURES.free.slice(0, 2)).toEqual(['1 tarjeta de lealtad', 'Hasta 50 clientes']);
    expect(PLAN_FEATURES.basic.slice(0, 2)).toEqual(['3 tarjetas de lealtad', 'Hasta 500 clientes']);
    expect(PLAN_FEATURES.elite.slice(0, 2)).toEqual(['Tarjetas ilimitadas', 'Clientes ilimitados']);
  });
});
