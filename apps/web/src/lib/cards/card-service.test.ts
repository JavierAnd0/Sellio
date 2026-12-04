import { beforeEach, describe, expect, it, vi } from 'vitest';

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
