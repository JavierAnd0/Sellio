import {
  type BuilderState, type CardType, type CustomGradient, type FreeLayoutElem, type GradientStyleId,
  type PointsStyleId, type StampIconId, type StampShapeId, type TemplateId,
  DEFAULT_BUILDER,
} from './card-renderer';

/**
 * Estado inicial del builder a partir del diseño guardado. Toda clave que la app
 * o la web puedan guardar se restaura aquí: lo que falte vuelve al valor por
 * defecto y el autosave (que reemplaza el diseño completo) lo borraría.
 */
export function builderStateFromSaved(design: unknown, cardName?: string | null): BuilderState {
  const savedDesign = design as Record<string, unknown> | null | undefined;
  return {
    ...DEFAULT_BUILDER,
    businessName: (savedDesign?.businessName as string) ?? DEFAULT_BUILDER.businessName,
    cardName: (savedDesign?.cardName as string) ?? cardName ?? DEFAULT_BUILDER.cardName,
    template: (savedDesign?.template as TemplateId) ?? DEFAULT_BUILDER.template,
    palette: (savedDesign?.palette as string) ?? DEFAULT_BUILDER.palette,
    customGradient: (savedDesign?.customGradient as CustomGradient | null) ?? null,
    customPrimary: (savedDesign?.customPrimary as string) ?? undefined,
    font: (savedDesign?.font as string) ?? DEFAULT_BUILDER.font,
    customFontUrl: (savedDesign?.customFontUrl as string) ?? undefined,
    customFontFamily: (savedDesign?.customFontFamily as string) ?? undefined,
    pattern: (savedDesign?.pattern as string) ?? DEFAULT_BUILDER.pattern,
    pointsStyle: (savedDesign?.pointsStyle as PointsStyleId) ?? DEFAULT_BUILDER.pointsStyle,
    showBadge: (savedDesign?.showBadge as boolean) ?? false,
    badgeText: (savedDesign?.badgeText as string) ?? DEFAULT_BUILDER.badgeText,
    showMemberNum: (savedDesign?.showMemberNum as boolean) ?? false,
    qrStyle: (savedDesign?.qrStyle as BuilderState['qrStyle']) ?? 'simple',
    stampIcon: (savedDesign?.stampIcon as StampIconId) ?? DEFAULT_BUILDER.stampIcon,
    customStampUrl: (savedDesign?.customStampUrl as string) ?? undefined,
    stampShape: (savedDesign?.stampShape as StampShapeId) ?? 'square',
    gradientStyle: (savedDesign?.gradientStyle as GradientStyleId) ?? 'diagonal',
    customGradDark: (savedDesign?.customGradDark as string) ?? undefined,
    freeLayout: (savedDesign?.freeLayout as boolean) ?? false,
    freeElems: Array.isArray(savedDesign?.freeElems) ? (savedDesign.freeElems as FreeLayoutElem[]) : [],
    freeElemsBack: Array.isArray(savedDesign?.freeElemsBack) ? (savedDesign.freeElemsBack as FreeLayoutElem[]) : [],
    customLayout: (savedDesign?.customLayout as BuilderState['customLayout']) ?? 'stack',
    customElemBiz:      (savedDesign?.customElemBiz      as boolean) ?? true,
    customElemCardName: (savedDesign?.customElemCardName as boolean) ?? true,
    customElemPoints:   (savedDesign?.customElemPoints   as boolean) ?? true,
    customElemMember:   (savedDesign?.customElemMember   as boolean) ?? true,
    customElemQr:       (savedDesign?.customElemQr       as boolean) ?? true,
    customElemLogo:     (savedDesign?.customElemLogo     as boolean) ?? true,
    cardType:           (savedDesign?.cardType as CardType) ?? DEFAULT_BUILDER.cardType,
    specialEffect:      (savedDesign?.specialEffect as BuilderState['specialEffect']) ?? 'none',
  };
}

/**
 * Diseño que guarda el builder web (reemplaza el guardado). Lleva `primaryColor`:
 * sin él, el primer autosave borraba el color del comercio y la app y el pase
 * caían a otro color.
 */
export function designPayloadFrom(s: BuilderState, primaryColor: string) {
  return {
    primaryColor,
    template: s.template, palette: s.palette, customGradient: s.customGradient, customPrimary: s.customPrimary,
    font: s.font, customFontUrl: s.customFontUrl, customFontFamily: s.customFontFamily,
    pattern: s.pattern, pointsStyle: s.pointsStyle,
    showBadge: s.showBadge, badgeText: s.badgeText,
    showMemberNum: s.showMemberNum, qrStyle: s.qrStyle,
    stampIcon: s.stampIcon, customStampUrl: s.customStampUrl,
    stampShape: s.stampShape,
    customGradDark: s.customGradDark,
    cardName: s.cardName, businessName: s.businessName,
    customLayout: s.customLayout,
    customElemBiz: s.customElemBiz, customElemCardName: s.customElemCardName,
    customElemPoints: s.customElemPoints, customElemMember: s.customElemMember,
    customElemQr: s.customElemQr, customElemLogo: s.customElemLogo,
    cardType: s.cardType,
    gradientStyle: s.gradientStyle,
    specialEffect: s.specialEffect,
    freeLayout: s.freeLayout,
    freeElems: s.freeElems,
    freeElemsBack: s.freeElemsBack,
  };
}

/** "Simular tier" (probar los candados de otro plan) solo existe en desarrollo. */
export function canSimulateTier(nodeEnv: string | undefined = process.env.NODE_ENV): boolean {
  return nodeEnv === 'development';
}
