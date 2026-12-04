import {
  BASE_PALETTES,
  FONTS,
  GRADIENT_STYLES,
  POINTS_STYLES,
  SPECIAL_EFFECTS,
  STAMP_ICON_CATALOG,
  STAMP_SHAPES,
  TEMPLATES,
} from '@/components/cards/builder-catalog';
import { getMobileContext } from '@/lib/mobile/context';
import { mobileError, mobileJson } from '@/lib/mobile/http';

export async function GET(request: Request) {
  try {
    const result = await getMobileContext(request);
    if (!result.ok) return result.response;
    return mobileJson({
      templates: TEMPLATES,
      fonts: FONTS,
      palettes: BASE_PALETTES,
      gradientStyles: GRADIENT_STYLES,
      pointsStyles: POINTS_STYLES,
      stampShapes: STAMP_SHAPES,
      specialEffects: SPECIAL_EFFECTS,
      stampIcons: STAMP_ICON_CATALOG,
    });
  } catch (err) {
    console.error('[mobile /catalog]', err);
    return mobileError('server_error', 'No pudimos cargar las opciones de diseño. Intenta de nuevo.', 500);
  }
}
