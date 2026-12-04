import { describe, expect, it } from 'vitest';

import { normalizePhone } from './normalize';
import { PHONE_CASES } from './normalize.cases';

describe('normalizePhone', () => {
  it.each(PHONE_CASES)('%s -> %s', (raw, expected) => {
    expect(normalizePhone(raw)).toBe(expected);
  });
});
