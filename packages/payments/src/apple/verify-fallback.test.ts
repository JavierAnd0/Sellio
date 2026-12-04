import type * as AppleLibrary from '@apple/app-store-server-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The real library is replaced by a fake verifier per environment; VerificationException/Status stay real.
const behaviour: Record<string, { tx?: () => Promise<unknown>; notification?: () => Promise<unknown> }> = {};
const constructed: string[] = [];

vi.mock('@apple/app-store-server-library', async (importActual) => {
  const actual = await importActual<typeof AppleLibrary>();
  class SignedDataVerifier {
    constructor(_roots: Buffer[], _online: boolean, private env: string) {
      constructed.push(env);
    }
    verifyAndDecodeTransaction() {
      return behaviour[this.env]!.tx!();
    }
    verifyAndDecodeNotification() {
      return behaviour[this.env]!.notification!();
    }
  }
  return { ...actual, SignedDataVerifier };
});

const { VerificationException, VerificationStatus } = await import('@apple/app-store-server-library');
const { AppleVerificationError, verifyAppleNotification, verifyAppleTransaction } = await import('./verify');

function decodedTx(environment: 'Sandbox' | 'Production') {
  return {
    originalTransactionId: '2000000111',
    transactionId: '2000000999',
    productId: 'co.sellio.app.elite.monthly',
    appAccountToken: 'B2F4D8A0-5E6C-4B7A-8C1D-3A9E0F12C345',
    purchaseDate: Date.parse('2026-12-03T12:00:00Z'),
    expiresDate: Date.parse('2027-01-03T12:00:00Z'),
    environment,
  };
}
const fail = (status: number) => () => Promise.reject(new VerificationException(status));
const b64 = (v: unknown) => Buffer.from(JSON.stringify(v)).toString('base64url');
const unsignedNotification = (environment: string) =>
  `${b64({ alg: 'ES256' })}.${b64({ notificationUUID: 'u', data: { environment } })}.sig`;

const ENV_KEYS = [
  'APPLE_IAP_BUNDLE_ID',
  'APPLE_IAP_APP_APPLE_ID',
  'APPLE_IAP_ENVIRONMENT',
  'APPLE_IAP_ALLOW_SANDBOX_IN_PROD',
] as const;
const saved = Object.fromEntries(ENV_KEYS.map((k) => [k, process.env[k]]));

describe('Production → Sandbox fallback', () => {
  beforeEach(() => {
    process.env.APPLE_IAP_BUNDLE_ID = 'co.sellio.app';
    process.env.APPLE_IAP_APP_APPLE_ID = '6700000000';
    process.env.APPLE_IAP_ENVIRONMENT = 'Production';
    delete process.env.APPLE_IAP_ALLOW_SANDBOX_IN_PROD;
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    for (const key of Object.keys(behaviour)) delete behaviour[key];
  });

  afterEach(() => {
    for (const key of ENV_KEYS) {
      if (saved[key] === undefined) delete process.env[key];
      else process.env[key] = saved[key];
    }
    vi.restoreAllMocks();
  });

  it('accepts a Production transaction with the Production verifier', async () => {
    behaviour.Production = { tx: async () => decodedTx('Production') };
    behaviour.Sandbox = { tx: fail(VerificationStatus.VERIFICATION_FAILURE) };
    const tx = await verifyAppleTransaction('jws');
    expect(tx.environment).toBe('Production');
    expect(tx.appAccountToken).toBe('b2f4d8a0-5e6c-4b7a-8c1d-3a9e0f12c345');
    expect(tx.purchaseDate).toEqual(new Date('2026-12-03T12:00:00Z'));
    expect(console.warn).not.toHaveBeenCalled();
  });

  it('falls back to Sandbox on an environment mismatch and logs a warning', async () => {
    behaviour.Production = { tx: fail(VerificationStatus.INVALID_ENVIRONMENT) };
    behaviour.Sandbox = { tx: async () => decodedTx('Sandbox') };
    const tx = await verifyAppleTransaction('jws');
    expect(tx.environment).toBe('Sandbox');
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('Sandbox'), expect.anything());
  });

  it('does not fall back on a bad signature', async () => {
    behaviour.Production = { tx: fail(VerificationStatus.VERIFICATION_FAILURE) };
    behaviour.Sandbox = { tx: async () => decodedTx('Sandbox') };
    await expect(verifyAppleTransaction('jws')).rejects.toBeInstanceOf(AppleVerificationError);
  });

  it('rejects when the Sandbox retry also fails', async () => {
    behaviour.Production = { tx: fail(VerificationStatus.INVALID_ENVIRONMENT) };
    behaviour.Sandbox = { tx: fail(VerificationStatus.VERIFICATION_FAILURE) };
    await expect(verifyAppleTransaction('jws')).rejects.toBeInstanceOf(AppleVerificationError);
  });

  it('never falls back when configured for Sandbox', async () => {
    process.env.APPLE_IAP_ENVIRONMENT = 'Sandbox';
    behaviour.Sandbox = { tx: fail(VerificationStatus.INVALID_ENVIRONMENT) };
    behaviour.Production = { tx: async () => decodedTx('Production') };
    await expect(verifyAppleTransaction('jws')).rejects.toBeInstanceOf(AppleVerificationError);
    expect(constructed).not.toContain('LocalTesting');
    expect(constructed).not.toContain('Xcode');
  });

  it('falls back for a Sandbox notification (no appAppleId → INVALID_APP_IDENTIFIER in Production)', async () => {
    behaviour.Production = { notification: fail(VerificationStatus.INVALID_APP_IDENTIFIER) };
    behaviour.Sandbox = {
      notification: async () => ({ notificationUUID: 'u', notificationType: 'DID_RENEW', data: {} }),
    };
    const n = await verifyAppleNotification(unsignedNotification('Sandbox'));
    expect(n).toEqual({ notificationUUID: 'u', type: 'DID_RENEW', subtype: null, transaction: null });
  });

  it('does not fall back for a wrong app identifier on a Production notification', async () => {
    behaviour.Production = { notification: fail(VerificationStatus.INVALID_APP_IDENTIFIER) };
    behaviour.Sandbox = {
      notification: async () => ({ notificationUUID: 'u', notificationType: 'DID_RENEW', data: {} }),
    };
    await expect(verifyAppleNotification(unsignedNotification('Production'))).rejects.toBeInstanceOf(
      AppleVerificationError,
    );
  });

  it('falls back when APPLE_IAP_ALLOW_SANDBOX_IN_PROD=true', async () => {
    process.env.APPLE_IAP_ALLOW_SANDBOX_IN_PROD = 'true';
    behaviour.Production = { tx: fail(VerificationStatus.INVALID_ENVIRONMENT) };
    behaviour.Sandbox = { tx: async () => decodedTx('Sandbox') };
    expect((await verifyAppleTransaction('jws')).environment).toBe('Sandbox');
  });

  it('rejects a Sandbox transaction in Production when APPLE_IAP_ALLOW_SANDBOX_IN_PROD=false', async () => {
    process.env.APPLE_IAP_ALLOW_SANDBOX_IN_PROD = 'false';
    behaviour.Production = { tx: fail(VerificationStatus.INVALID_ENVIRONMENT) };
    behaviour.Sandbox = { tx: async () => decodedTx('Sandbox') };
    await expect(verifyAppleTransaction('jws')).rejects.toBeInstanceOf(AppleVerificationError);
    expect(console.warn).not.toHaveBeenCalled();
  });

  it('rejects a Sandbox notification in Production when APPLE_IAP_ALLOW_SANDBOX_IN_PROD=false', async () => {
    process.env.APPLE_IAP_ALLOW_SANDBOX_IN_PROD = 'false';
    behaviour.Production = { notification: fail(VerificationStatus.INVALID_APP_IDENTIFIER) };
    behaviour.Sandbox = {
      notification: async () => ({ notificationUUID: 'u', notificationType: 'DID_RENEW', data: {} }),
    };
    await expect(verifyAppleNotification(unsignedNotification('Sandbox'))).rejects.toBeInstanceOf(
      AppleVerificationError,
    );
  });
});
