import { normalizePhone } from '@sellio/domain';
import { PHONE_CASES } from '@sellio/domain/src/phone/normalize.cases';
import { createClient } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';


/**
 * public.normalize_phone (SQL) y normalizePhone (TS) deben dar lo mismo.
 * Corre contra un Supabase local cuando hay credenciales en el entorno
 * (SELLIO_LOCAL_SUPABASE_URL / SELLIO_LOCAL_SERVICE_KEY); si no, se omite.
 */
const url = process.env.SELLIO_LOCAL_SUPABASE_URL;
const key = process.env.SELLIO_LOCAL_SERVICE_KEY;

describe.skipIf(!url || !key)('normalize_phone parity (SQL vs TS)', () => {
  it.each(PHONE_CASES)('%s', async (raw, expected) => {
    const db = createClient(url!, key!, { auth: { persistSession: false } });
    const { data, error } = await db.rpc('normalize_phone', { p: raw });
    expect(error).toBeNull();
    expect(data).toBe(expected);
    expect(normalizePhone(raw)).toBe(expected);
  });
});
