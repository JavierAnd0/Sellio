import {
  Environment,
  SignedDataVerifier,
  VerificationException,
  VerificationStatus,
  type JWSTransactionDecodedPayload,
} from '@apple/app-store-server-library';

import { APPLE_ROOT_CA_G3_BASE64 } from './apple-root-ca-g3';

export interface AppleTx {
  originalTransactionId: string;
  transactionId: string;
  productId: string;
  appAccountToken: string | null;
  purchaseDate: Date | null;
  expiresDate: Date | null;
  revocationDate: Date | null;
  environment: 'Sandbox' | 'Production';
}

export interface AppleNotification {
  notificationUUID: string;
  type: string;
  subtype: string | null;
  transaction: AppleTx | null;
}

/** La firma o el contenido no se pudieron validar con la raíz de Apple. */
export class AppleVerificationError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'AppleVerificationError';
  }
}

interface AppleConfig {
  bundleId: string;
  environment: 'Sandbox' | 'Production';
  appAppleId: number | undefined;
  allowSandboxInProduction: boolean;
}

const verifiers = new Map<string, SignedDataVerifier>();

/**
 * Lee la configuración. Solo se aceptan `Sandbox` o `Production`: los entornos
 * Xcode/LocalTesting de la librería no verifican la firma en absoluto, así que
 * nunca se usan. Si falta configuración lanza un Error normal (no
 * AppleVerificationError): es un fallo del servidor, no de la compra.
 */
function readConfig(): AppleConfig {
  const bundleId = process.env.APPLE_IAP_BUNDLE_ID;
  const environment = process.env.APPLE_IAP_ENVIRONMENT;
  const appAppleIdRaw = process.env.APPLE_IAP_APP_APPLE_ID;

  if (!bundleId) throw new Error('Missing APPLE_IAP_BUNDLE_ID');
  if (environment !== 'Sandbox' && environment !== 'Production') {
    throw new Error('APPLE_IAP_ENVIRONMENT must be "Sandbox" or "Production"');
  }
  let appAppleId: number | undefined;
  if (appAppleIdRaw) {
    appAppleId = Number(appAppleIdRaw);
    if (!Number.isSafeInteger(appAppleId)) throw new Error('APPLE_IAP_APP_APPLE_ID must be a number');
  } else if (environment === 'Production') {
    throw new Error('Missing APPLE_IAP_APP_APPLE_ID (required in Production)');
  }
  return { bundleId, environment, appAppleId, allowSandboxInProduction: readAllowSandboxInProduction() };
}

/**
 * Interruptor del respaldo Production → Sandbox. Sin definir vale `true`: App Review
 * y TestFlight compran en Sandbox contra producción y sin él no podrían comprar.
 * Solo `false` (o `0`) lo apaga; entonces una compra firmada para Sandbox en
 * producción se rechaza como inválida.
 */
function readAllowSandboxInProduction(): boolean {
  const raw = process.env.APPLE_IAP_ALLOW_SANDBOX_IN_PROD?.trim().toLowerCase();
  return !(raw === 'false' || raw === '0');
}

/** Verificador oficial con la raíz G3, uno por (bundle, entorno, app id). */
function verifierFor(config: AppleConfig, environment: 'Sandbox' | 'Production'): SignedDataVerifier {
  const key = `${config.bundleId}|${environment}|${config.appAppleId ?? ''}`;
  let verifier = verifiers.get(key);
  if (!verifier) {
    verifier = new SignedDataVerifier(
      [Buffer.from(APPLE_ROOT_CA_G3_BASE64, 'base64')],
      true, // enableOnlineChecks: revocación OCSP y vigencia con la fecha actual
      environment === 'Production' ? Environment.PRODUCTION : Environment.SANDBOX,
      config.bundleId,
      config.appAppleId,
    );
    verifiers.set(key, verifier);
  }
  return verifier;
}

function isStatus(err: unknown, status: VerificationStatus): boolean {
  return err instanceof VerificationException && err.status === status;
}

/** Entorno que dice (sin verificar) el payload de una notificación; solo sirve para elegir verificador. */
function claimedNotificationEnvironment(signedPayload: string): string | null {
  try {
    const payload = JSON.parse(Buffer.from(signedPayload.split('.')[1] ?? '', 'base64url').toString('utf8')) as {
      data?: { environment?: unknown };
    };
    return typeof payload.data?.environment === 'string' ? payload.data.environment : null;
  } catch {
    return null;
  }
}

/**
 * Con APPLE_IAP_ENVIRONMENT=Production verifica primero en Production y, solo si
 * Apple la firmó para Sandbox (App Review y TestFlight compran en Sandbox contra el
 * servidor de producción), la verifica completa otra vez con un verificador de
 * Sandbox. En Sandbox nunca hay segundo intento, y con
 * APPLE_IAP_ALLOW_SANDBOX_IN_PROD=false tampoco en Production.
 */
async function withSandboxFallback<T>(
  what: string,
  run: (verifier: SignedDataVerifier) => Promise<T>,
  isSandboxMismatch: (err: unknown) => boolean,
): Promise<T> {
  const config = readConfig();
  try {
    return await run(verifierFor(config, config.environment));
  } catch (err) {
    if (config.environment !== 'Production' || !config.allowSandboxInProduction || !isSandboxMismatch(err)) {
      return wrap(err);
    }
  }
  const result = await run(verifierFor(config, 'Sandbox')).catch(wrap);
  console.warn(`[apple-verify] Accepted a Sandbox ${what} on the Production server`, {
    bundleId: config.bundleId,
  });
  return result;
}

function toAppleTx(decoded: JWSTransactionDecodedPayload): AppleTx {
  const { originalTransactionId, transactionId, productId, environment } = decoded;
  if (!originalTransactionId || !transactionId || !productId) {
    throw new AppleVerificationError('Apple transaction is missing identifiers');
  }
  if (environment !== 'Sandbox' && environment !== 'Production') {
    throw new AppleVerificationError(`Unexpected Apple environment: ${String(environment)}`);
  }
  return {
    originalTransactionId,
    transactionId,
    productId,
    appAccountToken: decoded.appAccountToken ? decoded.appAccountToken.toLowerCase() : null,
    purchaseDate: typeof decoded.purchaseDate === 'number' ? new Date(decoded.purchaseDate) : null,
    expiresDate: typeof decoded.expiresDate === 'number' ? new Date(decoded.expiresDate) : null,
    revocationDate: typeof decoded.revocationDate === 'number' ? new Date(decoded.revocationDate) : null,
    environment,
  };
}

function wrap(err: unknown): never {
  if (err instanceof VerificationException) {
    throw new AppleVerificationError(`Apple signature rejected (status ${err.status})`, { cause: err });
  }
  throw err;
}

/** Verifica un `signedTransaction` (JWS) que manda el iPhone o una notificación. */
export async function verifyAppleTransaction(signedTransaction: string): Promise<AppleTx> {
  const decoded = await withSandboxFallback(
    'transaction',
    (verifier) => verifier.verifyAndDecodeTransaction(signedTransaction),
    (err) => isStatus(err, VerificationStatus.INVALID_ENVIRONMENT),
  );
  return toAppleTx(decoded);
}

/** Verifica un `signedPayload` de App Store Server Notifications V2. */
export async function verifyAppleNotification(signedPayload: string): Promise<AppleNotification> {
  const decoded = await withSandboxFallback(
    'notification',
    (verifier) => verifier.verifyAndDecodeNotification(signedPayload),
    // Las notificaciones de Sandbox no traen appAppleId, así que en Production fallan
    // como INVALID_APP_IDENTIFIER antes de llegar al chequeo de entorno. Solo se
    // reintenta si el payload dice ser de Sandbox; el verificador de Sandbox vuelve
    // a validar firma, bundle y entorno.
    (err) =>
      isStatus(err, VerificationStatus.INVALID_ENVIRONMENT) ||
      (isStatus(err, VerificationStatus.INVALID_APP_IDENTIFIER) &&
        claimedNotificationEnvironment(signedPayload) === 'Sandbox'),
  );
  if (!decoded.notificationUUID || !decoded.notificationType) {
    throw new AppleVerificationError('Apple notification is missing its id or type');
  }
  const signedTx = decoded.data?.signedTransactionInfo;
  const transaction = signedTx ? await verifyAppleTransaction(signedTx) : null;
  return {
    notificationUUID: decoded.notificationUUID,
    type: String(decoded.notificationType),
    subtype: decoded.subtype ? String(decoded.subtype) : null,
    transaction,
  };
}
