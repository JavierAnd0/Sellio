/**
 * Forma única de guardar y buscar teléfonos de clientes: conserva el `+`
 * inicial, quita todo lo que no sea dígito y lleva los celulares colombianos
 * (10 dígitos que empiezan por 3, o 57 + esos 10) a +57XXXXXXXXXX.
 *
 * La misma regla vive en SQL (`public.normalize_phone`, migración
 * 20261204000010_customer_enrollment.sql) para la búsqueda y el backfill;
 * si cambias una, cambia la otra (hay un test de paridad en packages/db).
 */
export function normalizePhone(raw: string): string {
  const trimmed = raw.trim();
  const digits = trimmed.replace(/\D/g, '');
  if (trimmed.startsWith('+')) return `+${digits}`;
  if (digits.length === 10 && digits.startsWith('3')) return `+57${digits}`;
  if (digits.length === 12 && digits.startsWith('573')) return `+${digits}`;
  return digits;
}
