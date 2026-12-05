/**
 * Datos de la empresa que exigen la Ley 1480 de 2011 (art. 50, literal a) y el
 * Decreto 1377 de 2013 (art. 13). Los que están en null todavía no se conocen:
 * la página los muestra como "Pendiente" hasta que se llenen aquí.
 *
 * Antes de publicar, un abogado en Colombia debe revisar /terms y /privacy.
 */
export const LEGAL = {
  /** Nombre comercial. */
  brand: 'Sellio',
  /** Razón social tal como figura en el RUT o en Cámara de Comercio. */
  legalName: null as string | null,
  /** NIT con dígito de verificación. */
  nit: null as string | null,
  /** Ciudad del domicilio principal. */
  city: null as string | null,
  /** Dirección física para notificaciones judiciales. */
  address: null as string | null,
  /** Teléfono de contacto. */
  phone: null as string | null,
  /** Correo para peticiones, consultas y reclamos (PQR) y para datos personales. */
  email: null as string | null,
  /** Si los precios publicados ya incluyen IVA. */
  pricesIncludeVat: null as boolean | null,
  /** Fecha de entrada en vigencia de estos textos (AAAA-MM-DD). */
  effectiveDate: null as string | null,
} as const;

export const SIC_URL = 'https://www.sic.gov.co';
