import { beforeEach, describe, expect, it, vi } from 'vitest';

const createAdminClient = vi.fn();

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

vi.mock('@sentry/nextjs', () => ({ captureException: vi.fn() }));

/** Estado del negocio falso que responde a las consultas del check-in. */
interface FakeState {
  plan: 'free' | 'basic' | 'elite';
  trialEndsAt: string | null;
  customerCount: number;
  existingCustomer: boolean;
}

type Call = { table: string; op: string; args: unknown[] };

function fakeDb(state: FakeState) {
  const calls: Call[] = [];
  const result = (table: string, ops: Call[]) => {
    const has = (op: string) => ops.some((c) => c.op === op);
    if (table === 'organizations') {
      return { data: { id: 'org1', name: 'Café', plan: state.plan, trial_ends_at: state.trialEndsAt }, error: null };
    }
    if (table === 'cards') {
      return { data: { id: 'card1', points_per_checkin: 1, points_for_reward: 10, reward_description: 'Café' }, error: null };
    }
    if (table === 'customers') {
      const select = ops.find((c) => c.op === 'select');
      const opts = select?.args[1] as { count?: string; head?: boolean } | undefined;
      if (opts?.head) return { data: null, count: state.customerCount, error: null };
      if (has('upsert')) return { data: { id: 'cust1', name: 'Ana' }, error: null };
      return { data: state.existingCustomer ? { id: 'cust1' } : null, error: null };
    }
    if (table === 'memberships') {
      if (has('upsert')) return { data: { id: 'm1', points: 3, slug: 'ana-1' }, error: null };
      return { data: null, error: null };
    }
    if (table === 'point_transactions') {
      if (has('insert')) return { data: null, error: null };
      return { data: null, error: null };
    }
    return { data: null, error: null };
  };

  return {
    calls,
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

function form() {
  const f = new FormData();
  f.set('name', 'Ana García');
  f.set('phone', '+57 300 000 0000');
  return f;
}

const expired = '2020-01-01T00:00:00Z';

describe('checkInAction', () => {
  beforeEach(() => {
    vi.clearAllMocks();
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

  it('blocks a new customer when the free business hit the hard cut (59 -> the 60th)', async () => {
    const db = fakeDb({ plan: 'free', trialEndsAt: expired, customerCount: 59, existingCustomer: false });
    createAdminClient.mockReturnValue(db);
    const { checkInAction } = await import('./actions');

    const result = await checkInAction('cafe', form());

    expect(result).toEqual({
      ok: false,
      error: 'Este negocio llenó su cupo de clientes en Sellio. Avísale al personal.',
    });
    expect(db.calls.some((c) => c.table === 'customers' && c.op === 'upsert')).toBe(false);
    expect(db.calls.some((c) => c.table === 'memberships')).toBe(false);
  });

  it('counts customers with an exact head-only query (never fetching rows)', async () => {
    const db = fakeDb({ plan: 'free', trialEndsAt: expired, customerCount: 10, existingCustomer: false });
    createAdminClient.mockReturnValue(db);
    const { checkInAction } = await import('./actions');

    await checkInAction('cafe', form());

    const countSelect = db.calls.find((c) => c.table === 'customers' && c.op === 'select' && (c.args[1] as { head?: boolean } | undefined)?.head);
    expect(countSelect?.args[1]).toEqual({ count: 'exact', head: true });
  });

  it('lets a new customer in within the grace margin (over the limit)', async () => {
    createAdminClient.mockReturnValue(fakeDb({ plan: 'free', trialEndsAt: expired, customerCount: 55, existingCustomer: false }));
    const { checkInAction } = await import('./actions');

    const result = await checkInAction('cafe', form());

    expect(result).toMatchObject({ ok: true, newPoints: 4, pointsAdded: 1 });
  });

  it('lets a new customer in when the plan is ok', async () => {
    createAdminClient.mockReturnValue(fakeDb({ plan: 'free', trialEndsAt: expired, customerCount: 3, existingCustomer: false }));
    const { checkInAction } = await import('./actions');

    expect(await checkInAction('cafe', form())).toMatchObject({ ok: true });
  });

  it('keeps adding points to an already registered customer even past the hard cut', async () => {
    const db = fakeDb({ plan: 'free', trialEndsAt: expired, customerCount: 75, existingCustomer: true });
    createAdminClient.mockReturnValue(db);
    const { checkInAction } = await import('./actions');

    const result = await checkInAction('cafe', form());

    expect(result).toMatchObject({ ok: true, newPoints: 4 });
    expect(db.calls.some((c) => c.table === 'customers' && (c.args[1] as { head?: boolean } | undefined)?.head)).toBe(false);
  });

  it('never caps elite', async () => {
    createAdminClient.mockReturnValue(fakeDb({ plan: 'elite', trialEndsAt: null, customerCount: 100_000, existingCustomer: false }));
    const { checkInAction } = await import('./actions');

    expect(await checkInAction('cafe', form())).toMatchObject({ ok: true });
  });
});
