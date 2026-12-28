import { redirect } from 'next/navigation';
import { createClient } from '@sellio/db/server';

/** true solo si el email es exactamente FOUNDER_EMAIL (cerrado si no está definido). */
export function isFounderEmail(email: string | null | undefined): boolean {
  const founderEmail = process.env.FOUNDER_EMAIL;
  return Boolean(founderEmail && email && email === founderEmail);
}

/**
 * Exige que la sesión verificada (getUser) sea la del fundador.
 * Debe llamarse en cada página o acción que lea datos de toda la plataforma:
 * el layout no basta, porque Next.js puede renderizar un segmento de página
 * sin volver a ejecutar el layout que lo envuelve.
 */
export async function requireFounder(): Promise<void> {
  const db = await createClient();
  const {
    data: { user },
  } = await db.auth.getUser();

  if (!user || !isFounderEmail(user.email)) {
    redirect('/app/dashboard');
  }
}
