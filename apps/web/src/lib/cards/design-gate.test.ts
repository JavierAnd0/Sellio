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
});
