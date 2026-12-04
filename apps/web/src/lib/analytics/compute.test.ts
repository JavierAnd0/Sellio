import { describe, expect, it } from 'vitest';

import { computeAnalytics, type AnalyticsInput } from './compute';

const now = new Date('2026-12-15T15:00:00.000Z');

function input(overrides: Partial<AnalyticsInput> = {}): AnalyticsInput {
  return {
    cards: [],
    memberships: [],
    transactions: [],
    redemptionsThisMonth: 0,
    totalCustomers: 0,
    cohorts: [],
    ...overrides,
  };
}

describe('computeAnalytics', () => {
  it('counts only this month joins in newThisMonth', () => {
    const s = computeAnalytics(
      input({
        memberships: [
          { id: 'm1', card_id: 'c1', joined_at: '2026-12-10T12:00:00.000Z', last_activity_at: null, points: 0 },
          { id: 'm2', card_id: 'c1', joined_at: '2026-11-20T12:00:00.000Z', last_activity_at: null, points: 0 },
        ],
      }),
      now,
    );
    expect(s.totalMembers).toBe(2);
    expect(s.newThisMonth).toBe(1);
  });

  it('activityRate is 0 when there are no members', () => {
    expect(computeAnalytics(input(), now).activityRate).toBe(0);
  });

  it('computes the activity rate from members active in the last 30 days', () => {
    const s = computeAnalytics(
      input({
        memberships: [
          { id: 'm1', card_id: 'c1', joined_at: '2026-10-01T00:00:00.000Z', last_activity_at: '2026-12-14T00:00:00.000Z', points: 3 },
          { id: 'm2', card_id: 'c1', joined_at: '2026-10-01T00:00:00.000Z', last_activity_at: '2026-09-01T00:00:00.000Z', points: 5 },
        ],
      }),
      now,
    );
    expect(s.activeMembers).toBe(1);
    expect(s.activityRate).toBe(50);
  });

  it('groups transactions by UTC hour into 24 buckets', () => {
    const s = computeAnalytics(
      input({
        transactions: [
          { membership_id: 'm1', type: 'earn', source: 'checkin', points: 1, created_at: '2026-12-14T03:10:00.000Z' },
          { membership_id: 'm1', type: 'earn', source: 'checkin', points: 1, created_at: '2026-12-13T03:50:00.000Z' },
        ],
      }),
      now,
    );
    expect(s.txByHour).toHaveLength(24);
    expect(s.txByHour[3]!.value).toBe(2);
    expect(s.txByHour[0]!.label).toBe('0h');
    expect(s.txByHour[1]!.label).toBe('');
    expect(s.txByDayOfWeek).toHaveLength(7);
  });

  it('builds 30 daily buckets, source breakdown with keys and per-card stats', () => {
    const s = computeAnalytics(
      input({
        cards: [{ id: 'c1', name: 'Café' }],
        memberships: [
          { id: 'm1', card_id: 'c1', joined_at: '2026-12-14T08:00:00.000Z', last_activity_at: '2026-12-14T08:00:00.000Z', points: 7 },
        ],
        transactions: [
          { membership_id: 'm1', type: 'earn', source: 'checkin', points: 4, created_at: '2026-12-14T08:00:00.000Z' },
          { membership_id: 'm1', type: 'earn', source: 'manual', points: 2, created_at: '2026-12-02T08:00:00.000Z' },
        ],
        redemptionsThisMonth: 3,
        totalCustomers: 9,
      }),
      now,
    );
    expect(s.membersByDay).toHaveLength(30);
    expect(s.sourceBreakdown).toEqual([
      { key: 'checkin', label: 'Check-in', value: 1 },
      { key: 'manual', label: 'Manual', value: 1 },
    ]);
    expect(s.checkinsThisMonth).toBe(1);
    expect(s.pointsIssuedThisMonth).toBe(6);
    expect(s.redemptionsThisMonth).toBe(3);
    expect(s.totalCustomers).toBe(9);
    expect(s.cardStats).toEqual([
      { id: 'c1', name: 'Café', members: 1, totalPoints: 7, checkinsMonth: 1, active: 1 },
    ]);
  });

  it('maps cohort rows to camelCase', () => {
    const s = computeAnalytics(
      // Forma real de get_cohort_retention: to_char(..., 'YYYY-MM') y porcentaje con un decimal.
      input({ cohorts: [{ cohort_month: '2026-10', new_users: 13, m1_retention: 76.9, m2_retention: 30.8, m3_retention: 0 }] }),
      now,
    );
    expect(s.cohorts).toEqual([{ cohortMonth: '2026-10', newUsers: 13, m1: 76.9, m2: 30.8, m3: 0 }]);
  });
});
