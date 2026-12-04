import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Organization } from '@sellio/domain';

import { getEffectiveTier, getTrialDaysLeft, isTrialExpired } from './trial';

const base = {
  id: 'o', slug: 'cafe', name: 'Café', logoUrl: null, primaryColor: '#E8341A', country: 'CO',
  timezone: 'America/Bogota', createdAt: new Date(), updatedAt: new Date(),
} as const;
const org = (plan: Organization['plan'], trialEndsAt: Date | null): Organization => ({ ...base, plan, trialEndsAt });

describe('trial', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-04T12:00:00Z'));
  });
  afterEach(() => vi.useRealTimers());

  it('gives elite during a running trial', () => {
    const o = org('free', new Date('2026-12-14T12:00:00Z'));
    expect(getEffectiveTier(o)).toBe('elite');
    expect(getTrialDaysLeft(o)).toBe(10);
    expect(isTrialExpired(o)).toBe(false);
  });

  it('falls back to free when the trial ended', () => {
    const o = org('free', new Date('2026-12-01T00:00:00Z'));
    expect(getEffectiveTier(o)).toBe('free');
    expect(getTrialDaysLeft(o)).toBe(0);
    expect(isTrialExpired(o)).toBe(true);
  });

  it('keeps the tier of paid plans', () => {
    expect(getEffectiveTier(org('basic', new Date('2026-12-14T12:00:00Z')))).toBe('basic');
    expect(getEffectiveTier(org('elite', null))).toBe('elite');
    expect(isTrialExpired(org('basic', new Date('2026-12-01T00:00:00Z')))).toBe(false);
  });
});
