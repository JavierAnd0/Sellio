import { describe, expect, it } from 'vitest';

import { nextReward, parseRewardTiers, reachableRewards, rewardTiers } from './rewards';

const card = {
  pointsForReward: 100,
  rewardDescription: 'Un café',
  rewardTiers: [
    { points: 300, description: 'Almuerzo' },
    { points: 150, description: 'Desayuno' },
  ],
};

describe('premios por nivel', () => {
  it('pone el premio base primero y ordena por costo', () => {
    expect(rewardTiers(card).map((t) => t.points)).toEqual([100, 150, 300]);
  });

  it('sin premios extra queda solo el base', () => {
    expect(rewardTiers({ pointsForReward: 10, rewardDescription: 'Café' })).toEqual([
      { points: 10, description: 'Café' },
    ]);
  });

  it('descarta un premio extra con el mismo costo que otro', () => {
    expect(rewardTiers({ ...card, rewardTiers: [{ points: 100, description: 'Otro' }] })).toHaveLength(1);
  });

  it('dice cuáles alcanza y cuál sigue', () => {
    expect(reachableRewards(160, card).map((t) => t.description)).toEqual(['Un café', 'Desayuno']);
    expect(nextReward(160, card)?.description).toBe('Almuerzo');
    expect(nextReward(400, card)).toBeNull();
    expect(reachableRewards(50, card)).toEqual([]);
  });

  it('lee la columna sin confiar en su forma', () => {
    expect(parseRewardTiers(null)).toEqual([]);
    expect(parseRewardTiers([{ points: 150, description: 'Desayuno' }, { points: -1, description: 'x' }, 'nada'])).toEqual([
      { points: 150, description: 'Desayuno' },
    ]);
  });
});
