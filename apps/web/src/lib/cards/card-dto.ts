import type { Card, RewardTier } from '@sellio/domain';

import { buildCheckInUrl } from './public-url';

/** Cifras de la tarjeta, con la misma definición que la lista de la web. */
export interface CardStats {
  /** Clientes con la tarjeta (memberships). */
  activeMembers: number;
  /** Suma de los puntos (o sellos) que tienen hoy sus clientes. */
  totalPoints: number;
  /** Movimientos registrados (point_transactions) de la tarjeta. */
  totalScans: number;
}

export interface CardDTO extends CardStats {
  id: string;
  name: string;
  description: string | null;
  pointsPerCheckin: number;
  pointsForReward: number;
  rewardDescription: string;
  /** Premios además del base, del más barato al más caro. */
  rewardTiers: RewardTier[];
  maxMembers: number | null;
  active: boolean;
  design: Record<string, unknown>;
  publicUrl: string;
}

export function toCardDTO(card: Card, orgSlug: string, stats: CardStats): CardDTO {
  return {
    id: card.id,
    name: card.name,
    description: card.description,
    pointsPerCheckin: card.pointsPerCheckin,
    pointsForReward: card.pointsForReward,
    rewardDescription: card.rewardDescription,
    rewardTiers: card.rewardTiers,
    maxMembers: card.maxMembers,
    active: card.active,
    design: card.design,
    activeMembers: stats.activeMembers,
    totalPoints: stats.totalPoints,
    totalScans: stats.totalScans,
    publicUrl: buildCheckInUrl(orgSlug),
  };
}
