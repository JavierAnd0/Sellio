import {
  FONTS,
  POINTS_STYLES,
  STAMP_ICON_CATALOG,
  STAMP_SHAPES,
  TEMPLATES,
  canUse,
  type Tier,
} from '@/components/cards/builder-catalog';

interface GatedOption {
  label: string;
  tier: Tier;
}

// Por cada clave del diseño, id -> etiqueta y plan mínimo.
const GATES: Array<{ key: string; options: Map<string, GatedOption> }> = [
  { key: 'template', options: new Map(TEMPLATES.map((o) => [o.id, { label: o.name, tier: o.tier }])) },
  { key: 'font', options: new Map(FONTS.map((o) => [o.id, { label: o.name, tier: o.tier }])) },
  { key: 'pointsStyle', options: new Map(POINTS_STYLES.map((o) => [o.id, { label: o.label, tier: o.tier }])) },
  { key: 'stampShape', options: new Map(STAMP_SHAPES.map((o) => [o.id, { label: o.label, tier: o.tier }])) },
  { key: 'stampIcon', options: new Map(STAMP_ICON_CATALOG.map((o) => [o.id, { label: o.label, tier: o.tier }])) },
];

const PLAN_NAMES: Record<Tier, string> = {
  free: 'Gratuito',
  basic: 'Basic',
  elite: 'Elite',
  enterprise: 'Enterprise',
};

export function planNameForTier(tier: Tier): string {
  return PLAN_NAMES[tier];
}

/**
 * Primera opción del diseño que supera el plan `tier` y que cambió respecto a
 * `previous`. Una tarjeta hecha con un plan más alto se puede seguir editando
 * sin tocar esas opciones.
 */
export function findLockedDesignOption(
  next: Record<string, unknown>,
  previous: Record<string, unknown> | null,
  tier: Tier,
): GatedOption | null {
  for (const { key, options } of GATES) {
    const value = next[key];
    if (typeof value !== 'string' || value === previous?.[key]) continue;
    const option = options.get(value);
    if (option && !canUse(tier, option.tier)) return option;
  }
  return null;
}

/** Etiqueta de la primera opción bloqueada, o null si todo se puede usar. */
export function findLockedDesignChoice(
  next: Record<string, unknown>,
  previous: Record<string, unknown> | null,
  tier: Tier,
): string | null {
  return findLockedDesignOption(next, previous, tier)?.label ?? null;
}
