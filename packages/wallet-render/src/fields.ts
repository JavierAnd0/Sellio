import type { WalletCardType } from './design';
import { clampProgress } from './strip';

export interface PassField {
  key: string;
  label: string;
  value: string;
  textAlignment?: 'PKTextAlignmentLeft' | 'PKTextAlignmentCenter' | 'PKTextAlignmentRight' | 'PKTextAlignmentNatural';
}

export interface StoreCardFrontFields {
  headerFields: PassField[];
  primaryFields: PassField[];
  secondaryFields: PassField[];
  auxiliaryFields: PassField[];
}

export interface FieldsInput {
  cardType: WalletCardType;
  points: number;
  pointsForReward: number;
  rewardDescription: string | null;
  customerName: string | null;
}

export const DEFAULT_HOLDER = 'Cliente Sellio';
export const READY_LABEL = '¡PREMIO LISTO!';
export const READY_VALUE = 'Reclámalo en tu próxima visita';
/** Texto bajo el QR (altText del código de barras): "sellos" o "puntos" según la tarjeta. */
export function barcodeAltText(cardType: WalletCardType): string {
  return `Escanea para sumar ${cardType === 'stamps' ? 'sellos' : 'puntos'}`;
}

function unit(cardType: WalletCardType, n: number): string {
  if (cardType === 'stamps') return n === 1 ? 'sello' : 'sellos';
  return n === 1 ? 'punto' : 'puntos';
}

/**
 * Campos del frente del storeCard. En las de sellos el campo principal va
 * vacío: Apple lo pintaría encima de la franja y taparía los sellos. El conteo
 * va en el encabezado (visible aun con el pase apilado en Wallet) y lo que
 * falta, en el campo secundario. En las de puntos no hay franja y el número va
 * grande como campo principal.
 */
export function buildFrontFields(input: FieldsInput): StoreCardFrontFields {
  const { earned, total } = clampProgress(input.points, input.pointsForReward);
  const points = Math.max(0, Math.floor(input.points));
  const remaining = Math.max(0, total - points);
  const reward = input.rewardDescription?.trim() || 'Tu recompensa';
  const holder = input.customerName?.trim() || DEFAULT_HOLDER;

  const progress: PassField =
    remaining === 0
      ? { key: 'remaining', label: READY_LABEL, value: READY_VALUE }
      : {
          key: 'remaining',
          label: 'TE FALTAN',
          value: `${remaining} ${unit(input.cardType, remaining)} para tu premio`,
        };

  const auxiliaryFields: PassField[] = [
    { key: 'reward', label: 'PREMIO', value: reward },
    {
      key: 'holder',
      label: 'TITULAR',
      value: holder,
      textAlignment: 'PKTextAlignmentRight',
    },
  ];

  if (input.cardType === 'stamps') {
    return {
      headerFields: [{ key: 'count', label: 'SELLOS', value: `${earned} / ${total}` }],
      primaryFields: [],
      secondaryFields: [progress],
      auxiliaryFields,
    };
  }
  return {
    headerFields: [],
    primaryFields: [{ key: 'points', label: 'PUNTOS', value: `${points} / ${total}` }],
    secondaryFields: [progress],
    auxiliaryFields,
  };
}
