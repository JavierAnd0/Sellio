/**
 * Link público de la tarjeta (el que ve el cliente al escanear el QR del
 * negocio). Lo comparten el detalle de tarjeta, el póster QR y la API móvil.
 */
export function buildCheckInUrl(orgSlug: string): string {
  const cardsBaseUrl = process.env.NEXT_PUBLIC_CARDS_URL || 'http://localhost:3001';
  return `${cardsBaseUrl}/check-in/${orgSlug}`;
}
