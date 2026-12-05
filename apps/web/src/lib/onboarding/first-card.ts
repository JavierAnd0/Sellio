import { cardInputSchema } from '@/lib/cards/card-service';

export interface FirstCardInput {
  cardName: string;
  businessName?: string;
  description?: string | null;
  rewardDescription: string;
  pointsPerCheckin: number;
  pointsForReward: number;
  maxMembers?: string | number | null;
  /** Diseño en el mismo formato que guarda el builder; debe traer cardType. */
  design: Record<string, unknown>;
}

/** Valida como "Nueva tarjeta": sellos son 1 por visita y de 2 a 20. */
export function parseFirstCard(input: FirstCardInput) {
  const cardType = input.design?.cardType;
  if (cardType !== 'stamps' && cardType !== 'points') {
    return { ok: false as const, error: 'Elige si la tarjeta es de sellos o de puntos.' };
  }
  if (cardType === 'stamps' && (input.pointsForReward < 2 || input.pointsForReward > 20)) {
    return { ok: false as const, error: 'La tarjeta puede tener de 2 a 20 sellos.' };
  }
  const parsed = cardInputSchema.safeParse({
    name: input.cardName.trim(),
    description: input.description?.trim() || null,
    pointsPerCheckin: cardType === 'stamps' ? 1 : input.pointsPerCheckin,
    pointsForReward: input.pointsForReward,
    rewardDescription: input.rewardDescription.trim(),
    maxMembers: input.maxMembers ?? null,
    design: input.design,
  });
  if (!parsed.success) {
    return { ok: false as const, error: parsed.error.errors[0]?.message ?? 'Datos inválidos' };
  }
  return { ok: true as const, data: parsed.data };
}
