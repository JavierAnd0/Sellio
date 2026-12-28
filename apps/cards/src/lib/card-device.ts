/**
 * Cookie httpOnly con los slugs de tarjeta que este navegador ya tiene.
 *
 * El check-in identifica al cliente solo por teléfono, así que conocer un
 * número no debe bastar para recibir el enlace (slug) de su tarjeta ni su
 * saldo. Se devuelven solo si el teléfono es nuevo o si este navegador ya
 * tenía esa tarjeta (la creó aquí o abrió su enlace /{slug}).
 *
 * Poner un slug en la cookie no da acceso a nada que no se tenga: para
 * escribirlo hay que conocerlo.
 */
export const CARD_COOKIE = 'sellio_cards';

const MAX_SLUGS = 20;
const SLUG = /^[a-z2-9]{8}$/;

export const CARD_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
  path: '/',
  maxAge: 60 * 60 * 24 * 365,
};

export function isCardSlug(value: string): boolean {
  return SLUG.test(value);
}

export function parseCardCookie(value: string | undefined): string[] {
  if (!value) return [];
  return value.split(',').filter(isCardSlug).slice(-MAX_SLUGS);
}

/** Devuelve el nuevo valor de la cookie con `slug` al final (sin duplicados). */
export function addCardSlug(value: string | undefined, slug: string): string {
  const slugs = parseCardCookie(value).filter((s) => s !== slug);
  if (isCardSlug(slug)) slugs.push(slug);
  return slugs.slice(-MAX_SLUGS).join(',');
}
