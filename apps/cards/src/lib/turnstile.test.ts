import { describe, expect, it, vi } from 'vitest';

import { turnstileConfig, verifyTurnstileToken } from './turnstile';

const reply = (body: unknown, ok = true) => vi.fn(async () => ({ ok, json: async () => body }) as Response);

describe('turnstileConfig', () => {
  it('is on only with both keys', () => {
    expect(turnstileConfig({})).toBeNull();
    expect(turnstileConfig({ TURNSTILE_SITE_KEY: 'a' })).toBeNull();
    expect(turnstileConfig({ TURNSTILE_SECRET_KEY: 'b' })).toBeNull();
    expect(turnstileConfig({ TURNSTILE_SITE_KEY: ' ', TURNSTILE_SECRET_KEY: 'b' })).toBeNull();
    expect(turnstileConfig({ TURNSTILE_SITE_KEY: 'a', TURNSTILE_SECRET_KEY: 'b' })).toEqual({ siteKey: 'a', secretKey: 'b' });
  });
});

describe('verifyTurnstileToken', () => {
  it('accepts a successful check-in token', async () => {
    expect(await verifyTurnstileToken('t', 's', null, reply({ success: true, action: 'check-in' }))).toBe(true);
    expect(await verifyTurnstileToken('t', 's', null, reply({ success: true }))).toBe(true);
  });

  it('rejects failures, other actions, HTTP errors and empty or huge tokens', async () => {
    expect(await verifyTurnstileToken('t', 's', null, reply({ success: false }))).toBe(false);
    expect(await verifyTurnstileToken('t', 's', null, reply({ success: true, action: 'login' }))).toBe(false);
    expect(await verifyTurnstileToken('t', 's', null, reply({ success: true }, false))).toBe(false);
    const never = vi.fn();
    expect(await verifyTurnstileToken('', 's', null, never)).toBe(false);
    expect(await verifyTurnstileToken('x'.repeat(3000), 's', null, never)).toBe(false);
    expect(never).not.toHaveBeenCalled();
  });

  it('fails closed on network errors', async () => {
    const boom = vi.fn(async () => {
      throw new Error('down');
    });
    expect(await verifyTurnstileToken('t', 's', '1.2.3.4', boom)).toBe(false);
  });
});
