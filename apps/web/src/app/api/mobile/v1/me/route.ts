import { getMobileContext } from '@/lib/mobile/context';
import { mobileJson } from '@/lib/mobile/http';
import { buildMeResponse } from '@/lib/mobile/me';

export async function GET(request: Request) {
  const result = await getMobileContext(request);
  if (!result.ok) return result.response;
  return mobileJson(await buildMeResponse(result.ctx));
}
