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

export type EnrollCustomerResult =
  | { status: 'existing'; customerId: string; customerName: string | null }
  | { status: 'created'; customerId: string; customerName: string | null }
  | { status: 'cap' }
  | { status: 'throttled' };

export interface ICustomerRepository {
  findById(id: string): Promise<Customer | null>;
  findByPhone(orgId: string, phone: string): Promise<Customer | null>;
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
