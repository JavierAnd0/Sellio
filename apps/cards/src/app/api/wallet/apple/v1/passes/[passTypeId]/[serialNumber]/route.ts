import { NextResponse } from 'next/server';

import { generateSignedPass, getAppleWalletEnv, loadPassData } from '@/lib/apple-pass';
import { verifyAppleAuthToken } from '@/lib/wallet-updates';

// sharp (franja y logo) necesita Node; no usar Edge.
export const runtime = 'nodejs';

type Params = Promise<{ passTypeId: string; serialNumber: string }>;

function extractToken(req: Request): string | null {
  const auth = req.headers.get('authorization') ?? '';
  const match = auth.match(/^ApplePass\s+(.+)$/i);
  return match?.[1] ?? null;
}

// Serve updated pass — called by Apple when it needs to refresh
export async function GET(req: Request, { params }: { params: Params }) {
  const { serialNumber } = await params;

  const env = getAppleWalletEnv();
  if (!env) return NextResponse.json({ error: 'Apple Wallet not configured' }, { status: 503 });

  const token = extractToken(req);
  if (!token || !verifyAppleAuthToken(serialNumber, token)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const data = await loadPassData(serialNumber);
  if (!data) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  try {
    // La franja se regenera aquí: refleja los sellos actuales en cada actualización.
    return new Response(new Uint8Array(await generateSignedPass(data, env)), {
      headers: {
        'Content-Type': 'application/vnd.apple.pkpass',
        'Last-Modified': new Date().toUTCString(),
      },
    });
  } catch (err: unknown) {
    console.error('Error generating updated Apple Wallet Pass:', err);
    return NextResponse.json({ error: 'Failed to generate pass' }, { status: 500 });
  }
}
