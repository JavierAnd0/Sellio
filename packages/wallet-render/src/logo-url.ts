/** Caja del logo en puntos (Apple: ~160×50 máx.). La usan el pase y la vista previa. */
export const LOGO_BOX_PT = { width: 160, height: 50 } as const;

const STORAGE_PATHS = ['/storage/v1/object/public/', '/storage/v1/render/image/public/'];

/**
 * La URL del logo es descargable solo si apunta al Storage público del
 * proyecto Supabase (defensa SSRF del servidor). La vista previa la usa igual
 * para no mostrar un logo que el pase no llevaría.
 */
export function isAllowedLogoUrl(raw: string | null | undefined, supabaseUrl: string | undefined): boolean {
  if (!raw || !supabaseUrl) return false;
  let url: URL;
  let base: URL;
  try {
    url = new URL(raw);
    base = new URL(supabaseUrl);
  } catch {
    return false;
  }
  if (url.username || url.password) return false;
  if (url.protocol !== base.protocol || url.host !== base.host) return false;
  // Supabase local corre en http; en producción exigimos https.
  if (url.protocol !== 'https:' && !['127.0.0.1', 'localhost'].includes(url.hostname)) return false;
  return STORAGE_PATHS.some((p) => url.pathname.startsWith(p)) && !url.pathname.includes('..');
}
