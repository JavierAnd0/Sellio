import { NextResponse, type NextRequest } from 'next/server';

import { CARD_COOKIE, CARD_COOKIE_OPTIONS, addCardSlug, isCardSlug } from '@/lib/card-device';

/**
 * Al abrir /{slug} el navegador demuestra que tiene esa tarjeta: se recuerda
 * en la cookie para que el check-in pueda devolverle su saldo y su enlace.
 */
export function proxy(request: NextRequest) {
  const slug = request.nextUrl.pathname.slice(1);
  const response = NextResponse.next();
  if (!isCardSlug(slug)) return response;

  const current = request.cookies.get(CARD_COOKIE)?.value;
  const next = addCardSlug(current, slug);
  if (next !== current) response.cookies.set(CARD_COOKIE, next, CARD_COOKIE_OPTIONS);
  return response;
}

export const config = {
  matcher: ['/:slug([a-z2-9]{8})'],
};
