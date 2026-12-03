import { createClient } from '@supabase/supabase-js';

import type { Database } from '@sellio/db/types';

import { registerAccount } from '@/lib/auth/register-account';
import { mobileError, mobileJson } from '@/lib/mobile/http';

const ALREADY_REGISTERED = 'Este email ya está registrado';
const GENERIC_ERROR = 'No pudimos completar el registro. Intenta de nuevo.';

export async function POST(request: Request): Promise<Response> {
  try {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return mobileError('invalid_input', 'Revisa los datos e intenta de nuevo.', 422);
    }
    const raw = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !anonKey) throw new Error('Missing Supabase environment variables');

    const db = createClient<Database>(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    // La app no maneja invitaciones: los invitados se registran por el link web.
    const result = await registerAccount(db, {
      email: raw.email,
      password: raw.password,
      fullName: raw.fullName,
      businessName: raw.businessName,
    });

    if (!result.ok) {
      if (!result.field) return mobileError('server_error', result.error, 500);
      const status = result.field === 'email' && result.error === ALREADY_REGISTERED ? 409 : 422;
      return mobileError('invalid_input', result.error, status, result.field);
    }

    return mobileJson({ needsVerification: true, email: typeof raw.email === 'string' ? raw.email : '' }, 201);
  } catch (error) {
    console.error('[mobile register] unexpected error:', error);
    return mobileError('server_error', GENERIC_ERROR, 500);
  }
}
