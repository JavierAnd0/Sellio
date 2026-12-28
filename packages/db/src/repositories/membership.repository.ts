import type { IMembershipRepository, Membership } from '@sellio/domain';
import type { SupabaseClient } from '@supabase/supabase-js';

import { createClient } from '../server';
import type { Database, Json, PointTxSource, PointTxType, Tables } from '../types';

type MembershipRow = Tables<'memberships'>;

function membershipRowToEntity(row: MembershipRow): Membership {
  return {
    id: row.id,
    cardId: row.card_id,
    customerId: row.customer_id,
    slug: row.slug,
    points: row.points,
    memberNumber: row.member_number,
    joinedAt: new Date(row.joined_at),
    lastActivityAt: row.last_activity_at ? new Date(row.last_activity_at) : null,
  };
}

export class SupabaseMembershipRepository implements IMembershipRepository {
  async create(cardId: string, customerId: string): Promise<Membership> {
    const db = await createClient();

    const { data, error } = await db
      .from('memberships')
      .insert({ card_id: cardId, customer_id: customerId })
      .select()
      .single();

    if (error) throw new Error(error.message);

    return membershipRowToEntity(data);
  }

  async findBySlug(slug: string): Promise<Membership | null> {
    const db = await createClient();

    const { data, error } = await db
      .from('memberships')
      .select()
      .eq('slug', slug)
      .maybeSingle();

    if (error) throw new Error(error.message);
    if (!data) return null;

    return membershipRowToEntity(data);
  }

  async countByCard(cardId: string, client?: SupabaseClient<Database>): Promise<number> {
    const db = client ?? (await createClient());
    const { count, error } = await db
      .from('memberships')
      .select('*', { count: 'exact', head: true })
      .eq('card_id', cardId);
    if (error) throw new Error(error.message);
    return count ?? 0;
  }

  /**
   * Clientes, puntos y scans de varias tarjetas en una sola consulta (RPC
   * `card_stats`, agregada en la base: sin traer filas ni tope de 1000).
   * Las tarjetas sin clientes vuelven en cero.
   */
  async statsByCards(
    cardIds: string[],
    client?: SupabaseClient<Database>,
  ): Promise<Map<string, { members: number; totalPoints: number; totalScans: number }>> {
    const stats = new Map<string, { members: number; totalPoints: number; totalScans: number }>();
    if (cardIds.length === 0) return stats;
    const db = client ?? (await createClient());
    const { data, error } = await db.rpc('card_stats', { p_card_ids: cardIds });
    if (error) throw new Error(error.message);
    for (const row of data ?? []) {
      stats.set(row.card_id, {
        members: Number(row.members ?? 0),
        totalPoints: Number(row.total_points ?? 0),
        totalScans: Number(row.total_scans ?? 0),
      });
    }
    return stats;
  }

  async countScansByCard(cardId: string, client?: SupabaseClient<Database>): Promise<number> {
    const db = client ?? (await createClient());
    const { count, error } = await db
      .from('point_transactions')
      .select('id, memberships!inner(card_id)', { count: 'exact', head: true })
      .eq('memberships.card_id', cardId);
      
    if (error) {
      console.error('Error counting scans by card:', error);
      return 0;
    }
    return count ?? 0;
  }

  async findByCardAndCustomer(cardId: string, customerId: string): Promise<Membership | null> {
    const db = await createClient();

    const { data, error } = await db
      .from('memberships')
      .select()
      .eq('card_id', cardId)
      .eq('customer_id', customerId)
      .maybeSingle();

    if (error) throw new Error(error.message);
    if (!data) return null;

    return membershipRowToEntity(data);
  }

  async addPoints(
    membershipId: string,
    points: number,
    source: Extract<PointTxSource, 'manual' | 'admin'>,
    createdBy?: string,
  ): Promise<number> {
    const { newPoints } = await this.recordPointTransaction(membershipId, {
      type: 'earn',
      points,
      source,
      createdBy,
    });
    return newPoints;
  }

  /**
   * Añade una fila al ledger (append-only) y sincroniza la caché de puntos.
   * `points` es positivo para earn y negativo para redeem/adjust.
   * El saldo lo comprueba el trigger, con la membresía bloqueada: aquí no se
   * lee antes, porque dos cajas a la vez pasarían ambas la comprobación.
   * Lanza `InsufficientPointsError` si una resta deja el saldo negativo, y
   * `DuplicatePointTransactionError` si `idempotencyKey` ya se usó.
   */
  async recordPointTransaction(
    membershipId: string,
    tx: {
      type: PointTxType;
      points: number;
      source: PointTxSource;
      createdBy?: string;
      idempotencyKey?: string;
      metadata?: Json;
    },
    /**
     * Cliente con el que escribir. `memberships` no tiene política de UPDATE,
     * así que con el cliente de sesión la caché de puntos no se actualiza:
     * los server actions autorizan primero y pasan el cliente de servicio
     * (mismo patrón que el check-in).
     */
    client?: SupabaseClient<Database>,
  ): Promise<{ txId: string; newPoints: number }> {
    const db = client ?? (await createClient());

    const { data: inserted, error: txError } = await db
      .from('point_transactions')
      .insert({
        membership_id: membershipId,
        type: tx.type,
        points: tx.points,
        source: tx.source,
        idempotency_key: tx.idempotencyKey ?? crypto.randomUUID(),
        created_by: tx.createdBy ?? null,
        metadata: tx.metadata ?? {},
      })
      .select('id')
      .single();

    if (txError) {
      // 23505 = unique_violation sobre idempotency_key
      if (txError.code === '23505') throw new DuplicatePointTransactionError();
      // SL001 = saldo insuficiente (trigger pt_sync_membership); details = saldo actual
      if (txError.code === 'SL001') throw new InsufficientPointsError(Number(txError.details));
      throw new Error(txError.message);
    }

    // El trigger `pt_sync_membership` suma el movimiento a la caché de forma
    // atómica; leer el saldo resultante en vez de escribirlo evita perder
    // sumas concurrentes (dos cajas a la vez).
    const { data: after, error: afterError } = await db
      .from('memberships')
      .select('points')
      .eq('id', membershipId)
      .single();
    if (afterError || !after) throw new Error(afterError?.message ?? 'Membership not found');

    return { txId: inserted.id, newPoints: after.points };
  }
}

export class InsufficientPointsError extends Error {
  constructor(readonly currentPoints: number) {
    super('Insufficient points');
    this.name = 'InsufficientPointsError';
  }
}

export class DuplicatePointTransactionError extends Error {
  constructor() {
    super('Duplicate point transaction');
    this.name = 'DuplicatePointTransactionError';
  }
}
