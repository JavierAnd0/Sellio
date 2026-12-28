import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const findManagedBy = vi.fn();
const create = vi.fn();
const findById = vi.fn();
const findByOrg = vi.fn();
const update = vi.fn();
const countByCard = vi.fn();

vi.mock('@sellio/db/repositories', () => ({
  SupabaseOrganizationRepository: class { findManagedBy = findManagedBy; },
  SupabaseCardRepository: class { create = create; findById = findById; findByOrg = findByOrg; update = update; },
  SupabaseMembershipRepository: class { countByCard = countByCard; },
}));

import { createCardForUser, mergeDesign, updateCardForUser } from './card-service';

const onboardingUpdate = vi.fn();
const db = {
  from: vi.fn(() => ({
    update: onboardingUpdate.mockReturnValue({ eq: () => ({ is: () => Promise.resolve({ error: null }) }) }),
  })),
} as never;

const org = {
  id: 'org1', slug: 'cafe', name: 'Café', plan: 'basic', trialEndsAt: null, primaryColor: '#E8341A',
};
const base = {
  name: 'Café', pointsPerCheckin: 1, pointsForReward: 10, rewardDescription: 'Un café',
};
let stored: Record<string, unknown>;
let savedDesign: unknown;

beforeEach(() => {
  vi.clearAllMocks();
  stored = {};
  findManagedBy.mockResolvedValue(org);
  findByOrg.mockResolvedValue([]);
  create.mockResolvedValue({ id: 'c1' });
  findById.mockImplementation(async () => ({ id: 'c1', orgId: 'org1', pointsForReward: 10, design: stored }));
  countByCard.mockResolvedValue(0);
  update.mockImplementation(async (_id: string, input: { design: unknown }) => {
    savedDesign = input.design;
    return { id: 'c1' };
  });
});

describe('mergeDesign', () => {
  it('lets incoming win and keeps the rest', () => {
    expect(mergeDesign({ a: 1, b: 2 }, { b: 3, c: 4 })).toEqual({ a: 1, b: 3, c: 4 });
  });

  it('removes the keys sent as null (the app clears a custom color this way)', () => {
    expect(mergeDesign({ customPrimary: '#111111', customGradient: { id: 'custom' }, template: 'bold' }, { customPrimary: null, customGradient: null }))
      .toEqual({ template: 'bold' });
  });
});

describe('design gate on the web (same rule as the app)', () => {
  it('rejects a web autosave that switches to an option above the plan', async () => {
    stored = { template: 'classic' };
    const res = await updateCardForUser(db, 'u1', 'c1', { ...base, design: { template: 'luxury' } }, { mergeDesign: false, surface: 'web' });
    expect(res).toEqual({ ok: false, code: 'locked_option', field: 'design', error: '«Luxury» es del plan Elite.' });
    expect(update).not.toHaveBeenCalled();
  });

  it('only checks the keys that changed: an elite option already on the card stays', async () => {
    stored = { template: 'luxury', pattern: 'dots' };
    const res = await updateCardForUser(db, 'u1', 'c1', { ...base, design: { template: 'luxury', pattern: 'dots', businessName: 'X' } }, { mergeDesign: false, surface: 'web' });
    expect(res).toEqual({ ok: true });
  });

  it('gates the pattern on the web too', async () => {
    stored = { pattern: 'none' };
    const res = await updateCardForUser(db, 'u1', 'c1', { ...base, design: { pattern: 'grid' } }, { mergeDesign: false, surface: 'web' });
    expect(res).toMatchObject({ ok: false, code: 'locked_option' });
  });

  it('uses the effective tier: an expired trial is free, not basic', async () => {
    findManagedBy.mockResolvedValue({ ...org, plan: 'free', trialEndsAt: new Date('2020-01-01') });
    stored = { template: 'classic' };
    const res = await updateCardForUser(db, 'u1', 'c1', { ...base, design: { template: 'bold' } }, { mergeDesign: false, surface: 'web' });
    expect(res).toMatchObject({ ok: false, code: 'locked_option', error: '«Bold» es del plan Basic.' });
  });

  it('lets the trial use elite options', async () => {
    findManagedBy.mockResolvedValue({ ...org, plan: 'free', trialEndsAt: new Date(Date.now() + 86_400_000) });
    const res = await updateCardForUser(db, 'u1', 'c1', { ...base, design: { template: 'luxury' } }, { mergeDesign: false, surface: 'web' });
    expect(res).toEqual({ ok: true });
  });

  it('gates the design of a new web card', async () => {
    const res = await createCardForUser(db, 'u1', { ...base, design: { template: 'carbon' } }, { surface: 'web' });
    expect(res).toMatchObject({ ok: false, code: 'locked_option' });
    expect(create).not.toHaveBeenCalled();
  });

  it('lets a free org create the default stamps card of the web wizard', async () => {
    findManagedBy.mockResolvedValue({ ...org, plan: 'free', trialEndsAt: new Date('2020-01-01') });
    const design = { cardType: 'stamps', template: 'classic', pattern: 'none', pointsStyle: 'stamps', stampIcon: 'check' };
    const res = await createCardForUser(db, 'u1', { ...base, design }, { surface: 'web' });
    expect(res).toEqual({ ok: true, cardId: 'c1' });
  });
});

describe('card type is fixed after creation', () => {
  it('rejects changing the type with 422 on cardType', async () => {
    stored = { cardType: 'stamps' };
    const res = await updateCardForUser(db, 'u1', 'c1', { ...base, design: { cardType: 'points' } }, { mergeDesign: true, surface: 'app' });
    expect(res).toMatchObject({ ok: false, code: 'invalid_input', field: 'cardType' });
    expect(update).not.toHaveBeenCalled();
  });

  it('treats a card without cardType as stamps and accepts sending the same type', async () => {
    stored = {};
    expect(await updateCardForUser(db, 'u1', 'c1', { ...base, design: { cardType: 'stamps' } }, { mergeDesign: false, surface: 'web' })).toEqual({ ok: true });
    expect(await updateCardForUser(db, 'u1', 'c1', { ...base, design: { cardType: 'points' } }, { mergeDesign: false, surface: 'web' })).toMatchObject({ field: 'cardType' });
  });
});

describe('updateCardForUser', () => {
  it('keeps web-only design keys on mobile update', async () => {
    stored = { template: 'classic', freeLayout: true, freeElems: [{ id: 'a' }], customFontUrl: 'https://x/f.woff2' };
    const res = await updateCardForUser(db, 'u1', 'c1', { ...base, design: { template: 'bold' } }, { mergeDesign: true, surface: 'app' });
    expect(res.ok).toBe(true);
    expect(savedDesign).toEqual({ template: 'bold', freeLayout: true, freeElems: [{ id: 'a' }], customFontUrl: 'https://x/f.woff2' });
  });

  it('replaces the design on web update (unchanged behavior)', async () => {
    stored = { template: 'classic', freeLayout: true };
    await updateCardForUser(db, 'u1', 'c1', { ...base, design: { template: 'bold' } }, { mergeDesign: false, surface: 'web' });
    expect(savedDesign).toEqual({ template: 'bold' });
  });

  it('passes the db client to the repositories', async () => {
    await updateCardForUser(db, 'u1', 'c1', base, { mergeDesign: true, surface: 'app' });
    expect(findManagedBy).toHaveBeenCalledWith('u1', db);
    expect(findById).toHaveBeenCalledWith('c1', db);
    expect(update.mock.calls[0]![2]).toBe(db);
  });

  it('returns not_found for a card of another org', async () => {
    findById.mockResolvedValue({ id: 'c1', orgId: 'other', pointsForReward: 10, design: {} });
    const res = await updateCardForUser(db, 'u1', 'c1', base, { mergeDesign: true, surface: 'app' });
    expect(res).toMatchObject({ ok: false, code: 'not_found', error: 'Sin permisos.' });
    expect(update).not.toHaveBeenCalled();
  });

  it('blocks a goal change when the card has active members', async () => {
    countByCard.mockResolvedValue(3);
    const res = await updateCardForUser(db, 'u1', 'c1', { ...base, pointsForReward: 12 }, { mergeDesign: true, surface: 'app' });
    expect(res).toMatchObject({ ok: false, code: 'invalid_input', field: 'pointsForReward' });
  });

  it('still saves when the trial is over (free plan keeps editing its card)', async () => {
    findManagedBy.mockResolvedValue({ ...org, plan: 'free', trialEndsAt: new Date('2020-01-01') });
    const res = await updateCardForUser(db, 'u1', 'c1', base, { mergeDesign: true, surface: 'app' });
    expect(res).toEqual({ ok: true });
    expect(update).toHaveBeenCalled();
  });

  it('rejects a goal at or above the stored extra rewards when the tiers are not sent', async () => {
    findById.mockResolvedValue({
      id: 'c1', orgId: 'org1', pointsForReward: 10, design: {}, rewardTiers: [{ points: 15, description: 'Desayuno' }],
    });
    const res = await updateCardForUser(db, 'u1', 'c1', { ...base, pointsForReward: 20 }, { mergeDesign: true, surface: 'app' });
    expect(res).toMatchObject({ ok: false, code: 'invalid_input', field: 'pointsForReward' });
    expect(update).not.toHaveBeenCalled();
  });

  it('accepts a new goal when the request sends tiers that still cost more', async () => {
    findById.mockResolvedValue({
      id: 'c1', orgId: 'org1', pointsForReward: 10, design: {}, rewardTiers: [{ points: 15, description: 'Desayuno' }],
    });
    const res = await updateCardForUser(
      db, 'u1', 'c1',
      { ...base, pointsForReward: 20, rewardTiers: [{ points: 30, description: 'Desayuno' }] },
      { mergeDesign: false, surface: 'web' },
    );
    expect(res).toEqual({ ok: true });
  });

  it('drops extra rewards on a stamp card', async () => {
    await updateCardForUser(
      db, 'u1', 'c1',
      { ...base, rewardTiers: [{ points: 15, description: 'Desayuno' }], design: { cardType: 'stamps' } },
      { mergeDesign: false, surface: 'web' },
    );
    expect(update.mock.calls[0]![1]).toMatchObject({ rewardTiers: [] });
  });

  it('returns invalid_input with the field for a bad payload', async () => {
    const res = await updateCardForUser(db, 'u1', 'c1', { ...base, name: '' }, { mergeDesign: true, surface: 'app' });
    expect(res).toMatchObject({ ok: false, code: 'invalid_input', field: 'name' });
  });
});

describe('createCardForUser', () => {
  it('blocks the second card on free with the web message', async () => {
    findManagedBy.mockResolvedValue({ ...org, plan: 'free' });
    findByOrg.mockResolvedValue([{ id: 'x' }]);
    const res = await createCardForUser(db, 'u1', base, { surface: 'web' });
    expect(res).toMatchObject({ ok: false, code: 'plan_limit', error: 'Has alcanzado el límite de 1 tarjeta del plan Gratis. Mejora tu plan en Facturación.' });
  });

  it('uses the app wording for the plan limit on the app surface', async () => {
    findByOrg.mockResolvedValue([{ id: 'x' }, { id: 'y' }, { id: 'z' }]);
    const res = await createCardForUser(db, 'u1', base, { surface: 'app' });
    expect(res).toMatchObject({ ok: false, code: 'plan_limit', error: 'Has alcanzado el límite de 3 tarjetas del plan Basic. Mejora tu plan en la pestaña Plan.' });
  });

  it('does not limit elite', async () => {
    findManagedBy.mockResolvedValue({ ...org, plan: 'elite' });
    const res = await createCardForUser(db, 'u1', base, { surface: 'app' });
    expect(res).toEqual({ ok: true, cardId: 'c1' });
    expect(findByOrg).toHaveBeenCalledTimes(1); // only the onboarding count
  });

  it('creates the first card after the trial ended (no trial_expired anymore)', async () => {
    findManagedBy.mockResolvedValue({ ...org, plan: 'free', trialEndsAt: new Date('2020-01-01') });
    const res = await createCardForUser(db, 'u1', base, { surface: 'app' });
    expect(res).toEqual({ ok: true, cardId: 'c1' });
  });

  it('keeps one card during the trial even though the tier is elite', async () => {
    findManagedBy.mockResolvedValue({ ...org, plan: 'free', trialEndsAt: new Date(Date.now() + 5 * 86_400_000) });
    findByOrg.mockResolvedValue([{ id: 'x' }]);
    const res = await createCardForUser(db, 'u1', base, { surface: 'app' });
    expect(res).toMatchObject({ ok: false, code: 'plan_limit', error: 'Has alcanzado el límite de 1 tarjeta del plan Gratis. Mejora tu plan en la pestaña Plan.' });
  });

  it('marks onboarding_completed_at on the first card', async () => {
    findByOrg.mockResolvedValue([]);
    findByOrg.mockResolvedValueOnce([]).mockResolvedValueOnce([{ id: 'c1' }]);
    await createCardForUser(db, 'u1', base, { surface: 'app' });
    expect(onboardingUpdate).toHaveBeenCalledWith(expect.objectContaining({ onboarding_completed_at: expect.any(String) }));
  });

  it('does not touch onboarding when it is not the first card', async () => {
    findByOrg.mockResolvedValue([{ id: 'a' }, { id: 'c1' }]);
    await createCardForUser(db, 'u1', base, { surface: 'app' });
    expect(onboardingUpdate).not.toHaveBeenCalled();
  });

  it('seeds primaryColor and passes db to the repositories', async () => {
    await createCardForUser(db, 'u1', { ...base, design: { template: 'bold' } }, { surface: 'app' });
    expect(create.mock.calls[0]![0].design).toEqual({ primaryColor: '#E8341A', template: 'bold' });
    expect(create.mock.calls[0]![1]).toBe(db);
  });

  it('accepts maxMembers as number or string', async () => {
    await createCardForUser(db, 'u1', { ...base, maxMembers: 50 }, { surface: 'app' });
    expect(create.mock.calls[0]![0].maxMembers).toBe(50);
    await createCardForUser(db, 'u1', { ...base, maxMembers: '40' }, { surface: 'web' });
    expect(create.mock.calls[1]![0].maxMembers).toBe(40);
  });
});

describe('stamps rules on the server (web and app share them)', () => {
  it('rejects a new stamps card outside 2..20 on pointsForReward', async () => {
    for (const pointsForReward of [1, 21, 500]) {
      const res = await createCardForUser(db, 'u1', { ...base, pointsForReward, design: { cardType: 'stamps' } }, { surface: 'app' });
      expect(res).toMatchObject({ ok: false, code: 'invalid_input', field: 'pointsForReward', error: 'La tarjeta puede tener de 2 a 20 sellos.' });
    }
    expect(create).not.toHaveBeenCalled();
  });

  it('treats a new card without cardType as stamps', async () => {
    const res = await createCardForUser(db, 'u1', { ...base, pointsForReward: 100 }, { surface: 'web' });
    expect(res).toMatchObject({ ok: false, field: 'pointsForReward' });
  });

  it('forces one stamp per visit on create, whatever the client sends', async () => {
    await createCardForUser(db, 'u1', { ...base, pointsPerCheckin: 5, design: { cardType: 'stamps' } }, { surface: 'app' });
    expect(create.mock.calls[0]![0].pointsPerCheckin).toBe(1);
  });

  it('leaves points cards free: any goal and points per visit', async () => {
    await createCardForUser(db, 'u1', { ...base, pointsPerCheckin: 5, pointsForReward: 500, design: { cardType: 'points' } }, { surface: 'web' });
    expect(create.mock.calls[0]![0]).toMatchObject({ pointsPerCheckin: 5, pointsForReward: 500 });
  });

  it('rejects changing a stamps goal to outside 2..20 on update', async () => {
    stored = { cardType: 'stamps' };
    const res = await updateCardForUser(db, 'u1', 'c1', { ...base, pointsForReward: 30 }, { mergeDesign: true, surface: 'app' });
    expect(res).toMatchObject({ ok: false, code: 'invalid_input', field: 'pointsForReward' });
    expect(update).not.toHaveBeenCalled();
  });

  it('keeps an old out-of-range stamps card editable when the goal does not change', async () => {
    findById.mockResolvedValue({ id: 'c1', orgId: 'org1', pointsForReward: 25, design: {} });
    const res = await updateCardForUser(db, 'u1', 'c1', { ...base, pointsForReward: 25 }, { mergeDesign: false, surface: 'web' });
    expect(res).toEqual({ ok: true });
  });

  it('forces one stamp per visit on update and keeps it free for points', async () => {
    await updateCardForUser(db, 'u1', 'c1', { ...base, pointsPerCheckin: 4 }, { mergeDesign: true, surface: 'app' });
    expect(update.mock.calls[0]![1].pointsPerCheckin).toBe(1);
    stored = { cardType: 'points' };
    await updateCardForUser(db, 'u1', 'c1', { ...base, pointsPerCheckin: 4 }, { mergeDesign: true, surface: 'app' });
    expect(update.mock.calls[1]![1].pointsPerCheckin).toBe(4);
  });
});

describe('custom stamp image must be an upload of this org', () => {
  const supabase = 'https://proj.supabase.co';
  const own = `${supabase}/storage/v1/object/public/card-assets/org1/stamps/a.png`;
  beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', supabase);
    findManagedBy.mockResolvedValue({ ...org, plan: 'elite' });
  });
  afterEach(() => vi.unstubAllEnvs());

  it('accepts an image uploaded to the org folder', async () => {
    const res = await createCardForUser(db, 'u1', { ...base, design: { stampIcon: 'custom', customStampUrl: own } }, { surface: 'app' });
    expect(res).toEqual({ ok: true, cardId: 'c1' });
  });

  it('rejects a third-party URL or another org folder', async () => {
    for (const url of ['https://evil.example/x.png', `${supabase}/storage/v1/object/public/card-assets/other/stamps/a.png`, `${supabase}/storage/v1/object/public/logos/org1/a.png`]) {
      const res = await createCardForUser(db, 'u1', { ...base, design: { stampIcon: 'custom', customStampUrl: url } }, { surface: 'app' });
      expect(res).toMatchObject({ ok: false, code: 'invalid_input', field: 'design' });
    }
    expect(create).not.toHaveBeenCalled();
  });

  it('only checks it when it changes, and lets null clear it', async () => {
    stored = { stampIcon: 'custom', customStampUrl: 'https://legacy.example/x.png' };
    expect(await updateCardForUser(db, 'u1', 'c1', { ...base, design: { ...stored } }, { mergeDesign: false, surface: 'web' })).toEqual({ ok: true });
    expect(await updateCardForUser(db, 'u1', 'c1', { ...base, design: { customStampUrl: null } }, { mergeDesign: true, surface: 'app' })).toEqual({ ok: true });
    expect(await updateCardForUser(db, 'u1', 'c1', { ...base, design: { customStampUrl: 'https://evil.example/y.png' } }, { mergeDesign: true, surface: 'app' })).toMatchObject({ field: 'design' });
  });
});
