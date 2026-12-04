import { beforeEach, describe, expect, it, vi } from 'vitest';

const findByOwner = vi.fn();
const orgCreate = vi.fn();
const cardCreate = vi.fn();
const update = vi.fn();
const eq = vi.fn();

vi.mock('next/navigation', () => ({ redirect: vi.fn() }));
vi.mock('@sellio/db/repositories', () => ({
  SupabaseOrganizationRepository: class {
    findByOwner = findByOwner;
    create = orgCreate;
  },
  SupabaseCardRepository: class {
    create = cardCreate;
  },
}));
vi.mock('@sellio/db/server', () => ({
  createClient: vi.fn(async () => ({
    auth: { getUser: async () => ({ data: { user: { id: 'u1', user_metadata: {} } } }) },
    from: vi.fn(() => ({ update })),
  })),
}));

import { TRIAL_DAYS } from '@/lib/trial';

import { createFirstCardAction } from './onboarding.actions';

const input = { cardName: 'Café', primaryColor: '#000', gradientBg: 'x', businessName: 'Café Aurora' };
const org = (trialEndsAt: Date | null) => ({ id: 'org-1', plan: 'free', trialEndsAt });

describe('createFirstCardAction trial', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    update.mockReturnValue({ eq });
    eq.mockResolvedValue({ error: null });
    cardCreate.mockResolvedValue({ id: 'card-1' });
  });

  it('keeps the trial set at registration (does not extend or overwrite it)', async () => {
    findByOwner.mockResolvedValue(org(new Date('2026-12-20T00:00:00Z')));
    expect(await createFirstCardAction(input)).toEqual({ ok: true, cardId: 'card-1' });
    expect(update).not.toHaveBeenCalled();
  });

  it('starts the trial for an org that has none yet', async () => {
    findByOwner.mockResolvedValue(org(null));
    const before = Date.now();
    await createFirstCardAction(input);
    expect(update).toHaveBeenCalledTimes(1);
    const set = update.mock.calls[0]![0] as { trial_ends_at: string };
    const days = (Date.parse(set.trial_ends_at) - before) / (24 * 60 * 60 * 1000);
    expect(days).toBeGreaterThanOrEqual(TRIAL_DAYS - 0.001);
    expect(days).toBeLessThan(TRIAL_DAYS + 0.001);
    expect(eq).toHaveBeenCalledWith('id', 'org-1');
  });

  it('creates the missing org with the trial', async () => {
    findByOwner.mockResolvedValue(null);
    orgCreate.mockResolvedValue(org(new Date()));
    await createFirstCardAction(input);
    expect(orgCreate).toHaveBeenCalledWith(expect.objectContaining({ ownerId: 'u1', trialEndsAt: expect.any(Date) }));
  });
});
