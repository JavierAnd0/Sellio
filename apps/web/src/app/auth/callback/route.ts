import { NextResponse } from 'next/server';

import { createClient } from '@sellio/db/server';

import { safeNextPath } from '@/lib/safe-next';

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get('code');
  // Solo rutas internas: un "next" como "@otro-sitio.com" no puede sacar al usuario de Sellio.
  const next = safeNextPath(searchParams.get('next')) ?? '/app';

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      const forwardedHost = request.headers.get('x-forwarded-host'); // Original origin before load balancer
      const isLocalEnv = process.env.NODE_ENV === 'development';
      
      if (isLocalEnv) {
        return NextResponse.redirect(`${origin}${next}`);
      } else if (forwardedHost) {
        return NextResponse.redirect(`https://${forwardedHost}${next}`);
      } else {
        return NextResponse.redirect(`${origin}${next}`);
      }
    }
  }

  // Return the user to the login page with an error parameter if authentication failed
  return NextResponse.redirect(`${origin}/login?error=oauth_failed`);
}
