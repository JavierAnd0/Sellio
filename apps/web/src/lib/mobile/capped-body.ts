/**
 * Lee el cuerpo de la petición contando bytes y corta en cuanto pasa `maxBytes`,
 * venga o no `Content-Length` (una subida `chunked` no lo trae). Así un cuerpo
 * enorme nunca llega a memoria entero. Devuelve `null` si se pasó del tope.
 */
export async function readBodyCapped(request: Request, maxBytes: number): Promise<Uint8Array | null> {
  const declared = Number(request.headers.get('content-length') ?? '0');
  if (declared > maxBytes) return null;
  if (!request.body) return new Uint8Array(0);

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => {});
      return null;
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

/** Parsea un multipart ya leído (con el tope de arriba) usando el Content-Type original. */
export async function formDataFrom(request: Request, body: Uint8Array): Promise<FormData | null> {
  const contentType = request.headers.get('content-type');
  if (!contentType) return null;
  return new Response(body as BodyInit, { headers: { 'content-type': contentType } }).formData().catch(() => null);
}
