import {
  Environment,
  SignedDataVerifier,
  VerificationException,
  type JWSTransactionDecodedPayload,
} from '@apple/app-store-server-library';

import { APPLE_ROOT_CA_G3_BASE64 } from './apple-root-ca-g3';

export interface AppleTx {
  originalTransactionId: string;
  transactionId: string;
  productId: string;
  appAccountToken: string | null;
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

let cached: { key: string; verifier: SignedDataVerifier } | null = null;

/**
 * Crea (una vez por configuración) el verificador oficial con la raíz G3.
 * Solo se aceptan `Sandbox` o `Production`: los entornos Xcode/LocalTesting de
 * la librería no verifican la firma en absoluto, así que nunca se habilitan.
 * Si falta configuración lanza un Error normal (no AppleVerificationError):
 * es un fallo del servidor, no de la compra.
 */
function getVerifier(): SignedDataVerifier {
  const bundleId = process.env.APPLE_IAP_BUNDLE_ID;
  const envName = process.env.APPLE_IAP_ENVIRONMENT;
  const appAppleIdRaw = process.env.APPLE_IAP_APP_APPLE_ID;

  if (!bundleId) throw new Error('Missing APPLE_IAP_BUNDLE_ID');
  if (envName !== 'Sandbox' && envName !== 'Production') {
    throw new Error('APPLE_IAP_ENVIRONMENT must be "Sandbox" or "Production"');
  }
  const environment = envName === 'Production' ? Environment.PRODUCTION : Environment.SANDBOX;

  let appAppleId: number | undefined;
  if (appAppleIdRaw) {
    appAppleId = Number(appAppleIdRaw);
    if (!Number.isSafeInteger(appAppleId)) throw new Error('APPLE_IAP_APP_APPLE_ID must be a number');
  } else if (environment === Environment.PRODUCTION) {
    throw new Error('Missing APPLE_IAP_APP_APPLE_ID (required in Production)');
  }

  const key = `${bundleId}|${envName}|${appAppleId ?? ''}`;
  if (cached?.key !== key) {
    cached = {
      key,
      verifier: new SignedDataVerifier(
        [Buffer.from(APPLE_ROOT_CA_G3_BASE64, 'base64')],
        true, // enableOnlineChecks: revocación OCSP y vigencia con la fecha actual
        environment,
        bundleId,
        appAppleId,
      ),
    };
  }
  return cached.verifier;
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
  const verifier = getVerifier();
  const decoded = await verifier.verifyAndDecodeTransaction(signedTransaction).catch(wrap);
  return toAppleTx(decoded);
}

/** Verifica un `signedPayload` de App Store Server Notifications V2. */
export async function verifyAppleNotification(signedPayload: string): Promise<AppleNotification> {
  const verifier = getVerifier();
  const decoded = await verifier.verifyAndDecodeNotification(signedPayload).catch(wrap);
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
