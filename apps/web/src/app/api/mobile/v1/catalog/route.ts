import { buildCatalog } from '@/lib/cards/catalog';
import { getMobileContext } from '@/lib/mobile/context';
import { mobileError, mobileJson } from '@/lib/mobile/http';

export async function GET(request: Request) {
  try {
    const result = await getMobileContext(request);
    if (!result.ok) return result.response;
    return mobileJson(buildCatalog());
  } catch (err) {
    console.error('[mobile /catalog]', err);
    return mobileError('server_error', 'No pudimos cargar las opciones de diseño. Intenta de nuevo.', 500);
  }
}
