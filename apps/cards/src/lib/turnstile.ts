/**
 * Cloudflare Turnstile: reto anti-bots del check-in público. Solo se pide a
 * clientes nuevos (quien ya está inscrito nunca lo ve). Está activo cuando hay
 * las dos llaves; sin ellas (desarrollo) no se pide.
 */

const SITEVERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

/** Acción con la que el widget firma el token: un token de otro formulario no sirve. */
export const TURNSTILE_ACTION = 'check-in';

export interface TurnstileConfig {
  siteKey: string;
  secretKey: string;
}

export function turnstileConfig(env: Record<string, string | undefined> = process.env): TurnstileConfig | null {
  const siteKey = env.TURNSTILE_SITE_KEY?.trim();
  const secretKey = env.TURNSTILE_SECRET_KEY?.trim();
  if (!siteKey || !secretKey) return null;
  return { siteKey, secretKey };
}

/** Llave pública para el widget del navegador, o null si Turnstile está apagado. */
export function turnstileSiteKey(): string | null {
  return turnstileConfig()?.siteKey ?? null;
}

interface SiteverifyResponse {
  success?: boolean;
  action?: string;
  'error-codes'?: string[];
}

/**
 * Comprueba el token con Cloudflare (siteverify). Falla cerrado: cualquier
 * error de red, timeout o respuesta rara cuenta como no verificado.
 */
export async function verifyTurnstileToken(
  token: string,
  secretKey: string,
  remoteIp: string | null,
  fetchImpl: typeof fetch = fetch,
): Promise<boolean> {
  if (!token || token.length > 2048) return false;
  const body = new URLSearchParams({ secret: secretKey, response: token });
  if (remoteIp) body.set('remoteip', remoteIp);
  try {
    const res = await fetchImpl(SITEVERIFY_URL, {
      method: 'POST',
      body,
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return false;
    const data = (await res.json()) as SiteverifyResponse;
    if (data.success !== true) return false;
    // Si Cloudflare informa la acción, tiene que ser la del check-in.
    return data.action === undefined || data.action === TURNSTILE_ACTION;
  } catch {
    return false;
  }
}
