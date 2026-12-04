import { beforeEach, describe, expect, it, vi } from 'vitest';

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
vi.mock('next/headers', () => ({ headers: async () => ({ get: (k: string) => headerValues.get(k) ?? null }) }));

vi.mock('@sentry/nextjs', () => ({ captureException: vi.fn() }));

type EnrollStatus = 'existing' | 'created' | 'cap' | 'throttled';

interface FakeState {
  plan: 'free' | 'basic' | 'elite';
  enroll: { status: EnrollStatus } | { error: string };
}

type Call = { table: string; op: string; args: unknown[] };

function fakeDb(state: FakeState) {
  const calls: Call[] = [];
  const rpc = vi.fn(async (_fn: string, _args: Record<string, unknown>) => {
    if ('error' in state.enroll) return { data: null, error: { message: state.enroll.error } };
    const s = state.enroll.status;
    const row = s === 'cap' || s === 'throttled'
      ? { customer_id: null, customer_name: null, status: s }
      : { customer_id: 'cust1', customer_name: 'Ana', status: s };
    return { data: [row], error: null };
  });
  const result = (table: string, ops: Call[]) => {
    const has = (op: string) => ops.some((c) => c.op === op);
    if (table === 'organizations') return { data: { id: 'org1', name: 'Café', plan: state.plan }, error: null };
    if (table === 'cards') {
      return { data: { id: 'card1', points_per_checkin: 1, points_for_reward: 10, reward_description: 'Café' }, error: null };
    }
    if (table === 'memberships' && has('upsert')) return { data: { id: 'm1', points: 3, slug: 'ana-1' }, error: null };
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

function form(phone = '+57 300 000 0000') {
  const f = new FormData();
  f.set('name', 'Ana García');
  f.set('phone', phone);
  return f;
}

describe('checkInAction', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    headerValues.clear();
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
});
