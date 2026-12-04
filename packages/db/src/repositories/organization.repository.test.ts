import { describe, expect, it, vi } from 'vitest';

import { orgRowToEntity, SupabaseOrganizationRepository } from './organization.repository';

const baseRow = {
  id: 'org-123',
  slug: 'mi-negocio',
  name: 'Mi Negocio S.A.',
  logo_url: null,
  primary_color: '#E8341A',
  country: 'CO',
  timezone: 'America/Bogota',
  plan: 'free' as const,
  trial_ends_at: null,
  onboarding_completed_at: null,
  created_by: null,
  created_at: '2024-01-15T10:00:00Z',
  updated_at: '2024-01-15T10:00:00Z',
};

describe('orgRowToEntity', () => {
  it('mapea correctamente snake_case → camelCase', () => {
    const entity = orgRowToEntity(baseRow);
    expect(entity.id).toBe('org-123');
    expect(entity.slug).toBe('mi-negocio');
    expect(entity.name).toBe('Mi Negocio S.A.');
    expect(entity.logoUrl).toBeNull();
    expect(entity.primaryColor).toBe('#E8341A');
    expect(entity.country).toBe('CO');
    expect(entity.timezone).toBe('America/Bogota');
    expect(entity.plan).toBe('free');
  });

  it('convierte created_at y updated_at a objetos Date', () => {
    const entity = orgRowToEntity(baseRow);
    expect(entity.createdAt).toBeInstanceOf(Date);
    expect(entity.updatedAt).toBeInstanceOf(Date);
    expect(entity.createdAt.toISOString()).toBe('2024-01-15T10:00:00.000Z');
  });

  it('mapea logo_url cuando tiene valor', () => {
    const rowWithLogo = { ...baseRow, logo_url: 'https://cdn.example.com/logo.png' };
    const entity = orgRowToEntity(rowWithLogo);
    expect(entity.logoUrl).toBe('https://cdn.example.com/logo.png');
  });

  it('mapea plan elite correctamente', () => {
    const eliteRow = { ...baseRow, plan: 'elite' as const };
    const entity = orgRowToEntity(eliteRow);
    expect(entity.plan).toBe('elite');
  });

  it('el resultado tiene exactamente las propiedades esperadas', () => {
    const entity = orgRowToEntity(baseRow);
    const keys = Object.keys(entity).sort();
    expect(keys).toEqual(
      ['country', 'createdAt', 'id', 'logoUrl', 'name', 'plan', 'primaryColor', 'slug', 'timezone', 'trialEndsAt', 'updatedAt'].sort(),
    );
  });
});

describe('findForMember', () => {
  type Row = typeof baseRow & { organization_members: { role: 'owner' | 'admin' | 'cashier' }[] };
  const row = (id: string, created_at: string, role: 'owner' | 'admin' | 'cashier'): Row => ({
    ...baseRow,
    id,
    slug: id,
    created_at,
    organization_members: [{ role }],
  });
  const clientWith = (rows: Row[]) => {
    const query = { select: vi.fn(() => query), eq: vi.fn(async () => ({ data: rows, error: null })) };
    return { from: vi.fn(() => query) } as never;
  };
  const repo = new SupabaseOrganizationRepository();

  it('prefers owner over admin and cashier', async () => {
    const rows = [
      row('cashier-org', '2024-01-01T00:00:00Z', 'cashier'),
      row('owner-org', '2025-01-01T00:00:00Z', 'owner'),
      row('admin-org', '2023-01-01T00:00:00Z', 'admin'),
    ];
    const result = await repo.findForMember('u1', clientWith(rows));
    expect(result?.org.id).toBe('owner-org');
    expect(result?.role).toBe('owner');
  });

  it('with two owner orgs picks the oldest regardless of row order', async () => {
    const older = row('older', '2026-12-04T14:59:11Z', 'owner');
    const newer = row('newer', '2026-12-04T14:59:19Z', 'owner');
    expect((await repo.findForMember('u1', clientWith([newer, older])))?.org.id).toBe('older');
    expect((await repo.findForMember('u1', clientWith([older, newer])))?.org.id).toBe('older');
  });

  it('breaks a created_at tie by id', async () => {
    const a = row('a-org', '2026-01-01T00:00:00Z', 'admin');
    const b = row('b-org', '2026-01-01T00:00:00Z', 'admin');
    expect((await repo.findForMember('u1', clientWith([b, a])))?.org.id).toBe('a-org');
  });

  it('returns null when the user has no membership', async () => {
    expect(await repo.findForMember('u1', clientWith([]))).toBeNull();
  });
});
