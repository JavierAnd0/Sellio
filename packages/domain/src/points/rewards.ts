import { z } from 'zod';

/**
 * Premios por nivel. El premio base de la tarjeta (pointsForReward y
 * rewardDescription) es siempre el primero; `rewardTiers` guarda los demás,
 * más caros. El cliente decide si canjea uno barato o sigue juntando.
 */

export const MAX_EXTRA_REWARDS = 5;

export const rewardTierSchema = z.object({
  points: z.number().int().positive(),
  description: z.string().trim().min(1).max(80),
});

export type RewardTier = z.infer<typeof rewardTierSchema>;

interface CardRewards {
  pointsForReward: number;
  rewardDescription: string;
  rewardTiers?: RewardTier[] | null;
}

/** Todos los premios, del más barato al más caro, sin dos con el mismo costo. */
export function rewardTiers(card: CardRewards): RewardTier[] {
  const all = [{ points: card.pointsForReward, description: card.rewardDescription }, ...(card.rewardTiers ?? [])];
  const byPoints = new Map<number, RewardTier>();
  for (const t of all) if (!byPoints.has(t.points)) byPoints.set(t.points, t);
  return [...byPoints.values()].sort((a, b) => a.points - b.points);
}

/** Los premios que ya alcanza con `points`. */
export function reachableRewards(points: number, card: CardRewards): RewardTier[] {
  return rewardTiers(card).filter((t) => points >= t.points);
}

/** El siguiente premio que todavía no alcanza, o null si ya alcanza todos. */
export function nextReward(points: number, card: CardRewards): RewardTier | null {
  return rewardTiers(card).find((t) => points < t.points) ?? null;
}

/** Lee la columna jsonb sin confiar en su forma: descarta lo que no es válido. */
export function parseRewardTiers(value: unknown): RewardTier[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((v) => {
    const r = rewardTierSchema.safeParse(v);
    return r.success ? [r.data] : [];
  });
}
