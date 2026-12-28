import { DATA_CONSENT_VERSION } from '@sellio/domain';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const createAdminClient = vi.fn();
const headerValues = new Map<string, string>();

vi.mock('@sellio/db/admin', () => ({
  createAdminClient,
}));

vi.mock('@/lib/wallet-updates', () => ({
  updateGoogleWalletPass: vi.fn(() => Promise.resolve()),
}));

vi.mock('@sellio/db/apple-wallet', () => ({
  notifyAppleWalletPassUpdated: vi.fn(),
}));

vi.mock('next/server', () => ({ after: vi.fn() }));
const cookieJar = new Map<string, string>();
vi.mock('next/headers', () => ({
  headers: async () => ({ get: (k: string) => headerValues.get(k) ?? null }),
  cookies: async () => ({
    get: (k: string) => (cookieJar.has(k) ? { value: cookieJar.get(k)! } : undefined),
    set: (k: string, v: string) => cookieJar.set(k, v),
  }),
}));

vi.mock('@sentry/nextjs', () => ({ captureException: vi.fn() }));

type EnrollStatus = 'existing' | 'created' | 'cap' | 'throttled' | 'verify';

interface FakeState {
  plan: 'free' | 'basic' | 'elite';
  enroll: { status: EnrollStatus } | { error: string };
  /** Si la RPC recibe p_allow_create = false y el cliente es nuevo, responde 'verify'. */
  isNew?: boolean;
  /** Saldo que deja el trigger del ledger (otro canje o suma pudo pasar entre medio). */
  balanceAfter?: number;
  /** Hubo un check-in en los últimos 30 minutos. */
  recentCheckIn?: boolean;
}

type Call = { table: string; op: string; args: unknown[] };

function fakeDb(state: FakeState) {
  const calls: Call[] = [];
  const rpc = vi.fn(async (_fn: string, _args: Record<string, unknown>) => {
    if ('error' in state.enroll) return { data: null, error: { message: state.enroll.error } };
    let s = state.enroll.status;
    if (state.isNew && _args.p_allow_create === false) s = 'verify';
    const row = s === 'cap' || s === 'throttled' || s === 'verify'
      ? { customer_id: null, customer_name: null, status: s, membership_id: null, membership_slug: null, membership_points: null }
      : { customer_id: 'cust1', customer_name: 'Ana', status: s, membership_id: 'm1', membership_slug: 'anaslug2', membership_points: 3 };
    return { data: [row], error: null };
  });
  const result = (table: string, _ops: Call[]) => {
    if (table === 'organizations') return { data: { id: 'org1', name: 'Café', plan: state.plan }, error: null };
    if (table === 'cards') {
      return { data: { id: 'card1', points_per_checkin: 1, points_for_reward: 10, reward_description: 'Café' }, error: null };
    }
    if (table === 'memberships') return { data: { points: state.balanceAfter ?? 4 }, error: null };
    if (table === 'point_transactions' && state.recentCheckIn && _ops.some((o) => o.op === 'gte')) {
      return { data: { created_at: new Date(Date.now() - 10 * 60_000).toISOString() }, error: null };
    }
    return { data: null, error: null };
  };

  return {
    calls,
    rpc,
    from(table: string) {
      const ops: Call[] = [];
      const builder: Record<string, unknown> = {};
      for (const op of ['select', 'eq', 'order', 'limit', 'gte', 'upsert', 'insert', 'update', 'maybeSingle', 'single']) {
        builder[op] = (...args: unknown[]) => {
          const call = { table, op, args };
          ops.push(call);
          calls.push(call);
          return builder;
        };
      }
      builder.then = (resolve: (v: unknown) => void) => resolve(result(table, ops));
      return builder;
    },
  };
}

function form(phone = '+57 300 000 0000', token?: string, consent = true) {
  const f = new FormData();
  f.set('name', 'Ana García');
  f.set('phone', phone);
  // Casilla marcada: el navegador manda 'on'.
  if (consent) f.set('consent', 'on');
  if (token) f.set('cf-turnstile-response', token);
  return f;
}

describe('checkInAction', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    headerValues.clear();
    cookieJar.clear();
    vi.unstubAllEnvs();
  });

  it('validates the customer name before using the database', async () => {
    const { checkInAction } = await import('./actions');
    const formData = new FormData();
    formData.set('phone', '+57 300 000 0000');

    const result = await checkInAction('demo', formData);

    expect(result).toEqual({ ok: false, error: 'Ingresa tu nombre completo.' });
    expect(createAdminClient).not.toHaveBeenCalled();
  });

  it('validates the phone number before using the database', async () => {
    const { checkInAction } = await import('./actions');
    const formData = new FormData();
    formData.set('name', 'Ana García');
    formData.set('phone', 'abc');

    const result = await checkInAction('demo', formData);

    expect(result).toEqual({ ok: false, error: 'Ingresa un número de teléfono válido.' });
    expect(createAdminClient).not.toHaveBeenCalled();
  });

  it('rejects the check-in without the data authorization, before using the database', async () => {
    const { checkInAction } = await import('./actions');

    const result = await checkInAction('cafe', form(undefined, undefined, false));

    expect(result).toEqual({ ok: false, error: 'Para inscribirte, autoriza el tratamiento de tus datos personales.' });
    expect(createAdminClient).not.toHaveBeenCalled();
  });

  it('rejects a consent field that is not the checked checkbox', async () => {
    const { checkInAction } = await import('./actions');
    const f = form(undefined, undefined, false);
    f.set('consent', '');

    expect(await checkInAction('cafe', f)).toMatchObject({ ok: false });
    expect(createAdminClient).not.toHaveBeenCalled();
  });

  it('sends the accepted text version to the RPC, which stores the proof of authorization', async () => {
    const db = fakeDb({ plan: 'free', enroll: { status: 'created' } });
    createAdminClient.mockReturnValue(db);
    const { checkInAction } = await import('./actions');

    expect(await checkInAction('cafe', form())).toMatchObject({ ok: true });
    expect(db.rpc.mock.calls[0]![1]).toMatchObject({ p_consent_version: DATA_CONSENT_VERSION });
    expect(DATA_CONSENT_VERSION).toMatch(/\S/);
  });

  it.each([
    {
      browser: 'with the card',
      cookie: 'anaslug2',
      expected: {
        ok: false,
        error: 'Ya registraste tu visita hace poco. Vuelve en 30 minutos.',
        retryAfterMinutes: 30,
      },
    },
    {
      browser: 'without the card (does not reveal when)',
      cookie: undefined,
      expected: { ok: false, error: 'Ya registraste tu visita hace poco. Vuelve más tarde.' },
    },
  ])('losing a race with another submit, browser $browser', async ({ cookie, expected }) => {
    if (cookie) cookieJar.set('sellio_cards', cookie);
    const db = fakeDb({ plan: 'free', enroll: { status: 'existing' } });
    const from = db.from.bind(db);
    db.from = (table) => {
      const builder = from(table);
      if (table === 'point_transactions') builder.insert = async () => ({ error: { code: 'SL002' } });
      return builder;
    };
    createAdminClient.mockReturnValue(db);
    const { checkInAction } = await import('./actions');

    expect(await checkInAction('cafe', form())).toEqual(expected);
  });

  it('an existing customer (e.g. imported) also sends it: the RPC stores it on their first check-in', async () => {
    const db = fakeDb({ plan: 'free', enroll: { status: 'existing' } });
    createAdminClient.mockReturnValue(db);
    const { checkInAction } = await import('./actions');

    expect(await checkInAction('cafe', form())).toMatchObject({ ok: true });
    expect(db.rpc.mock.calls[0]![1]).toMatchObject({ p_consent_version: DATA_CONSENT_VERSION });
    // Nunca escribe la autorización directo en customers: solo por la RPC.
    expect(db.calls.some((c) => c.table === 'customers')).toBe(false);
  });

  it('enrolls through the RPC with the normalized phone, the hard cut and the throttles', async () => {
    headerValues.set('x-forwarded-for', '203.0.113.7, 10.0.0.1');
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'test-service-key');
    const db = fakeDb({ plan: 'free', enroll: { status: 'created' } });
    createAdminClient.mockReturnValue(db);
    const { checkInAction } = await import('./actions');

    const result = await checkInAction('cafe', form('300 123 4567'));

    expect(result).toMatchObject({ ok: true, newPoints: 4, pointsAdded: 1 });
    const [fn, args] = db.rpc.mock.calls[0]!;
    expect(fn).toBe('enroll_customer');
    expect(args).toMatchObject({
      p_org_id: 'org1',
      p_phone: '+573001234567',
      p_name: 'Ana García',
      p_max_customers: 59,
      p_org_throttle_max: 20,
      p_org_throttle_seconds: 600,
      p_ip_throttle_max: 30,
      p_ip_throttle_seconds: 3600,
    });
    // La membresía va en la misma llamada (atómica), sin upsert aparte.
    expect(args).toMatchObject({ p_card_id: 'card1', p_allow_create: true });
    expect(db.calls.some((c) => c.table === 'memberships' && c.op === 'upsert')).toBe(false);
    expect(args.p_ip_key).toMatch(/^[0-9a-f]{32}$/);
    expect(args.p_ip_key).not.toContain('203.0.113.7');
    // Nunca inserta clientes directo: solo por la RPC.
    expect(db.calls.some((c) => c.table === 'customers')).toBe(false);
  });

  it('skips the IP throttle when the IP is unknown', async () => {
    const db = fakeDb({ plan: 'free', enroll: { status: 'created' } });
    createAdminClient.mockReturnValue(db);
    const { checkInAction } = await import('./actions');

    await checkInAction('cafe', form());

    expect(db.rpc.mock.calls[0]![1]).toMatchObject({ p_ip_key: null, p_ip_throttle_max: null });
  });

  it('shows the full-cap message to a new customer and creates no membership', async () => {
    const db = fakeDb({ plan: 'free', enroll: { status: 'cap' } });
    createAdminClient.mockReturnValue(db);
    const { checkInAction } = await import('./actions');

    const result = await checkInAction('cafe', form());

    expect(result).toEqual({ ok: false, error: 'Este negocio llenó su cupo de clientes en Sellio. Avísale al personal.' });
    expect(db.calls.some((c) => c.table === 'memberships')).toBe(false);
  });

  it('shows a friendly message when new sign-ups are throttled', async () => {
    createAdminClient.mockReturnValue(fakeDb({ plan: 'free', enroll: { status: 'throttled' } }));
    const { checkInAction } = await import('./actions');

    expect(await checkInAction('cafe', form())).toEqual({
      ok: false,
      error: 'Hay muchas inscripciones nuevas en este momento. Intenta de nuevo en unos minutos.',
    });
  });

  it('an existing customer keeps adding points (the RPC never caps them)', async () => {
    cookieJar.set('sellio_cards', 'anaslug2');
    createAdminClient.mockReturnValue(fakeDb({ plan: 'free', enroll: { status: 'existing' } }));
    const { checkInAction } = await import('./actions');

    expect(await checkInAction('cafe', form('3001234567'))).toMatchObject({ ok: true, newPoints: 4 });
  });

  it('a failed enrollment is a generic error, never "cupo lleno"', async () => {
    createAdminClient.mockReturnValue(fakeDb({ plan: 'free', enroll: { error: 'db down' } }));
    const { checkInAction } = await import('./actions');

    expect(await checkInAction('cafe', form())).toEqual({ ok: false, error: 'Error al registrar tu información.' });
  });

  it('passes no cap and no per-org throttle for elite, but keeps the per-IP throttle', async () => {
    headerValues.set('x-forwarded-for', '203.0.113.7');
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'test-service-key');
    const db = fakeDb({ plan: 'elite', enroll: { status: 'created' } });
    createAdminClient.mockReturnValue(db);
    const { checkInAction } = await import('./actions');

    await checkInAction('cafe', form());

    expect(db.rpc.mock.calls[0]![1]).toMatchObject({
      p_max_customers: null,
      p_org_throttle_max: null,
      p_org_throttle_seconds: null,
      p_ip_throttle_max: 30,
      p_ip_throttle_seconds: 3600,
    });
  });

  it('the IP key is an HMAC keyed by a server secret, so it changes with the secret', async () => {
    headerValues.set('x-forwarded-for', '203.0.113.7');
    const { checkInAction } = await import('./actions');
    const keys: string[] = [];
    for (const secret of ['secret-a', 'secret-b']) {
      vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', secret);
      const db = fakeDb({ plan: 'free', enroll: { status: 'created' } });
      createAdminClient.mockReturnValue(db);
      await checkInAction('cafe', form());
      keys.push(db.rpc.mock.calls[0]![1].p_ip_key as string);
    }
    expect(keys[0]).toMatch(/^[0-9a-f]{32}$/);
    expect(keys[0]).not.toBe(keys[1]);
  });

  describe('Turnstile (only for new customers)', () => {
    const fetchMock = vi.fn();
    const siteverify = (body: unknown, ok = true) =>
      fetchMock.mockResolvedValue({ ok, json: async () => body } as Response);

    beforeEach(() => {
      fetchMock.mockReset();
      vi.stubGlobal('fetch', fetchMock);
      vi.stubEnv('TURNSTILE_SITE_KEY', 'site-key');
      vi.stubEnv('TURNSTILE_SECRET_KEY', 'secret-key');
    });

    afterEach(() => {
      vi.unstubAllGlobals();
    });

    it('an existing customer checks in with no token and never sees the challenge', async () => {
      cookieJar.set('sellio_cards', 'anaslug2');
      const db = fakeDb({ plan: 'free', enroll: { status: 'existing' }, isNew: false });
      createAdminClient.mockReturnValue(db);
      const { checkInAction } = await import('./actions');

      const result = await checkInAction('cafe', form());

      expect(result).toMatchObject({ ok: true, newPoints: 4 });
      expect(db.rpc.mock.calls[0]![1]).toMatchObject({ p_allow_create: false });
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('a new customer without a token is asked for the challenge and is not created', async () => {
      const db = fakeDb({ plan: 'free', enroll: { status: 'created' }, isNew: true });
      createAdminClient.mockReturnValue(db);
      const { checkInAction } = await import('./actions');

      const result = await checkInAction('cafe', form());

      expect(result).toEqual({
        ok: false,
        error: 'Un paso más para inscribirte: confirma que eres una persona.',
        challenge: true,
      });
      expect(db.calls.some((c) => c.table === 'point_transactions' && c.op === 'insert')).toBe(false);
    });

    it('a new customer with a valid token is verified server-side and enrolled', async () => {
      headerValues.set('x-forwarded-for', '203.0.113.7');
      siteverify({ success: true, action: 'check-in' });
      const db = fakeDb({ plan: 'free', enroll: { status: 'created' }, isNew: true });
      createAdminClient.mockReturnValue(db);
      const { checkInAction } = await import('./actions');

      const result = await checkInAction('cafe', form(undefined, 'tok-ok'));

      expect(result).toMatchObject({ ok: true });
      expect(db.rpc.mock.calls[0]![1]).toMatchObject({ p_allow_create: true });
      const [url, init] = fetchMock.mock.calls[0]!;
      expect(url).toBe('https://challenges.cloudflare.com/turnstile/v0/siteverify');
      const body = init.body as URLSearchParams;
      expect(body.get('secret')).toBe('secret-key');
      expect(body.get('response')).toBe('tok-ok');
      expect(body.get('remoteip')).toBe('203.0.113.7');
    });

    it('a rejected token never reaches the RPC', async () => {
      siteverify({ success: false, 'error-codes': ['invalid-input-response'] });
      const db = fakeDb({ plan: 'free', enroll: { status: 'created' }, isNew: true });
      createAdminClient.mockReturnValue(db);
      const { checkInAction } = await import('./actions');

      const result = await checkInAction('cafe', form(undefined, 'tok-bad'));

      expect(result).toEqual({
        ok: false,
        error: 'No pudimos confirmar que eres una persona. Intenta de nuevo.',
        challenge: true,
      });
      expect(db.rpc).not.toHaveBeenCalled();
    });

    it('fails closed when Cloudflare is unreachable', async () => {
      fetchMock.mockRejectedValue(new Error('network'));
      const db = fakeDb({ plan: 'free', enroll: { status: 'created' }, isNew: true });
      createAdminClient.mockReturnValue(db);
      const { checkInAction } = await import('./actions');

      expect(await checkInAction('cafe', form(undefined, 'tok'))).toMatchObject({ ok: false, challenge: true });
      expect(db.rpc).not.toHaveBeenCalled();
    });

    it('is skipped without keys (development): new customers enroll with no challenge', async () => {
      vi.stubEnv('TURNSTILE_SITE_KEY', '');
      vi.stubEnv('TURNSTILE_SECRET_KEY', '');
      const db = fakeDb({ plan: 'free', enroll: { status: 'created' }, isNew: true });
      createAdminClient.mockReturnValue(db);
      const { checkInAction } = await import('./actions');

      expect(await checkInAction('cafe', form())).toMatchObject({ ok: true });
      expect(db.rpc.mock.calls[0]![1]).toMatchObject({ p_allow_create: true });
      expect(fetchMock).not.toHaveBeenCalled();
    });
  });
});

describe('checkInAction con un teléfono ya registrado', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    headerValues.clear();
    cookieJar.clear();
  });

  it('a browser without the card gets no link, name or balance', async () => {
    createAdminClient.mockReturnValue(fakeDb({ plan: 'free', enroll: { status: 'existing' } }));
    const { checkInAction } = await import('./actions');

    expect(await checkInAction('cafe', form())).toEqual({ ok: true, verified: false, pointsAdded: 1 });
    expect(cookieJar.size).toBe(0);
  });

  it('a browser that already has the card gets the balance and the link', async () => {
    cookieJar.set('sellio_cards', 'otraslg2,anaslug2');
    createAdminClient.mockReturnValue(fakeDb({ plan: 'free', enroll: { status: 'existing' } }));
    const { checkInAction } = await import('./actions');

    expect(await checkInAction('cafe', form())).toMatchObject({ ok: true, verified: true, membershipSlug: 'anaslug2' });
  });

  it('does not reveal when that phone checked in last', async () => {
    createAdminClient.mockReturnValue(fakeDb({ plan: 'free', enroll: { status: 'existing' }, recentCheckIn: true }));
    const { checkInAction } = await import('./actions');

    const result = await checkInAction('cafe', form());
    expect(result).toEqual({ ok: false, error: 'Ya registraste tu visita hace poco. Vuelve más tarde.' });
  });

  it('a new customer gets the card and this browser remembers it', async () => {
    createAdminClient.mockReturnValue(fakeDb({ plan: 'free', enroll: { status: 'created' } }));
    const { checkInAction } = await import('./actions');

    expect(await checkInAction('cafe', form())).toMatchObject({ ok: true, verified: true, membershipSlug: 'anaslug2' });
    expect(cookieJar.get('sellio_cards')).toBe('anaslug2');
  });
});

describe('checkInAction y el saldo', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    cookieJar.clear();
  });

  it('never writes an absolute balance: it rereads what the ledger trigger left', async () => {
    // Entre leer (3) y sumar (+1) hubo un canje: el trigger deja 0, no 4.
    const db = fakeDb({ plan: 'free', enroll: { status: 'created' }, balanceAfter: 0 });
    createAdminClient.mockReturnValue(db);
    const { checkInAction } = await import('./actions');

    expect(await checkInAction('cafe', form())).toMatchObject({ ok: true, newPoints: 0 });
    expect(db.calls.some((c) => c.table === 'memberships' && c.op === 'update')).toBe(false);
  });
});
