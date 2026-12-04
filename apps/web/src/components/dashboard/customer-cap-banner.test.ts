import { describe, expect, it } from 'vitest';

import { customerCapMessage } from './customer-cap-banner';

describe('customerCapMessage', () => {
  it('stays quiet below 80%', () => {
    expect(customerCapMessage('free', 39)).toBeNull();
    expect(customerCapMessage('elite', 10_000)).toBeNull();
  });

  it('warns near the limit', () => {
    expect(customerCapMessage('free', 42)).toEqual({ tone: 'near', text: 'Llevas 42 de 50 clientes del plan Gratis.' });
    expect(customerCapMessage('basic', 400)?.text).toBe('Llevas 400 de 500 clientes del plan Basic.');
  });

  it('warns strongly at and past the limit', () => {
    const over = { tone: 'over', text: 'Llegaste al tope: los próximos clientes nuevos no podrán inscribirse. Mejora tu plan.' };
    expect(customerCapMessage('free', 50)).toEqual(over);
    expect(customerCapMessage('free', 60)).toEqual(over);
  });
});
