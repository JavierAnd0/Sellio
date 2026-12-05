import { cashierResponse } from '@/lib/cards/mobile-cards';
import { STAMP_IMAGE_MAX_BYTES, uploadStampImage } from '@/lib/cards/stamp-image';
import { getMobileContext } from '@/lib/mobile/context';
import { mobileError, mobileJson } from '@/lib/mobile/http';

const STATUS = { locked_option: 403, invalid_input: 422, server_error: 500 } as const;

/**
 * Sello propio (Elite): multipart con el campo `image` (PNG, JPEG o WebP, máx.
 * 1 MB). Devuelve `{ url }`; la app guarda `stampIcon: 'custom'` y
 * `customStampUrl: url` en el diseño.
 */
export async function POST(request: Request) {
  try {
    const result = await getMobileContext(request);
    if (!result.ok) return result.response;
    const { ctx } = result;

    const denied = cashierResponse(ctx);
    if (denied) return denied;

    // Antes de leer el cuerpo: un archivo que no cabe no se descarga.
    const declared = Number(request.headers.get('content-length') ?? '0');
    if (declared > STAMP_IMAGE_MAX_BYTES + 64 * 1024) {
      return mobileError('invalid_input', 'La imagen pesa más de 1 MB. Elige una más liviana.', 422, 'image');
    }

    const form = await request.formData().catch(() => null);
    const file = form?.get('image');
    if (!file || typeof file === 'string') {
      return mobileError('invalid_input', 'Elige una imagen.', 422, 'image');
    }

    const uploaded = await uploadStampImage(ctx.db, ctx.org, new Uint8Array(await file.arrayBuffer()));
    if (!uploaded.ok) return mobileError(uploaded.code, uploaded.error, STATUS[uploaded.code], uploaded.field);
    return mobileJson({ url: uploaded.url }, 201);
  } catch (err) {
    console.error('[mobile POST /cards/stamp-image]', err);
    return mobileError('server_error', 'No pudimos subir la imagen. Intenta de nuevo.', 500);
  }
}
