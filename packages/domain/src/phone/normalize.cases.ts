/**
 * Casos compartidos: mismos resultados esperados de `public.normalize_phone` en la migración
 * 20261204000010_customer_enrollment.sql y 20261204000011_enrollment_throttle_fixes.sql (ver el test de paridad en packages/db).
 */
export const PHONE_CASES: Array<[string, string]> = [
  ['3001234567', '+573001234567'],
  ['300 123 4567', '+573001234567'],
  ['300-123-4567', '+573001234567'],
  ['(300) 123 4567', '+573001234567'],
  ['+57 300 123 4567', '+573001234567'],
  ['+573001234567', '+573001234567'],
  ['573001234567', '+573001234567'],
  ['  +57 (300) 123-45.67  ', '+573001234567'],
  ['6012345678', '6012345678'],
  ['601 234 5678', '6012345678'],
  ['+1 (415) 555-0100', '+14155550100'],
  ['1234567', '1234567'],
  // Espacios Unicode antes del +: trim() de JS los quita; SQL debe hacer lo mismo.
  ['\u00a0+1 415 555 0100', '+14155550100'],
  ['\t+57 300 123 4567\n', '+573001234567'],
  ['\u3000+573001234567', '+573001234567'],
];

