import { getMobileContext } from '@/lib/mobile/context';
import { mobileError, mobileJson } from '@/lib/mobile/http';
import { buildMeResponse } from '@/lib/mobile/me';

export async function GET(request: Request) {
  try {
    const result = await getMobileContext(request);
    if (!result.ok) return result.response;
    return mobileJson(await buildMeResponse(result.ctx));
  } catch (err) {
    console.error('[mobile /me]', err);
    return mobileError('server_error', 'No pudimos cargar tu información. Intenta de nuevo.', 500);
  }
}
