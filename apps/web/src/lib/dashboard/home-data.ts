import type { createClient } from '@sellio/db/server';

import { startOfDayIn } from './time';

type Db = Awaited<ReturnType<typeof createClient>>;

/** Una cifra que se pudo calcular, o `null` si la consulta falló (se muestra "—", nunca un 0 inventado). */
export type Figure = number | null;

export interface RecentMovement {
  id: string;
  type: string;
  points: number;
  createdAt: Date;
  customerName: string | null;
  customerPhone: string | null;
  cardId: string;
  /** Este movimiento deshizo una suma (puntos negativos) o un canje (positivos). metadata.undo_of */
  isUndo: boolean;
  /** Premio canjeado, si es un canje (metadata.reward). */
  reward?: string | null;
  /** Este movimiento se deshizo después (otro de la lista lo anula). */
  undone?: boolean;
}

export interface HomeData {
  /** Sumas de hoy que no se deshicieron (cada check-in o suma en caja). */
  visitsToday: Figure;
  /** Puntos netos sumados en 7 días: sumas más ajustes (deshacer una suma resta; deshacer un canje no cuenta). */
  pointsLast7Days: Figure;
  /** Clientes con sumas en 2 o más días distintos en los últimos 30. */
  returningLast30Days: Figure;
  /** Clientes registrados del negocio (la misma cifra que el menú lateral). */
  totalCustomers: Figure;
  /** Hay al menos una suma que no se deshizo. `null` si no se pudo saber. */
  hasEarnedPoints: boolean | null;
  recent: RecentMovement[] | null;
}

const EMPTY: HomeData = {
  visitsToday: 0,
  pointsLast7Days: 0,
  returningLast30Days: 0,
  totalCustomers: 0,
  hasEarnedPoints: false,
  recent: [],
};

/**
 * Cifras reales del inicio. Las tres cifras salen de `get_home_stats`
 * (SECURITY INVOKER: RLS limita a las orgs del usuario), que descuenta las
 * sumas deshechas y no sufre el tope de 1.000 filas de PostgREST.
 */
export async function loadHomeData(
  db: Db,
  {
    orgId,
    cardIds,
    timeZone,
    now = new Date(),
  }: { orgId: string; cardIds: string[]; timeZone: string | null; now?: Date },
): Promise<HomeData> {
  const customers = await db
    .from('customers')
    .select('id', { count: 'exact', head: true })
    .eq('org_id', orgId)
    .is('deleted_at', null);
  const totalCustomers = customers.error ? null : (customers.count ?? 0);
  if (cardIds.length === 0) return { ...EMPTY, totalCustomers };

  const [stats, recent] = await Promise.all([
    db.rpc('get_home_stats', {
      p_card_ids: cardIds,
      p_today: startOfDayIn(timeZone, now).toISOString(),
      p_tz: timeZone ?? 'America/Bogota',
    }),
    db
      .from('point_transactions')
      .select('id, type, points, created_at, metadata, memberships!inner(card_id, customers(name, phone))')
      .in('memberships.card_id', cardIds)
      .order('created_at', { ascending: false })
      .limit(6),
  ]);

  const row = stats.error ? null : (stats.data?.[0] ?? null);

  type RecentRow = {
    id: string;
    type: string;
    points: number;
    created_at: string;
    metadata: Record<string, unknown> | null;
    memberships: { card_id: string; customers: { name: string | null; phone: string } | null } | null;
  };

  return {
    visitsToday: row ? Number(row.visits_today) : null,
    pointsLast7Days: row ? Number(row.points_7d) : null,
    returningLast30Days: row ? Number(row.returning_30d) : null,
    totalCustomers,
    hasEarnedPoints: row ? row.has_points : null,
    recent: recent.error
      ? null
      : markUndone((recent.data ?? []) as unknown as RecentRow[]).map(({ r, undone }) => ({
          undone,
          id: r.id,
          type: r.type,
          points: r.points,
          createdAt: new Date(r.created_at),
          customerName: r.memberships?.customers?.name ?? null,
          customerPhone: r.memberships?.customers?.phone ?? null,
          cardId: r.memberships?.card_id ?? '',
          isUndo: typeof r.metadata?.undo_of === 'string',
          reward: typeof r.metadata?.reward === 'string' ? r.metadata.reward : null,
        })),
  };
}

/** Marca los movimientos que otro de la misma lista deshizo (metadata.undo_of). */
function markUndone<T extends { id: string; metadata: Record<string, unknown> | null }>(
  rows: T[],
): { r: T; undone: boolean }[] {
  const undoneIds = new Set(
    rows.map((r) => r.metadata?.undo_of).filter((id): id is string => typeof id === 'string'),
  );
  return rows.map((r) => ({ r, undone: undoneIds.has(r.id) }));
}
