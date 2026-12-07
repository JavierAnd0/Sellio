import { beforeEach, describe, expect, it, vi } from 'vitest';

import cardFixture from '../../../../../../../../docs/api/mobile-v1/fixtures/card.json';
import cardsFixture from '../../../../../../../../docs/api/mobile-v1/fixtures/cards.json';

const getMobileContext = vi.fn();
const findManagedBy = vi.fn();
const create = vi.fn();
const findById = vi.fn();
const findByOrg = vi.fn();
const update = vi.fn();
const countByCard = vi.fn();
const statsByCards = vi.fn();
const remove = vi.fn();

vi.mock('@/lib/mobile/context', () => ({ getMobileContext }));
vi.mock('@sellio/db/repositories', () => ({
  SupabaseOrganizationRepository: class { findManagedBy = findManagedBy; },
  SupabaseCardRepository: class { create = create; findById = findById; findByOrg = findByOrg; update = update; delete = remove; },
  SupabaseMembershipRepository: class { countByCard = countByCard; statsByCards = statsByCards; },
}));

const org = {
  id: 'org1', slug: 'cafe-aurora', name: 'Café Aurora', plan: 'basic', trialEndsAt: null, primaryColor: '#E8341A',
};
const dbStub = { from: vi.fn(() => ({ update: () => ({ eq: () => ({ is: () => Promise.resolve({}) }) }) })) };

function ctx(overrides: Record<string, unknown> = {}) {
  return { ok: true, ctx: { db: dbStub, user: { id: 'u1', email: 'a@b.co', fullName: null }, org, role: 'owner', ...overrides } };
}

const card = {
  id: 'c1', orgId: 'org1', name: 'Café', description: null, pointsPerCheckin: 1, pointsForReward: 10,
  rewardDescription: 'Un café', maxMembers: null, active: true, design: { template: 'classic' },
};
const body = { name: 'Café', pointsPerCheckin: 1, pointsForReward: 10, rewardDescription: 'Un café' };

function req(method: string, payload?: unknown) {
  return new Request('https://app.sellio.test/api/mobile/v1/cards', {
    method,
    headers: { authorization: 'Bearer t', 'content-type': 'application/json' },
    body: payload === undefined ? undefined : JSON.stringify(payload),
  });
}
const params = (id = 'c1') => ({ params: Promise.resolve({ id }) });

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  process.env.NEXT_PUBLIC_CARDS_URL = 'https://cards.sellio.co';
  getMobileContext.mockResolvedValue(ctx());
  findManagedBy.mockResolvedValue(org);
  findById.mockResolvedValue(card);
  findByOrg.mockResolvedValue([card]);
  create.mockResolvedValue(card);
  update.mockResolvedValue(card);
  countByCard.mockResolvedValue(4);
  statsByCards.mockImplementation(async (ids: string[]) =>
    new Map(ids.map((id) => [id, { members: 4, totalPoints: 37, totalScans: 51 }])));
  remove.mockResolvedValue('deleted');
});

describe('GET /cards', () => {
  it('lists cards with the DTO shape of the fixture', async () => {
    const { GET } = await import('./route');
    const res = await GET(req('GET'));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(Object.keys(json)).toEqual(Object.keys(cardsFixture));
    expect(Object.keys(json.cards[0]).sort()).toEqual(Object.keys(cardsFixture.cards[0]!).sort());
    expect(json.cards[0]).toMatchObject({ id: 'c1', activeMembers: 4, publicUrl: 'https://cards.sellio.co/check-in/cafe-aurora' });
  });

  it('includes the same stats as the web list (clientes, puntos, scans) and the active flag', async () => {
    const { GET } = await import('./route');
    const json = await (await GET(req('GET'))).json();
    expect(json.cards[0]).toMatchObject({ activeMembers: 4, totalPoints: 37, totalScans: 51, active: true });
    expect(statsByCards).toHaveBeenCalledWith(['c1'], dbStub);
  });

  it('loads the stats of every card in one aggregate call (no per-card queries)', async () => {
    findByOrg.mockResolvedValue([card, { ...card, id: 'c2' }, { ...card, id: 'c3' }]);
    statsByCards.mockResolvedValue(new Map([['c1', { members: 2000, totalPoints: 150000, totalScans: 9000 }]]));
    const { GET } = await import('./route');
    const json = await (await GET(req('GET'))).json();
    expect(statsByCards).toHaveBeenCalledTimes(1);
    expect(statsByCards).toHaveBeenCalledWith(['c1', 'c2', 'c3'], dbStub);
    expect(json.cards[0]).toMatchObject({ activeMembers: 2000, totalPoints: 150000, totalScans: 9000 });
    expect(json.cards[1]).toMatchObject({ activeMembers: 0, totalPoints: 0, totalScans: 0 });
  });

  it('passes the bearer client to the repositories', async () => {
    const { GET } = await import('./route');
    await GET(req('GET'));
    expect(findByOrg).toHaveBeenCalledWith('org1', dbStub);
  });

  it('returns the auth failure response as-is', async () => {
    getMobileContext.mockResolvedValue({ ok: false, response: Response.json({ error: { code: 'unauthorized', message: 'x' } }, { status: 401 }) });
    const { GET } = await import('./route');
    expect((await GET(req('GET'))).status).toBe(401);
  });

  it('returns 500 server_error on an unexpected throw', async () => {
    findByOrg.mockRejectedValue(new Error('boom'));
    const { GET } = await import('./route');
    const res = await GET(req('GET'));
    expect(res.status).toBe(500);
    expect((await res.json()).error.code).toBe('server_error');
  });
});

describe('POST /cards', () => {
  it('creates a card and returns 201 with the DTO', async () => {
    findByOrg.mockResolvedValueOnce([]).mockResolvedValue([card]);
    const { POST } = await import('./route');
    const res = await POST(req('POST', body));
    expect(res.status).toBe(201);
    const json = await res.json();
    expect(Object.keys(json).sort()).toEqual(Object.keys(cardFixture).sort());
  });

  it('creates the first card after the trial expired (no more trial_expired)', async () => {
    findManagedBy.mockResolvedValue({ ...org, plan: 'free', trialEndsAt: new Date('2020-01-01') });
    getMobileContext.mockResolvedValue(ctx({ org: { ...org, plan: 'free', trialEndsAt: new Date('2020-01-01') } }));
    findByOrg.mockResolvedValueOnce([]).mockResolvedValue([card]);
    const { POST } = await import('./route');
    const res = await POST(req('POST', body));
    expect(res.status).toBe(201);
  });

  it('returns 402 plan_limit for the second card on free after the trial', async () => {
    findManagedBy.mockResolvedValue({ ...org, plan: 'free', trialEndsAt: new Date('2020-01-01') });
    getMobileContext.mockResolvedValue(ctx({ org: { ...org, plan: 'free', trialEndsAt: new Date('2020-01-01') } }));
    findByOrg.mockResolvedValue([card]);
    const { POST } = await import('./route');
    const res = await POST(req('POST', body));
    expect(res.status).toBe(402);
    expect((await res.json()).error).toEqual({
      code: 'plan_limit',
      message: 'Has alcanzado el límite de 1 tarjeta del plan Gratis. Mejora tu plan en la pestaña Plan.',
    });
  });

  it('returns 402 plan_limit with the app wording', async () => {
    findByOrg.mockResolvedValue([card, card, card]);
    const { POST } = await import('./route');
    const res = await POST(req('POST', body));
    expect(res.status).toBe(402);
    expect((await res.json()).error).toEqual({
      code: 'plan_limit',
      message: 'Has alcanzado el límite de 3 tarjetas del plan Basic. Mejora tu plan en la pestaña Plan.',
    });
  });

  it('returns 403 forbidden for a cashier', async () => {
    getMobileContext.mockResolvedValue(ctx({ role: 'cashier' }));
    const { POST } = await import('./route');
    const res = await POST(req('POST', body));
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: { code: 'forbidden', message: 'Tu rol no puede editar tarjetas.' } });
    expect(create).not.toHaveBeenCalled();
  });

  it('returns 403 locked_option for a template above the plan', async () => {
    const { POST } = await import('./route');
    const res = await POST(req('POST', { ...body, design: { template: 'luxury' } }));
    expect(res.status).toBe(403);
    expect((await res.json()).error).toMatchObject({ code: 'locked_option', message: '«Luxury» es del plan Elite.' });
    expect(create).not.toHaveBeenCalled();
  });

  it('returns 422 invalid_input with the field', async () => {
    const { POST } = await import('./route');
    const res = await POST(req('POST', { ...body, name: '' }));
    expect(res.status).toBe(422);
    expect((await res.json()).error).toMatchObject({ code: 'invalid_input', field: 'name' });
  });

  it('returns 422 for a body that is not JSON', async () => {
    const { POST } = await import('./route');
    const res = await POST(new Request('https://x.test/api/mobile/v1/cards', { method: 'POST', headers: { authorization: 'Bearer t' }, body: 'nope' }));
    expect(res.status).toBe(422);
  });
});

describe('GET /cards/[id]', () => {
  it('returns the card DTO', async () => {
    const { GET } = await import('./[id]/route');
    const res = await GET(req('GET'), params());
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ id: 'c1', activeMembers: 4 });
  });

  it('returns 404 for a card of another org', async () => {
    findById.mockResolvedValue({ ...card, orgId: 'other' });
    const { GET } = await import('./[id]/route');
    const res = await GET(req('GET'), params());
    expect(res.status).toBe(404);
    expect((await res.json()).error.code).toBe('not_found');
  });
});

describe('PATCH /cards/[id]', () => {
  it('merges the design and returns the DTO', async () => {
    const { PATCH } = await import('./[id]/route');
    const res = await PATCH(req('PATCH', { ...body, design: { template: 'bold' } }), params());
    expect(res.status).toBe(200);
    expect(update.mock.calls[0]![1].design).toEqual({ template: 'bold' });
  });

  it('keeps web-only keys stored on the card', async () => {
    findById.mockResolvedValue({ ...card, design: { template: 'classic', freeElems: [{ id: 'a' }] } });
    const { PATCH } = await import('./[id]/route');
    await PATCH(req('PATCH', { ...body, design: { template: 'bold' } }), params());
    expect(update.mock.calls[0]![1].design).toEqual({ template: 'bold', freeElems: [{ id: 'a' }] });
  });

  it('returns 404 for a card of another org', async () => {
    findById.mockResolvedValue({ ...card, orgId: 'other' });
    const { PATCH } = await import('./[id]/route');
    const res = await PATCH(req('PATCH', body), params());
    expect(res.status).toBe(404);
    expect(update).not.toHaveBeenCalled();
  });

  it('returns 403 forbidden for a cashier', async () => {
    getMobileContext.mockResolvedValue(ctx({ role: 'cashier' }));
    const { PATCH } = await import('./[id]/route');
    expect((await PATCH(req('PATCH', body), params())).status).toBe(403);
  });

  it('allows keeping an elite template already saved on a basic plan', async () => {
    findById.mockResolvedValue({ ...card, design: { template: 'luxury' } });
    const { PATCH } = await import('./[id]/route');
    const res = await PATCH(req('PATCH', { ...body, design: { template: 'luxury' } }), params());
    expect(res.status).toBe(200);
  });

  it('returns 403 locked_option when switching to a locked template', async () => {
    const { PATCH } = await import('./[id]/route');
    const res = await PATCH(req('PATCH', { ...body, design: { template: 'luxury' } }), params());
    expect(res.status).toBe(403);
  });

  it('returns 422 when changing the goal with active members', async () => {
    const { PATCH } = await import('./[id]/route');
    const res = await PATCH(req('PATCH', { ...body, pointsForReward: 12 }), params());
    expect(res.status).toBe(422);
    expect((await res.json()).error.field).toBe('pointsForReward');
  });
});

describe('PATCH /cards/[id] card type', () => {
  it('rejects changing the type of an existing card with 422 on cardType', async () => {
    findById.mockResolvedValue({ ...card, design: { cardType: 'stamps' } });
    const { PATCH } = await import('./[id]/route');
    const res = await PATCH(req('PATCH', { ...body, design: { cardType: 'points' } }), params());
    expect(res.status).toBe(422);
    expect((await res.json()).error).toMatchObject({ code: 'invalid_input', field: 'cardType' });
    expect(update).not.toHaveBeenCalled();
  });

  it('returns 403 locked_option for a pattern above the plan', async () => {
    const { PATCH } = await import('./[id]/route');
    const res = await PATCH(req('PATCH', { ...body, design: { pattern: 'dots' } }), params());
    expect(res.status).toBe(403);
    expect((await res.json()).error).toMatchObject({ code: 'locked_option', field: 'design' });
  });
});

describe('DELETE /cards/[id]', () => {
  it('deletes the card of the org for an owner, with the bearer client, and says it was deleted', async () => {
    const { DELETE } = await import('./[id]/route');
    const res = await DELETE(req('DELETE'), params());
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ result: 'deleted' });
    expect(remove).toHaveBeenCalledWith('c1', dbStub);
  });

  it('says when the card was only deactivated because it had customers', async () => {
    remove.mockResolvedValue('deactivated');
    const { DELETE } = await import('./[id]/route');
    const res = await DELETE(req('DELETE'), params());
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ result: 'deactivated' });
  });

  it('allows an admin', async () => {
    getMobileContext.mockResolvedValue(ctx({ role: 'admin' }));
    const { DELETE } = await import('./[id]/route');
    expect((await DELETE(req('DELETE'), params())).status).toBe(200);
  });

  it('returns 403 for a cashier and deletes nothing', async () => {
    getMobileContext.mockResolvedValue(ctx({ role: 'cashier' }));
    const { DELETE } = await import('./[id]/route');
    const res = await DELETE(req('DELETE'), params());
    expect(res.status).toBe(403);
    expect((await res.json()).error.code).toBe('forbidden');
    expect(remove).not.toHaveBeenCalled();
  });

  it('returns 404 for a card of another org', async () => {
    findById.mockResolvedValue({ ...card, orgId: 'other' });
    const { DELETE } = await import('./[id]/route');
    const res = await DELETE(req('DELETE'), params());
    expect(res.status).toBe(404);
    expect(remove).not.toHaveBeenCalled();
  });

  it('returns 404 for a card that does not exist', async () => {
    findById.mockResolvedValue(null);
    const { DELETE } = await import('./[id]/route');
    expect((await DELETE(req('DELETE'), params())).status).toBe(404);
  });

  it('returns the auth failure as-is', async () => {
    getMobileContext.mockResolvedValue({ ok: false, response: Response.json({}, { status: 401 }) });
    const { DELETE } = await import('./[id]/route');
    expect((await DELETE(req('DELETE'), params())).status).toBe(401);
  });
});
