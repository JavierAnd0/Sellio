import type { createClient } from '@sellio/db/server';

type Db = Awaited<ReturnType<typeof createClient>>;

const DAY_MS = 24 * 60 * 60 * 1000;
const DAY_LABELS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const SOURCE_LABELS: Record<string, string> = {
  checkin: 'Check-in',
  manual: 'Manual',
  referral: 'Referido',
  admin: 'Admin',
  import: 'Importación',
};

export interface AnalyticsCardRow {
  id: string;
  name: string;
}

export interface AnalyticsMembershipRow {
  id: string;
  card_id: string;
  joined_at: string;
  last_activity_at: string | null;
  points: number;
}

export interface AnalyticsTransactionRow {
  membership_id: string;
  type: string;
  source: string;
  points: number;
  created_at: string;
}

export interface AnalyticsCohortRow {
  cohort_month: string;
  new_users: number;
  m1_retention: number;
  m2_retention: number;
  m3_retention: number;
}

export interface AnalyticsInput {
  cards: AnalyticsCardRow[];
  memberships: AnalyticsMembershipRow[];
  /** Movimientos de los últimos 30 días. */
  transactions: AnalyticsTransactionRow[];
  redemptionsThisMonth: number;
  totalCustomers: number;
  cohorts: AnalyticsCohortRow[];
}

export interface LabeledValue {
  label: string;
  value: number;
}

export interface AnalyticsSummary {
  totalMembers: number;
  newThisMonth: number;
  checkinsThisMonth: number;
  pointsIssuedThisMonth: number;
  redemptionsThisMonth: number;
  activeMembers: number;
  /** Porcentaje entero 0-100. */
  activityRate: number;
  totalCustomers: number;
  membersByDay: LabeledValue[];
  /** 24 cubetas, hora UTC. */
  txByHour: LabeledValue[];
  /** Domingo a sábado, día UTC. */
  txByDayOfWeek: LabeledValue[];
  sourceBreakdown: { key: string; label: string; value: number }[];
  cardStats: {
    id: string;
    name: string;
    members: number;
    totalPoints: number;
    checkinsMonth: number;
    active: number;
  }[];
  cohorts: { cohortMonth: string; newUsers: number; m1: number; m2: number; m3: number }[];
}

/** Agregación pura de las analíticas (mismos cálculos que tenía la página). */
export function computeAnalytics(input: AnalyticsInput, now: Date): AnalyticsSummary {
  const { cards, memberships, transactions: txLast30 } = input;
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const thirtyDaysAgo = new Date(now.getTime() - 30 * DAY_MS);

  const txThisMonth = txLast30.filter((t) => new Date(t.created_at) >= startOfMonth);
  const isActive = (m: AnalyticsMembershipRow) =>
    !!m.last_activity_at && new Date(m.last_activity_at) >= thirtyDaysAgo;

  const totalMembers = memberships.length;
  const activeMembers = memberships.filter(isActive).length;

  const last30Days = Array.from({ length: 30 }, (_, i) => {
    const d = new Date(thirtyDaysAgo);
    d.setDate(d.getDate() + i);
    return d.toISOString().split('T')[0]!;
  });

  return {
    totalMembers,
    newThisMonth: memberships.filter((m) => new Date(m.joined_at) >= startOfMonth).length,
    checkinsThisMonth: txThisMonth.filter((t) => t.source === 'checkin').length,
    pointsIssuedThisMonth: txThisMonth.filter((t) => t.type === 'earn').reduce((s, t) => s + t.points, 0),
    redemptionsThisMonth: input.redemptionsThisMonth,
    activeMembers,
    activityRate: totalMembers > 0 ? Math.round((activeMembers / totalMembers) * 100) : 0,
    totalCustomers: input.totalCustomers,
    membersByDay: last30Days.map((day) => ({
      label: day.slice(8),
      value: memberships.filter((m) => m.joined_at.startsWith(day)).length,
    })),
    txByHour: Array.from({ length: 24 }, (_, h) => ({
      label: h % 6 === 0 ? `${h}h` : '',
      value: txLast30.filter((t) => new Date(t.created_at).getUTCHours() === h).length,
    })),
    txByDayOfWeek: DAY_LABELS.map((label, i) => ({
      label,
      value: txLast30.filter((t) => new Date(t.created_at).getUTCDay() === i).length,
    })),
    sourceBreakdown: Object.entries(SOURCE_LABELS)
      .map(([key, label]) => ({ key, label, value: txLast30.filter((t) => t.source === key).length }))
      .filter((s) => s.value > 0),
    cardStats: cards.map((card) => {
      const cardMemberships = memberships.filter((m) => m.card_id === card.id);
      const ids = new Set(cardMemberships.map((m) => m.id));
      return {
        id: card.id,
        name: card.name,
        members: cardMemberships.length,
        totalPoints: cardMemberships.reduce((s, m) => s + m.points, 0),
        checkinsMonth: txThisMonth.filter((t) => ids.has(t.membership_id) && t.source === 'checkin').length,
        active: cardMemberships.filter(isActive).length,
      };
    }),
    cohorts: input.cohorts.map((c) => ({
      cohortMonth: c.cohort_month,
      newUsers: c.new_users,
      m1: c.m1_retention,
      m2: c.m2_retention,
      m3: c.m3_retention,
    })),
  };
}

const PAGE_SIZE = 1000;

/**
 * Pide una consulta página por página hasta traer todas sus filas: Supabase
 * devuelve como máximo 1.000 por consulta y un total calculado con la primera
 * página no es el total.
 */
async function fetchAllRows<T>(
  page: (from: number, to: number) => PromiseLike<{ data: unknown[] | null; error: unknown }>,
): Promise<{ data: T[]; error: unknown }> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await page(from, from + PAGE_SIZE - 1);
    if (error) return { data: [], error };
    rows.push(...((data ?? []) as T[]));
    if (!data || data.length < PAGE_SIZE) return { data: rows, error: null };
  }
}

/**
 * Consulta y calcula las analíticas de un negocio. Si cualquier consulta falla
 * lanza el error: una cifra que no se pudo calcular nunca se devuelve como 0.
 */
export async function loadAnalytics(db: Db, orgId: string, now: Date): Promise<AnalyticsSummary> {
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const thirtyDaysAgo = new Date(now.getTime() - 30 * DAY_MS);

  const cardsRes = await db
    .from('cards')
    .select('id, name')
    .eq('org_id', orgId)
    .eq('active', true);
  if (cardsRes.error) throw cardsRes.error;
  const cards = cardsRes.data ?? [];
  const cardIds = cards.map((c) => c.id);

  const [membershipsRes, customersRes, redemptionsRes, cohortRes, txRes] = await Promise.all([
    cardIds.length > 0
      ? fetchAllRows<AnalyticsMembershipRow>((from, to) =>
          db
            .from('memberships')
            .select('id, card_id, joined_at, last_activity_at, points')
            .in('card_id', cardIds)
            .order('id')
            .range(from, to),
        )
      : Promise.resolve({ data: [] as AnalyticsMembershipRow[], error: null }),
    db.from('customers').select('*', { count: 'exact', head: true }).eq('org_id', orgId).is('deleted_at', null),
    cardIds.length > 0
      ? db
          .from('redemptions')
          .select('id, memberships!inner(card_id)', { count: 'exact', head: true })
          .in('memberships.card_id', cardIds)
          .gte('redeemed_at', startOfMonth.toISOString())
      : Promise.resolve({ count: 0, error: null }),
    db.rpc('get_cohort_retention', { p_org_id: orgId }),
    cardIds.length > 0
      ? fetchAllRows<AnalyticsTransactionRow>((from, to) =>
          db
            .from('point_transactions')
            .select('membership_id, type, source, points, created_at, memberships!inner(card_id)')
            .in('memberships.card_id', cardIds)
            .gte('created_at', thirtyDaysAgo.toISOString())
            .order('created_at')
            .range(from, to),
        )
      : Promise.resolve({ data: [] as AnalyticsTransactionRow[], error: null }),
  ]);
  for (const res of [membershipsRes, customersRes, redemptionsRes, cohortRes, txRes]) {
    if (res.error) throw res.error;
  }

  const memberships = membershipsRes.data;
  const transactions = txRes.data;

  return computeAnalytics(
    {
      cards,
      memberships,
      transactions,
      redemptionsThisMonth: redemptionsRes.count ?? 0,
      totalCustomers: customersRes.count ?? 0,
      cohorts: cohortRes.data ?? [],
    },
    now,
  );
}
