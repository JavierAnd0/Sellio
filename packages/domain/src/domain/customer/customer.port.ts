import type { Customer } from './customer.entity';

export interface CreateCustomerInput {
  orgId: string;
  phone: string;
  name?: string | null;
  email?: string | null;
}

/** Límites del alta que decide el servidor (números de @sellio/domain/plans). */
export interface EnrollCustomerLimits {
  /** Clientes que puede llegar a tener el negocio tras el alta; null = sin tope. */
  maxCustomers: number | null;
  orgThrottle?: { max: number; windowSeconds: number } | null;
  ipThrottle?: { key: string; max: number; windowSeconds: number } | null;
}

/** Opciones del alta. */
export interface EnrollCustomerOptions {
  /**
   * Tarjeta en la que inscribir al cliente en la misma transacción del alta:
   * nunca queda un cliente creado sin su membresía.
   */
  cardId?: string | null;
  /**
   * false: si el teléfono no es de un cliente, no lo crea y responde
   * 'verify' (hay que pasar el reto anti-bots). Por defecto true.
   */
  allowCreate?: boolean;
}

/** Membresía de la tarjeta pedida (solo si se pasó `cardId`). */
export interface EnrolledMembership {
  id: string;
  slug: string;
  points: number;
}

export type EnrollCustomerResult =
  | { status: 'existing'; customerId: string; customerName: string | null; membership: EnrolledMembership | null }
  | { status: 'created'; customerId: string; customerName: string | null; membership: EnrolledMembership | null }
  | { status: 'cap' }
  | { status: 'throttled' }
  | { status: 'verify' };

/**
 * Resultado de borrar un cliente. 'deleted': no tenía movimientos y se borró.
 * 'anonymized': tenía movimientos en el ledger (append-only); queda sin datos
 * personales y fuera del tope del plan.
 */
export type DeleteCustomerResult = 'deleted' | 'anonymized';

export interface ICustomerRepository {
  findById(id: string): Promise<Customer | null>;
  findByCard(
    cardId: string,
  ): Promise<
    Array<
      Customer & {
        membership: {
          id: string;
          slug: string;
          points: number;
          joinedAt: Date;
          lastActivityAt: Date | null;
        };
      }
    >
  >;
  countByOrg(orgId: string): Promise<number>;
}
