import * as forge from 'node-forge';
import sharp from 'sharp';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@sellio/db/admin', () => ({ createAdminClient: vi.fn() }));

import {
  buildPassImagesFor,
  buildPassJson,
  getAppleWalletEnv,
  passBundleFiles,
  signPass,
  type PassData,
} from './apple-pass';
import { clearPassImageCaches } from './wallet/images';

const base: PassData = {
  slug: 'm-1',
  points: 7,
  cardName: 'Café',
  pointsForReward: 10,
  rewardDescription: 'Café gratis',
  rewardTiers: [],
  primaryColorHex: '#E8341A',
  design: { cardType: 'stamps', stampIcon: 'coffee', palette: 'coral' },
  orgName: 'Café Sellio',
  orgSlug: 'cafe-sellio',
  logoUrl: null,
  customerName: 'Ana',
  memberNumber: 42,
  campaign: null,
  showSellioBrand: false,
};
const env = {
  passTypeIdentifier: 'pass.com.sellio.test',
  teamIdentifier: 'ABC1234DEF',
};
const SUPABASE = 'https://proj.supabase.co';
const LOGO_URL = `${SUPABASE}/storage/v1/object/public/logos/org.png`;

beforeAll(() => {
  process.env.WALLET_AUTH_SECRET = 'test-secret';
});
beforeEach(() => clearPassImageCaches());

describe('buildPassJson', () => {
  it('puts the latest campaign first on the back with a changeMessage so iOS notifies', () => {
    const json = buildPassJson(
      {
        ...base,
        campaign: {
          title: 'Promo sábado',
          message: '2x1 en cafés',
          sentAt: '2026-11-24T00:00:00Z',
        },
      },
      env,
    );
    expect(json.storeCard.backFields[0]).toEqual({
      key: 'campaign',
      label: 'Promo sábado',
      value: '2x1 en cafés',
      changeMessage: '%@',
    });
  });

  it('lists every reward on the back when the card has more than one', () => {
    const json = buildPassJson(
      {
        ...base,
        design: { cardType: 'points' },
        pointsForReward: 100,
        rewardDescription: 'Un café',
        rewardTiers: [{ points: 150, description: 'Desayuno' }],
      },
      env,
    );
    expect(json.storeCard.backFields[0]).toEqual({
      key: 'rewards',
      label: 'Premios',
      value: '100 puntos: Un café\n150 puntos: Desayuno',
    });
  });

  it('omits the campaign field when nothing was sent', () => {
    const json = buildPassJson(base, env);
    expect(json.storeCard.backFields.map((f) => f.key)).toEqual(['instructions', 'link']);
    expect(json.backgroundColor).toBe('rgb(232, 52, 26)');
  });

  it('shows the business name as logoText and keeps the check-in QR', () => {
    const json = buildPassJson(base, env);
    expect(json.logoText).toBe('Café Sellio');
    expect(json.barcodes[0]?.altText).toBe('Escanea para sumar sellos');
    expect(json.barcodes[0]).toMatchObject({
      format: 'PKBarcodeFormatQR',
      message: expect.stringContaining('/check-in/cafe-sellio'),
    });
  });

  it('keeps the primary field empty on stamp cards so it does not cover the strip', () => {
    const json = buildPassJson(base, env);
    expect(json.storeCard.primaryFields).toEqual([]);
    expect(json.storeCard.headerFields[0]).toMatchObject({ value: '7 / 10' });
    expect(json.storeCard.secondaryFields[0]).toMatchObject({
      label: 'TE FALTAN',
      value: '3 sellos para tu premio',
    });
    expect(json.storeCard.auxiliaryFields.map((f) => f.value)).toEqual(['Café gratis', 'Ana']);
  });

  it('says the reward is ready at 0 missing', () => {
    const json = buildPassJson({ ...base, points: 10 }, env);
    expect(json.storeCard.secondaryFields[0]).toMatchObject({
      label: '¡PREMIO LISTO!',
      value: 'Reclámalo en tu próxima visita',
    });
  });

  it('uses the big primary field on points cards', () => {
    const json = buildPassJson(
      {
        ...base,
        design: { cardType: 'points' },
        points: 70,
        pointsForReward: 100,
      },
      env,
    );
    expect(json.storeCard.primaryFields).toEqual([{ key: 'points', label: 'PUNTOS', value: '70 / 100' }]);
    expect(json.barcodes[0]?.altText).toBe('Escanea para sumar puntos');
  });

  it('uses the palette chosen in the builder for the pass colors', () => {
    const json = buildPassJson({ ...base, design: { palette: 'indigo' } }, env);
    expect(json.backgroundColor).toBe('rgb(91, 63, 232)');
    expect(json.foregroundColor).toBe('rgb(255, 255, 255)');
  });
});

describe('Sellio brand on the back of the pass', () => {
  it('adds "Hecho con Sellio" with the landing URL on the free plan', () => {
    const json = buildPassJson({ ...base, showSellioBrand: true }, env);
    expect(json.storeCard.backFields.at(-1)).toEqual({
      key: 'sellio',
      label: 'Hecho con Sellio',
      value: 'https://sellio.co',
    });
  });

  it('leaves it out on paid plans and during the trial', () => {
    const json = buildPassJson(base, env);
    expect(json.storeCard.backFields.some((f) => f.key === 'sellio')).toBe(false);
  });
});

async function pngSize(buf: Buffer) {
  const m = await sharp(buf).metadata();
  return [m.width, m.height];
}

async function logoPng(width: number, height: number) {
  return sharp({
    create: { width, height, channels: 4, background: '#2266AA' },
  })
    .png()
    .toBuffer();
}

function imageResponse(body: Buffer) {
  return new Response(new Uint8Array(body), {
    headers: { 'content-type': 'image/png' },
  });
}

describe('pass images', () => {
  it('bundles icon, logo and strip at 1x, 2x and 3x', async () => {
    const logo = await logoPng(400, 400);
    const images = await buildPassImagesFor(
      { ...base, logoUrl: LOGO_URL },
      { supabaseUrl: SUPABASE, fetchImpl: async () => imageResponse(logo) },
    );
    const files = passBundleFiles(buildPassJson(base, env), images);
    for (const name of ['icon', 'logo', 'strip']) {
      for (const suffix of ['', '@2x', '@3x']) {
        expect(Object.keys(files), `${name}${suffix}`).toContain(`${name}${suffix}.png`);
      }
    }
    expect(files['pass.json']).toBeDefined();
    expect(await pngSize(files['strip@2x.png']!)).toEqual([750, 246]);
    expect(await pngSize(files['strip@3x.png']!)).toEqual([1125, 369]);
    expect(await pngSize(files['icon@2x.png']!)).toEqual([58, 58]);
    expect(images.hasLogo).toBe(true);
  });

  it('keeps the logo aspect ratio inside the 160×50 pt box', async () => {
    const wide = await logoPng(1000, 250);
    const images = await buildPassImagesFor(
      { ...base, logoUrl: LOGO_URL },
      { supabaseUrl: SUPABASE, fetchImpl: async () => imageResponse(wide) },
    );
    expect(await pngSize(images.files['logo@2x.png']!)).toEqual([320, 80]);
    // Un logo ancho no sirve de ícono cuadrado: queda la S de Sellio.
    expect(await pngSize(images.files['icon.png']!)).toEqual([29, 29]);
  });

  it('falls back to logoText + the Sellio icon when there is no logo', async () => {
    const images = await buildPassImagesFor(base);
    expect(images.hasLogo).toBe(false);
    expect(Object.keys(images.files).sort()).toEqual(
      ['icon.png', 'icon@2x.png', 'icon@3x.png', 'strip.png', 'strip@2x.png', 'strip@3x.png'].sort(),
    );
  });

  it('never breaks on a broken or unreachable logo', async () => {
    const broken = await buildPassImagesFor(
      { ...base, logoUrl: LOGO_URL },
      {
        supabaseUrl: SUPABASE,
        fetchImpl: async () => imageResponse(Buffer.from('not an image')),
      },
    );
    expect(broken.hasLogo).toBe(false);
    clearPassImageCaches();
    const down = await buildPassImagesFor(
      { ...base, logoUrl: LOGO_URL },
      {
        supabaseUrl: SUPABASE,
        fetchImpl: async () => {
          throw new TypeError('fetch failed');
        },
      },
    );
    expect(down.hasLogo).toBe(false);
    expect(down.files['icon.png']).toBeDefined();
  });

  it('does not fetch logos from other hosts', async () => {
    const square = await logoPng(100, 100);
    const fetchImpl = vi.fn(async () => imageResponse(square));
    const images = await buildPassImagesFor(
      {
        ...base,
        logoUrl: 'https://evil.example/storage/v1/object/public/x.png',
      },
      { supabaseUrl: SUPABASE, fetchImpl },
    );
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(images.hasLogo).toBe(false);
  });

  it('has no strip on points cards', async () => {
    const images = await buildPassImagesFor({
      ...base,
      design: { cardType: 'points' },
    });
    expect(Object.keys(images.files).some((n) => n.startsWith('strip'))).toBe(false);
  });

  it('redraws the strip when the stamp count changes', async () => {
    const a = await buildPassImagesFor({ ...base, points: 3 });
    const b = await buildPassImagesFor({ ...base, points: 4 });
    expect(a.files['strip.png']!.equals(b.files['strip.png']!)).toBe(false);
  });
});

/** Certificado autofirmado: basta para que passkit-generator valide y firme (iOS no lo aceptaría). */
function testSigningEnv() {
  const keys = forge.pki.rsa.generateKeyPair(1024);
  const cert = forge.pki.createCertificate();
  cert.publicKey = keys.publicKey;
  cert.serialNumber = '01';
  cert.validity.notBefore = new Date();
  cert.validity.notAfter = new Date(Date.now() + 86_400_000);
  cert.setSubject([{ name: 'commonName', value: 'test' }]);
  cert.setIssuer([{ name: 'commonName', value: 'test' }]);
  cert.sign(keys.privateKey, forge.md.sha256.create());
  const p12 = forge.pkcs12.toPkcs12Asn1(keys.privateKey, [cert], 'pw', {
    algorithm: '3des',
  });
  const pem = forge.pem.encode({
    type: 'CERTIFICATE',
    body: forge.asn1.toDer(forge.pki.certificateToAsn1(cert)).getBytes(),
  });
  return {
    ...env,
    p12Base64: Buffer.from(forge.asn1.toDer(p12).getBytes(), 'binary').toString('base64'),
    wwdrBase64: Buffer.from(pem).toString('base64'),
    p12Passphrase: 'pw',
  };
}

describe('signPass', () => {
  it('produces a .pkpass that passkit-generator accepts, with every image', async () => {
    const images = await buildPassImagesFor(base);
    const pkpass = signPass(buildPassJson(base, env), testSigningEnv(), images);
    // Zip: los nombres de archivo van en claro en el directorio central.
    const names = pkpass.toString('latin1');
    for (const name of ['pass.json', 'manifest.json', 'signature', 'icon@3x.png', 'strip@3x.png']) {
      expect(names).toContain(name);
    }
  }, 20_000);
});

describe('getAppleWalletEnv', () => {
  it('requires WALLET_AUTH_SECRET alongside the certificates', () => {
    const certs = {
      APPLE_PASS_TYPE_IDENTIFIER: 'p',
      APPLE_TEAM_IDENTIFIER: 't',
      APPLE_WWDR_CERTIFICATE: 'w',
      APPLE_PASS_CERTIFICATE: 'c',
    };
    expect(getAppleWalletEnv(certs)).toBeNull();
    expect(getAppleWalletEnv({ ...certs, WALLET_AUTH_SECRET: 's' })?.passTypeIdentifier).toBe('p');
  });
});

describe('member number and badge from the design', () => {
  it('shows them on the pass only when the builder turns them on', () => {
    const off = buildPassJson(base, env);
    expect(off.storeCard.secondaryFields.map((f) => f.key)).toEqual(['remaining']);

    const on = buildPassJson({ ...base, design: { ...base.design, showMemberNum: true, showBadge: true, badgeText: 'Cliente VIP' } }, env);
    expect(on.storeCard.secondaryFields.map((f) => [f.label, f.value])).toContainEqual(['MIEMBRO', 'N.º 42']);
    expect(on.storeCard.auxiliaryFields.find((f) => f.key === 'holder')?.label).toBe('CLIENTE VIP');
  });
});
