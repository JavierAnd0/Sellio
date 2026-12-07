import { describe, expect, it } from 'vitest';

import { findLockedDesignChoice } from './design-gate';

describe('findLockedDesignChoice', () => {
  it('rejects switching to an elite template on basic', () => {
    expect(findLockedDesignChoice({ template: 'luxury' }, { template: 'classic' }, 'basic')).toBe('Luxury');
  });
  it('allows keeping an elite template already saved', () => {
    expect(findLockedDesignChoice({ template: 'luxury' }, { template: 'luxury' }, 'basic')).toBeNull();
  });
  it('allows options within the tier', () => {
    expect(findLockedDesignChoice({ template: 'bold', font: 'montserrat' }, null, 'basic')).toBeNull();
  });
  it('ignores the font: the pass always uses the system font', () => {
    expect(findLockedDesignChoice({ font: 'cinzel' }, null, 'free')).toBeNull();
  });
  it('checks points styles, stamp shapes and stamp icons', () => {
    expect(findLockedDesignChoice({ pointsStyle: 'stars' }, null, 'basic')).toBe('Estrellas');
    expect(findLockedDesignChoice({ stampShape: 'hexagon' }, null, 'basic')).toBe('Hexágono');
    expect(findLockedDesignChoice({ stampIcon: 'custom' }, null, 'basic')).toBe('Imagen propia');
  });
  it('returns the first locked change and skips unchanged ones', () => {
    expect(findLockedDesignChoice({ template: 'luxury', pointsStyle: 'stars' }, { template: 'luxury' }, 'basic')).toBe('Estrellas');
  });
  it('allows everything on elite and ignores unknown ids', () => {
    expect(findLockedDesignChoice({ template: 'luxury', font: 'cinzel' }, null, 'elite')).toBeNull();
    expect(findLockedDesignChoice({ template: 'nope' }, null, 'free')).toBeNull();
  });
  it('blocks basic options on free', () => {
    expect(findLockedDesignChoice({ template: 'bold' }, null, 'free')).toBe('Bold');
  });

  it('gates the pattern overlay as Elite (none stays free)', () => {
    expect(findLockedDesignChoice({ pattern: 'dots' }, { pattern: 'none' }, 'basic')).toBe('Patrón Puntos');
    expect(findLockedDesignChoice({ pattern: 'none' }, { pattern: 'dots' }, 'free')).toBeNull();
    expect(findLockedDesignChoice({ pattern: 'dots' }, { pattern: 'dots' }, 'free')).toBeNull();
    expect(findLockedDesignChoice({ pattern: 'grid' }, null, 'elite')).toBeNull();
  });
  it('treats a key missing from the saved design as its default (not a change)', () => {
    // El autosave web manda la forma "cuadrado" (Basic) aunque nadie la eligió.
    expect(findLockedDesignChoice({ stampShape: 'square' }, { template: 'classic' }, 'free')).toBeNull();
    expect(findLockedDesignChoice({ stampShape: 'circle' }, { template: 'classic' }, 'free')).toBe('Círculo');
  });
  it('allows the default points style of each card type on a new card', () => {
    expect(findLockedDesignChoice({ cardType: 'stamps', pointsStyle: 'stamps' }, null, 'free')).toBeNull();
    expect(findLockedDesignChoice({ cardType: 'points', pointsStyle: 'number' }, null, 'free')).toBeNull();
    expect(findLockedDesignChoice({ cardType: 'points', pointsStyle: 'stamps' }, null, 'free')).toBe('Sellos');
  });
  it('still blocks choosing the default again after the card saved another value', () => {
    expect(findLockedDesignChoice({ stampShape: 'square' }, { stampShape: 'circle' }, 'free')).toBe('Cuadrado');
  });
});
