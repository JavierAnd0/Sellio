/** Productos StoreKit del grupo "Planes Sellio" → plan de Sellio. Enterprise no se vende en la app. */
export const APPLE_PRODUCT_PLAN: Record<string, 'basic' | 'elite'> = {
  'co.sellio.app.basic.monthly': 'basic',
  'co.sellio.app.elite.monthly': 'elite',
};

export function planForProduct(productId: string): 'basic' | 'elite' | null {
  return Object.prototype.hasOwnProperty.call(APPLE_PRODUCT_PLAN, productId)
    ? APPLE_PRODUCT_PLAN[productId]!
    : null;
}
