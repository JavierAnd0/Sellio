import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

import { afterEach, describe, expect, it } from 'vitest';

import { APPLE_ROOT_CA_G3_BASE64 } from './apple-root-ca-g3';
import { AppleVerificationError, verifyAppleNotification, verifyAppleTransaction } from './verify';

const G3_SHA256 =
  '63:34:3A:BF:B8:9A:6A:03:EB:B5:7E:9B:3F:5F:A7:BE:7C:4F:5C:75:6F:30:17:B3:A8:C4:88:C3:65:3E:91:79';

function fingerprint(bytes: Buffer): string {
  return createHash('sha256').update(bytes).digest('hex').toUpperCase().match(/../g)!.join(':');
}

const ENV_KEYS = ['APPLE_IAP_BUNDLE_ID', 'APPLE_IAP_APP_APPLE_ID', 'APPLE_IAP_ENVIRONMENT'] as const;
const saved = Object.fromEntries(ENV_KEYS.map((k) => [k, process.env[k]]));

afterEach(() => {
  for (const key of ENV_KEYS) {
    if (saved[key] === undefined) delete process.env[key];
    else process.env[key] = saved[key];
  }
});

describe('Apple Root CA - G3', () => {
  it('embeds exactly the certificate file checked into certs/', () => {
    const file = readFileSync(new URL('../../certs/AppleRootCA-G3.cer', import.meta.url));
    expect(Buffer.from(APPLE_ROOT_CA_G3_BASE64, 'base64').equals(file)).toBe(true);
  });

  it('matches the published SHA-256 fingerprint', () => {
    expect(fingerprint(Buffer.from(APPLE_ROOT_CA_G3_BASE64, 'base64'))).toBe(G3_SHA256);
  });
});

describe('verifyAppleTransaction', () => {
  it('throws AppleVerificationError for data that is not a valid Apple JWS', async () => {
    process.env.APPLE_IAP_BUNDLE_ID = 'co.sellio.app';
    process.env.APPLE_IAP_ENVIRONMENT = 'Sandbox';
    await expect(verifyAppleTransaction('not-a-jws')).rejects.toBeInstanceOf(AppleVerificationError);
  });

  it('rejects a JWS without the Apple certificate chain', async () => {
    process.env.APPLE_IAP_BUNDLE_ID = 'co.sellio.app';
    process.env.APPLE_IAP_ENVIRONMENT = 'Sandbox';
    const b64 = (v: unknown) => Buffer.from(JSON.stringify(v)).toString('base64url');
    const forged = `${b64({ alg: 'ES256' })}.${b64({
      originalTransactionId: '1',
      transactionId: '1',
      productId: 'co.sellio.app.elite.monthly',
      bundleId: 'co.sellio.app',
      environment: 'Sandbox',
      signedDate: Date.now(),
    })}.c2ln`;
    await expect(verifyAppleTransaction(forged)).rejects.toBeInstanceOf(AppleVerificationError);
  });

  it('fails with a configuration error (not a verification error) when env vars are missing', async () => {
    delete process.env.APPLE_IAP_BUNDLE_ID;
    delete process.env.APPLE_IAP_ENVIRONMENT;
    const err = await verifyAppleTransaction('x').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(Error);
    expect(err).not.toBeInstanceOf(AppleVerificationError);
    expect((err as Error).message).toMatch(/APPLE_IAP_/);
  });

  it('requires APPLE_IAP_APP_APPLE_ID in Production', async () => {
    process.env.APPLE_IAP_BUNDLE_ID = 'co.sellio.app';
    process.env.APPLE_IAP_ENVIRONMENT = 'Production';
    delete process.env.APPLE_IAP_APP_APPLE_ID;
    const err = await verifyAppleTransaction('x').catch((e: unknown) => e);
    expect(err).not.toBeInstanceOf(AppleVerificationError);
    expect((err as Error).message).toMatch(/APPLE_IAP_APP_APPLE_ID/);
  });

  it('rejects an unknown environment value', async () => {
    process.env.APPLE_IAP_BUNDLE_ID = 'co.sellio.app';
    process.env.APPLE_IAP_ENVIRONMENT = 'LocalTesting';
    const err = await verifyAppleTransaction('x').catch((e: unknown) => e);
    expect(err).not.toBeInstanceOf(AppleVerificationError);
    expect((err as Error).message).toMatch(/APPLE_IAP_ENVIRONMENT/);
  });
});

describe('verifyAppleNotification', () => {
  it('throws AppleVerificationError for a forged payload', async () => {
    process.env.APPLE_IAP_BUNDLE_ID = 'co.sellio.app';
    process.env.APPLE_IAP_ENVIRONMENT = 'Sandbox';
    await expect(verifyAppleNotification('a.b.c')).rejects.toBeInstanceOf(AppleVerificationError);
  });
});
