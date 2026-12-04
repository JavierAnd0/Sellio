import type { Card } from '@sellio/domain';

import { buildCheckInUrl } from './public-url';

export interface CardDTO {
  id: string;
  name: string;
  description: string | null;
  pointsPerCheckin: number;
  pointsForReward: number;
  rewardDescription: string;
  maxMembers: number | null;
  active: boolean;
  design: Record<string, unknown>;
  activeMembers: number;
  publicUrl: string;
}

export function toCardDTO(card: Card, orgSlug: string, activeMembers: number): CardDTO {
  return {
    id: card.id,
    name: card.name,
    description: card.description,
    pointsPerCheckin: card.pointsPerCheckin,
    pointsForReward: card.pointsForReward,
    rewardDescription: card.rewardDescription,
    maxMembers: card.maxMembers,
    active: card.active,
    design: card.design,
    activeMembers,
    publicUrl: buildCheckInUrl(orgSlug),
  };
}
