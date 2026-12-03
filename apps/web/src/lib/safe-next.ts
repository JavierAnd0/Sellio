/**
 * Valida el destino tras iniciar sesión (`?next=`). Solo rutas internas del
 * panel (`/app/...`): nada de URLs absolutas, `//host`, barras invertidas ni
 * caracteres de control, para que el parámetro no sirva de redirección abierta.
 */
export function safeNextPath(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > 512) return null;
  if (!/^\/app(?:[/?#]|$)/.test(value)) return null;
  if (value.includes('//') || value.includes('\\') || /[\u0000-\u001f]/.test(value)) return null;
  return value;
}
