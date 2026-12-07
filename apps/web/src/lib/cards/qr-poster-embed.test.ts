import { beforeEach, describe, expect, it, vi } from 'vitest';

const findById = vi.fn();
vi.mock('@sellio/db/repositories', () => ({
  SupabaseCardRepository: class { findById = findById; },
  SupabaseOrganizationRepository: class { findForMember = vi.fn(); },
}));
const getMobileContext = vi.fn();
vi.mock('@/lib/mobile/context', () => ({ getMobileContext }));

async function authorizePosterEmbed(authorization: string | null, cardId: string) {
  const mod = await import('./qr-poster-embed');
  return mod.authorizePosterEmbed(authorization, cardId);
}

const CARD_ID = '6f1c2a5e-8f4b-4d4e-9a51-3f0f7b9a2c11';
const org = { id: 'org1', slug: 'cafe', name: 'Café', plan: 'elite', trialEndsAt: null, primaryColor: '#E8341A', logoUrl: null };
const card = { id: CARD_ID, orgId: 'org1', name: 'Café', design: {}, pointsPerCheckin: 1, pointsForReward: 10, rewardDescription: 'Un café' };
const db = {};

function ok(role = 'owner') {
  return { ok: true, ctx: { db, org, role, user: { id: 'u1', email: '', fullName: null } } };
}

beforeEach(() => {
  vi.clearAllMocks();
  getMobileContext.mockResolvedValue(ok());
  findById.mockResolvedValue(card);
});

describe('authorizePosterEmbed', () => {
  it('passes the Authorization header to the mobile auth and returns the card of the org', async () => {
    const access = await authorizePosterEmbed('Bearer token-1', CARD_ID);
    expect(access).toEqual({ ok: true, card, org });
    const request = getMobileContext.mock.calls[0]![0] as Request;
    expect(request.headers.get('authorization')).toBe('Bearer token-1');
    expect(findById).toHaveBeenCalledWith(CARD_ID, db);
  });

  it('is 401 without a token (or with a rejected one)', async () => {
    getMobileContext.mockResolvedValue({ ok: false, response: new Response(null, { status: 401 }) });
    expect(await authorizePosterEmbed(null, CARD_ID)).toEqual({ ok: false, status: 401 });
    expect((getMobileContext.mock.calls[0]![0] as Request).headers.get('authorization')).toBeNull();
    expect(findById).not.toHaveBeenCalled();
  });

  it('is 404 for a card of another org, a missing card or a bad id', async () => {
    findById.mockResolvedValue({ ...card, orgId: 'other' });
    expect(await authorizePosterEmbed('Bearer t', CARD_ID)).toEqual({ ok: false, status: 404 });
    findById.mockResolvedValue(null);
    expect(await authorizePosterEmbed('Bearer t', CARD_ID)).toEqual({ ok: false, status: 404 });
    expect(await authorizePosterEmbed('Bearer t', 'nope')).toEqual({ ok: false, status: 404 });
  });

  it('is 403 for a cashier and for a user without a business', async () => {
    getMobileContext.mockResolvedValue(ok('cashier'));
    expect(await authorizePosterEmbed('Bearer t', CARD_ID)).toEqual({ ok: false, status: 403 });
    getMobileContext.mockResolvedValue({ ok: false, response: new Response(null, { status: 403 }) });
    expect(await authorizePosterEmbed('Bearer t', CARD_ID)).toEqual({ ok: false, status: 403 });
  });

  it('allows an admin', async () => {
    getMobileContext.mockResolvedValue(ok('admin'));
    expect((await authorizePosterEmbed('Bearer t', CARD_ID)).ok).toBe(true);
  });
});
