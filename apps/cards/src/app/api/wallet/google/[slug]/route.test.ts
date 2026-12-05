import crypto from 'node:crypto';

import { beforeEach, describe, expect, it, vi } from 'vitest';

const createAdminClient = vi.fn(() => {
  throw new Error('Database should not be reached when Google Wallet is not configured');
});

vi.mock('@sellio/db/admin', () => ({ createAdminClient }));

function configureGoogle() {
  const { privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  process.env.GOOGLE_WALLET_ISSUER_ID = '3388000000000000000';
  process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL = 'wallet@test.iam.gserviceaccount.com';
  process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY = privateKey.export({ type: 'pkcs1', format: 'pem' }).toString();
}

/** Admin client falso: memberships devuelve una membresía; wallet_registrations según `existing`. */
function fakeDb(existing: boolean, org: { plan: string; trial_ends_at: string | null } = { plan: 'basic', trial_ends_at: null }) {
  const insert = vi.fn(async () => ({ error: null }));
  const membership = {
    id: 'm1',
    slug: 'member-1',
    points: 3,
    cards: { name: 'Café', points_for_reward: 10, reward_description: 'Café gratis', design: null, organizations: { name: 'Café', slug: 'cafe', primary_color: '#E8341A', ...org } },
    customers: { name: 'Ana' },
  };
  const chain = (result: unknown) => {
    const q: Record<string, unknown> = {};
    q.select = () => q;
    q.eq = () => q;
    q.maybeSingle = async () => ({ data: result, error: null });
    return q;
  };
  const from = vi.fn((table: string) =>
    table === 'memberships' ? chain(membership) : { ...chain(existing ? { id: 'r1' } : null), insert },
  );
  return { db: { from }, insert };
}

describe('Google Wallet route', () => {
  beforeEach(() => {
    vi.resetModules();
    createAdminClient.mockReset();
  });

  it('returns a clear 503 when required Google Wallet env vars are missing', async () => {
    delete process.env.GOOGLE_WALLET_ISSUER_ID;
    delete process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL;
    delete process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY;

    const { GET } = await import('./route');
    const response = await GET(new Request('https://cards.sellio.test/api/wallet/google/member-1'), {
      params: Promise.resolve({ slug: 'member-1' }),
    });
    const body = await response.json();

    expect(response.status).toBe(503);
    expect(body.error).toContain('Google Wallet not configured');
  });

  it('records the Google save once and redirects to Google', async () => {
    configureGoogle();
    const { db, insert } = fakeDb(false);
    createAdminClient.mockReturnValue(db as never);

    const { GET } = await import('./route');
    const response = await GET(new Request('https://cards.sellio.test/api/wallet/google/member-1'), {
      params: Promise.resolve({ slug: 'member-1' }),
    });

    expect(response.status).toBe(307);
    expect(response.headers.get('location')).toMatch(/^https:\/\/pay\.google\.com\/gp\/v\/save\//);
    expect(insert).toHaveBeenCalledWith({ membership_slug: 'member-1', platform: 'google' });
  });

  it('does not duplicate the registration when the pass was already saved', async () => {
    configureGoogle();
    const { db, insert } = fakeDb(true);
    createAdminClient.mockReturnValue(db as never);

    const { GET } = await import('./route');
    await GET(new Request('https://cards.sellio.test/api/wallet/google/member-1'), {
      params: Promise.resolve({ slug: 'member-1' }),
    });

    expect(insert).not.toHaveBeenCalled();
  });

  async function savedLinks(org: { plan: string; trial_ends_at: string | null }) {
    configureGoogle();
    const { db } = fakeDb(true, org);
    createAdminClient.mockReturnValue(db as never);
    const { GET } = await import('./route');
    const response = await GET(new Request('https://cards.sellio.test/api/wallet/google/member-1'), {
      params: Promise.resolve({ slug: 'member-1' }),
    });
    const token = response.headers.get('location')!.split('/').pop()!;
    const payload = JSON.parse(Buffer.from(token.split('.')[1]!, 'base64url').toString());
    return payload.payload.genericObjects[0].linksModuleData.uris as Array<{ id: string; uri: string; description: string }>;
  }

  it('adds a "Hecho con Sellio" link on the free plan after the trial', async () => {
    const uris = await savedLinks({ plan: 'free', trial_ends_at: '2020-01-01T00:00:00Z' });
    expect(uris).toContainEqual({ id: 'sellio', uri: 'https://sellio.co', description: 'Hecho con Sellio' });
  });

  it('leaves the Sellio link out on paid plans and during the trial', async () => {
    expect((await savedLinks({ plan: 'basic', trial_ends_at: null })).map((u) => u.id)).toEqual(['card']);
    vi.resetModules();
    const trial = await savedLinks({ plan: 'free', trial_ends_at: new Date(Date.now() + 86_400_000).toISOString() });
    expect(trial.map((u) => u.id)).toEqual(['card']);
  });

  it('saves the same front as the Apple pass: stamp strip, count, what is left, reward and holder', async () => {
    configureGoogle();
    const { db } = fakeDb(true);
    createAdminClient.mockReturnValue(db as never);
    const { GET } = await import('./route');
    const response = await GET(new Request('https://cards.sellio.test/api/wallet/google/member-1'), {
      params: Promise.resolve({ slug: 'member-1' }),
    });
    const token = response.headers.get('location')!.split('/').pop()!;
    const obj = JSON.parse(Buffer.from(token.split('.')[1]!, 'base64url').toString()).payload.genericObjects[0];

    expect(obj.header.defaultValue.value).toBe('3 / 10 sellos');
    expect(obj.subheader.defaultValue.value).toBe('Te faltan 7 sellos para tu premio');
    expect(obj.heroImage.sourceUri.uri).toMatch(/\/api\/wallet\/google\/member-1\/strip\?v=3-10$/);
    expect(obj.textModulesData).toEqual([
      { id: 'reward', header: 'Premio', body: 'Café gratis' },
      { id: 'holder', header: 'Titular', body: 'Ana' },
    ]);
    expect(obj.barcode.alternateText).toBe('Escanea para sumar sellos');
    // Sin logo del comercio no se pone el de Sellio.
    expect(obj.logo).toBeUndefined();
  });
});
