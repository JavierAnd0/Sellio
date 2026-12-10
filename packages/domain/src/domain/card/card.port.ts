import type { RewardTier } from '../../points/rewards';

import type { Card } from './card.entity';

export interface CreateCardInput {
  orgId: string;
  name: string;
  description?: string | null;
  pointsPerCheckin: number;
  pointsForReward: number;
  rewardDescription: string;
  rewardTiers?: RewardTier[];
  maxMembers?: number | null;
  design?: Record<string, unknown>;
}

export interface UpdateCardInput {
  name?: string;
  description?: string | null;
  pointsPerCheckin?: number;
  pointsForReward?: number;
  rewardDescription?: string;
  rewardTiers?: RewardTier[];
  maxMembers?: number | null;
  design?: Record<string, unknown>;
  active?: boolean;
}

export interface ICardRepository {
  create(input: CreateCardInput): Promise<Card>;
  findById(id: string): Promise<Card | null>;
  findByOrg(orgId: string): Promise<Card[]>;
  update(id: string, input: UpdateCardInput): Promise<Card>;
  /** Borra la tarjeta; con historial de clientes solo la desactiva. Dice cuál de las dos pasó. */
  delete(id: string): Promise<'deleted' | 'deactivated'>;
}
