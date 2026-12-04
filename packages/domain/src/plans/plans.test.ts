import { describe, expect, it } from 'vitest';

import {
  PLAN_CARD_LIMIT,
  PLAN_CUSTOMER_GRACE,
  PLAN_CUSTOMER_LIMIT,
  canEnrollNewCustomer,
  cardLimit,
  customerCapState,
  effectiveTier,
  isTrialActive,
  maxCustomersForEnrollment,
  checkInOrgThrottle,
  CHECKIN_NEW_CUSTOMER_THROTTLE,
  showsSellioBrand,
} from './plans';

describe('plan limits', () => {
  it('defines cards, customers and grace per plan', () => {
    expect(PLAN_CARD_LIMIT).toEqual({ free: 1, basic: 3, elite: null, enterprise: null });
    expect(PLAN_CUSTOMER_LIMIT).toEqual({ free: 50, basic: 500, elite: null, enterprise: null });
    expect(PLAN_CUSTOMER_GRACE).toEqual({ free: 10, basic: 50, elite: null, enterprise: null });
  });

  it('cardLimit reads the plan table', () => {
    expect(cardLimit('free')).toBe(1);
    expect(cardLimit('basic')).toBe(3);
    expect(cardLimit('elite')).toBeNull();
    expect(cardLimit('enterprise')).toBeNull();
  });
});

describe('customerCapState', () => {
  it.each([
    [0, 'ok'],
    [39, 'ok'],
    [40, 'near'],
    [49, 'near'],
    [50, 'over'],
    [59, 'over'],
    [60, 'blocked'],
    [75, 'blocked'],
  ] as const)('free with %i customers is %s', (count, state) => {
    expect(customerCapState('free', count)).toBe(state);
  });

  it.each([
    [399, 'ok'],
    [400, 'near'],
    [499, 'near'],
    [500, 'over'],
    [549, 'over'],
    [550, 'blocked'],
  ] as const)('basic with %i customers is %s', (count, state) => {
    expect(customerCapState('basic', count)).toBe(state);
  });

  it('never limits elite or enterprise (null limit)', () => {
    expect(customerCapState('elite', 1_000_000)).toBe('ok');
    expect(customerCapState('enterprise', 1_000_000)).toBe('ok');
  });
});

describe('canEnrollNewCustomer', () => {
  it('lets the free plan grow up to 59 customers; the 60th is cut', () => {
    expect(canEnrollNewCustomer('free', 49)).toBe(true);
    expect(canEnrollNewCustomer('free', 58)).toBe(true);
    expect(canEnrollNewCustomer('free', 59)).toBe(false);
    expect(canEnrollNewCustomer('free', 60)).toBe(false);
  });

  it('cuts basic at 550', () => {
    expect(canEnrollNewCustomer('basic', 548)).toBe(true);
    expect(canEnrollNewCustomer('basic', 549)).toBe(false);
  });

  it('never cuts elite', () => {
    expect(canEnrollNewCustomer('elite', 10_000)).toBe(true);
  });
});

describe('maxCustomersForEnrollment', () => {
  it('is the hard cut minus one (the last customer that may enter)', () => {
    expect(maxCustomersForEnrollment('free')).toBe(59);
    expect(maxCustomersForEnrollment('basic')).toBe(549);
    expect(maxCustomersForEnrollment('elite')).toBeNull();
  });
});

describe('trial and effective tier', () => {
  const now = new Date('2026-12-04T12:00:00Z');
  const future = new Date('2026-12-10T00:00:00Z');
  const past = new Date('2026-12-01T00:00:00Z');

  it('a free org within its trial gets elite', () => {
    expect(isTrialActive({ plan: 'free', trialEndsAt: future }, now)).toBe(true);
    expect(effectiveTier({ plan: 'free', trialEndsAt: future }, now)).toBe('elite');
  });

  it('a free org after the trial (or without one) is free', () => {
    expect(effectiveTier({ plan: 'free', trialEndsAt: past }, now)).toBe('free');
    expect(effectiveTier({ plan: 'free', trialEndsAt: null }, now)).toBe('free');
    expect(isTrialActive({ plan: 'free', trialEndsAt: past }, now)).toBe(false);
  });

  it('paid plans keep their own tier', () => {
    expect(effectiveTier({ plan: 'basic', trialEndsAt: future }, now)).toBe('basic');
    expect(effectiveTier({ plan: 'elite', trialEndsAt: null }, now)).toBe('elite');
    expect(effectiveTier({ plan: 'enterprise', trialEndsAt: null }, now)).toBe('enterprise');
    expect(isTrialActive({ plan: 'basic', trialEndsAt: future }, now)).toBe(false);
  });

  it('shows the Sellio brand only on the free tier', () => {
    expect(showsSellioBrand('free')).toBe(true);
    expect(showsSellioBrand('basic')).toBe(false);
    expect(showsSellioBrand('elite')).toBe(false);
    expect(showsSellioBrand('enterprise')).toBe(false);
  });
});

describe('checkInOrgThrottle', () => {
  it('applies the per-org throttle only to plans with a customer cap', () => {
    expect(checkInOrgThrottle('free')).toEqual(CHECKIN_NEW_CUSTOMER_THROTTLE.perOrg);
    expect(checkInOrgThrottle('basic')).toEqual(CHECKIN_NEW_CUSTOMER_THROTTLE.perOrg);
    expect(checkInOrgThrottle('elite')).toBeNull();
    expect(checkInOrgThrottle('enterprise')).toBeNull();
  });
});
