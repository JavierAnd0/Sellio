import {
  parseRewardTiers,
  type Card,
  type CreateCardInput,
  type ICardRepository,
  type UpdateCardInput,
} from '@sellio/domain';
import type { SupabaseClient } from '@supabase/supabase-js';

import { createClient } from '../server';
import type { Database, Json, Tables } from '../types';

type CardRow = Tables<'cards'>;

export function cardRowToEntity(row: CardRow): Card {
  return {
    id: row.id,
    orgId: row.org_id,
    name: row.name,
    description: row.description,
    pointsPerCheckin: row.points_per_checkin,
    pointsForReward: row.points_for_reward,
    rewardDescription: row.reward_description,
    rewardTiers: parseRewardTiers(row.reward_tiers),
    maxMembers: row.max_members,
    design: (row.design as Record<string, unknown>) ?? {},
    active: row.active,
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
  };
}

export class SupabaseCardRepository implements ICardRepository {
  /** `client` permite pasar un cliente con bearer (API móvil), que no tiene cookies. */
  async create(input: CreateCardInput, client?: SupabaseClient<Database>): Promise<Card> {
    const db = client ?? (await createClient());

    const { data, error } = await db
      .from('cards')
      .insert({
        org_id: input.orgId,
        name: input.name,
        description: input.description ?? null,
        points_per_checkin: input.pointsPerCheckin,
        points_for_reward: input.pointsForReward,
        reward_description: input.rewardDescription,
        reward_tiers: (input.rewardTiers ?? []) as unknown as Json,
        max_members: input.maxMembers ?? null,
        design: (input.design ?? {}) as unknown as Json,
      })
      .select()
      .single();

    if (error) throw new Error(error.message);

    return cardRowToEntity(data);
  }

  async findById(id: string, client?: SupabaseClient<Database>): Promise<Card | null> {
    const db = client ?? (await createClient());

    const { data, error } = await db
      .from('cards')
      .select()
      .eq('id', id)
      .maybeSingle();

    // 22P02: el id no es un UUID (p. ej. /cards/abc); no existe, no es un error del servidor.
    if (error?.code === '22P02') return null;
    if (error) throw new Error(error.message);
    if (!data) return null;

    return cardRowToEntity(data);
  }

  async findByOrg(orgId: string, client?: SupabaseClient<Database>): Promise<Card[]> {
    const db = client ?? (await createClient());

    const { data, error } = await db
      .from('cards')
      .select()
      .eq('org_id', orgId)
      .order('created_at', { ascending: false });

    if (error) throw new Error(error.message);

    return (data ?? []).map(cardRowToEntity);
  }

  async update(id: string, input: UpdateCardInput, client?: SupabaseClient<Database>): Promise<Card> {
    const db = client ?? (await createClient());

    const dbUpdates: Partial<CardRow> = {};
    if (input.name !== undefined) dbUpdates.name = input.name;
    if (input.description !== undefined) dbUpdates.description = input.description;
    if (input.pointsPerCheckin !== undefined) dbUpdates.points_per_checkin = input.pointsPerCheckin;
    if (input.pointsForReward !== undefined) dbUpdates.points_for_reward = input.pointsForReward;
    if (input.rewardDescription !== undefined) dbUpdates.reward_description = input.rewardDescription;
    if (input.rewardTiers !== undefined) dbUpdates.reward_tiers = input.rewardTiers as unknown as Json;
    if (input.maxMembers !== undefined) dbUpdates.max_members = input.maxMembers;
    if (input.design !== undefined) dbUpdates.design = input.design as unknown as Json;
    if (input.active !== undefined) dbUpdates.active = input.active;

    const { data, error } = await db
      .from('cards')
      .update(dbUpdates)
      .eq('id', id)
      .select()
      .single();

    if (error) throw new Error(error.message);

    return cardRowToEntity(data);
  }

  /**
   * Returns true if the card has ever had member activity
   * (scans or point transactions), meaning it has been "live".
   */
  async hasMemberActivity(id: string, client?: SupabaseClient<Database>): Promise<boolean> {
    const db = client ?? (await createClient());
    const { count } = await db
      .from('memberships')
      .select('id', { count: 'exact', head: true })
      .eq('card_id', id);
    return (count ?? 0) > 0;
  }

  /**
   * Hard-deletes cards that were never used (no scans / transactions).
   * Soft-deletes cards that have member history to preserve referential integrity.
   * Returns which of the two happened.
   */
  async delete(id: string, client?: SupabaseClient<Database>): Promise<'deleted' | 'deactivated'> {
    const db = client ?? (await createClient());
    const hasActivity = await this.hasMemberActivity(id, db);

    if (hasActivity) {
      // Preserve history — just deactivate
      const { error } = await db
        .from('cards')
        .update({ active: false })
        .eq('id', id);
      if (error) throw new Error(error.message);
      return 'deactivated';
    } else {
      // Never used — wipe completely
      const { error } = await db
        .from('cards')
        .delete()
        .eq('id', id);
      if (error) throw new Error(error.message);
      return 'deleted';
    }
  }
}
