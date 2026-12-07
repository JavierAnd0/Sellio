import { STAMP_ICON_NODES } from '@sellio/wallet-render';

import {
  BADGE_MAX_LENGTH,
  BADGE_OPTIONS,
  BASE_PALETTES,
  BUSINESS_PRESETS,
  CUSTOM_ELEMENTS,
  CUSTOM_LAYOUTS,
  DEFAULT_DESIGN,
  FONTS,
  FREE_ELEMENTS,
  GRADIENT_COMBOS,
  GRADIENT_STYLES,
  PATTERN_OPTIONS,
  POINTS_STYLES,
  QR_STYLES,
  SPECIAL_EFFECTS,
  STAMP_ICON_CATALOG,
  STAMP_SHAPES,
  TEMPLATES,
} from '@/components/cards/builder-catalog';

/**
 * Catálogo del builder: la única fuente de opciones para la app (las mismas que
 * usa la web). Cada ícono de sello trae sus trazos de lucide (`nodes`, lienzo
 * 24×24, trazo 2) para que la app los dibuje nativos; "custom" no trae trazos.
 * `fonts` ya no se usa (todo va con la letra del sistema): se deja para apps viejas.
 */
export function buildCatalog() {
  return {
    templates: TEMPLATES,
    fonts: FONTS,
    palettes: BASE_PALETTES,
    gradientStyles: GRADIENT_STYLES,
    pointsStyles: POINTS_STYLES,
    stampShapes: STAMP_SHAPES,
    specialEffects: SPECIAL_EFFECTS,
    stampIcons: STAMP_ICON_CATALOG.map((icon) => ({ ...icon, nodes: STAMP_ICON_NODES[icon.id] ?? [] })),
    patterns: PATTERN_OPTIONS,
    gradientCombos: GRADIENT_COMBOS,
    badgeOptions: BADGE_OPTIONS,
    badgeMaxLength: BADGE_MAX_LENGTH,
    qrStyles: QR_STYLES,
    customLayouts: CUSTOM_LAYOUTS,
    customElements: CUSTOM_ELEMENTS,
    freeElements: FREE_ELEMENTS,
    businessPresets: BUSINESS_PRESETS,
    defaults: DEFAULT_DESIGN,
  };
}

export type CatalogResponse = ReturnType<typeof buildCatalog>;
