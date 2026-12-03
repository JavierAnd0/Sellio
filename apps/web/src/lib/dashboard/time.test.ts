import { describe, expect, it } from 'vitest';

import { startOfDayIn, todayLabel } from './time';

describe('startOfDayIn', () => {
  it('usa la medianoche de Bogotá (UTC-5)', () => {
    // 25 nov 2026, 02:30 UTC = 24 nov 21:30 en Bogotá
    const now = new Date('2026-11-25T02:30:00Z');
    expect(startOfDayIn('America/Bogota', now).toISOString()).toBe('2026-11-24T05:00:00.000Z');
  });

  it('pasa al día siguiente después de la medianoche local', () => {
    const now = new Date('2026-11-25T05:10:00Z'); // 00:10 en Bogotá
    expect(startOfDayIn('America/Bogota', now).toISOString()).toBe('2026-11-25T05:00:00.000Z');
  });

  it('cae en Bogotá si la zona no es válida o falta', () => {
    const now = new Date('2026-11-25T15:00:00Z');
    expect(startOfDayIn('Mars/Olympus', now).toISOString()).toBe('2026-11-25T05:00:00.000Z');
    expect(startOfDayIn(null, now).toISOString()).toBe('2026-11-25T05:00:00.000Z');
  });
});

describe('todayLabel', () => {
  it('nombra el día en español, en la zona del comercio', () => {
    expect(todayLabel('America/Bogota', new Date('2026-11-25T15:00:00Z'))).toBe('Miércoles 25 de noviembre');
  });
});
