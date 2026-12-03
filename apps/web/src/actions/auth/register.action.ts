'use server';

import { redirect } from 'next/navigation';

import { createClient } from '@sellio/db/server';

import { registerAccount, type RegisterResult } from '@/lib/auth/register-account';

export type { RegisterResult };

export async function registerAction(formData: FormData): Promise<RegisterResult> {
  const db = await createClient();
  const result = await registerAccount(db, {
    email: formData.get('email'),
    password: formData.get('password'),
    fullName: formData.get('fullName'),
    businessName: formData.get('businessName') || undefined,
    inviteToken: formData.get('inviteToken') || undefined,
  });

  if (!result.ok) return result;

  redirect('/verify-email');
}

export async function resendVerificationAction(email: string): Promise<{ ok: boolean }> {
  const db = await createClient();
  const { error } = await db.auth.resend({ type: 'signup', email });
  return { ok: !error };
}
