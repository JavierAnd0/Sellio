import {
  type CreateCustomerInput,
  type Customer,
  type DeleteCustomerResult,
  type EnrollCustomerLimits,
  type EnrollCustomerOptions,
  type EnrollCustomerResult,
  type ICustomerRepository,
} from '@sellio/domain';
import type { SupabaseClient } from '@supabase/supabase-js';

import { createClient } from '../server';
import type { Database, Tables } from '../types';

type CustomerRow = Tables<'customers'>;

export function customerRowToEntity(row: CustomerRow): Customer {
  return {
    id: row.id,
    orgId: row.org_id,
    phone: row.phone,
    name: row.name,
    email: row.email,
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
  };
}

export class SupabaseCustomerRepository implements ICustomerRepository {
  async findById(id: string): Promise<Customer | null> {
    const db = await createClient();

    const { data, error } = await db
      .from('customers')
      .select()
      .eq('id', id)
      .is('deleted_at', null)
      .maybeSingle();

    if (error) throw new Error(error.message);
    if (!data) return null;

    return customerRowToEntity(data);
  }

  async findByCard(
    cardId: string,
  ): Promise<
    Array<
      Customer & {
        membership: {
          id: string;
          slug: string;
          points: number;
          memberNumber: number;
          joinedAt: Date;
          lastActivityAt: Date | null;
        };
      }
    >
  > {
    const db = await createClient();

    const { data, error } = await db
      .from('memberships')
      // !inner: las membresías de clientes borrados (anonimizados) no salen.
      .select('*, customers!inner(*)')
      .eq('card_id', cardId)
      .is('customers.deleted_at', null)
      .order('joined_at', { ascending: false });

    if (error) throw new Error(error.message);

    return (data ?? []).map((row) => {
      const customer = row.customers as CustomerRow;
      return {
        ...customerRowToEntity(customer),
        membership: {
          id: row.id,
          slug: row.slug,
          points: row.points,
          memberNumber: row.member_number,
          joinedAt: new Date(row.joined_at),
          lastActivityAt: row.last_activity_at ? new Date(row.last_activity_at) : null,
        },
      };
    });
  }

  async countByOrg(orgId: string): Promise<number> {
    const db = await createClient();

    const { count, error } = await db
      .from('customers')
      .select('*', { count: 'exact', head: true })
      .eq('org_id', orgId)
      .is('deleted_at', null);

    if (error) throw new Error(error.message);
    return count ?? 0;
  }

  /**
   * Crea el cliente (o encuentra el que ya existe con ese teléfono) con la RPC
   * `enroll_customer`, que serializa las altas del negocio y aplica el tope y
   * los frenos solo a clientes nuevos. Solo funciona con el cliente de
   * servicio (`createAdminClient`): los miembros ya no insertan por PostgREST.
   * Quien llama ya comprobó que el usuario puede dar de alta en `orgId`.
   * Con `options.cardId`, la membresía de esa tarjeta se crea en la misma
   * transacción: o quedan las dos cosas, o ninguna.
   */
  async enroll(
    input: CreateCustomerInput,
    limits: EnrollCustomerLimits,
    admin: SupabaseClient<Database>,
    options: EnrollCustomerOptions = {},
  ): Promise<EnrollCustomerResult> {
    const { data, error } = await admin.rpc('enroll_customer', {
      p_org_id: input.orgId,
      p_phone: input.phone,
      p_name: input.name ?? null,
      p_max_customers: limits.maxCustomers,
      p_org_throttle_max: limits.orgThrottle?.max ?? null,
      p_org_throttle_seconds: limits.orgThrottle?.windowSeconds ?? null,
      p_ip_key: limits.ipThrottle?.key ?? null,
      p_ip_throttle_max: limits.ipThrottle?.max ?? null,
      p_ip_throttle_seconds: limits.ipThrottle?.windowSeconds ?? null,
      p_card_id: options.cardId ?? null,
      p_allow_create: options.allowCreate ?? true,
    });
    if (error) throw new Error(error.message);
    const row = data?.[0];
    if (!row) throw new Error('enroll_customer returned no row');
    if (row.status === 'cap' || row.status === 'throttled' || row.status === 'verify') return { status: row.status };
    if (!row.customer_id) throw new Error('enroll_customer returned no customer');
    const membership =
      row.membership_id && row.membership_slug
        ? { id: row.membership_id, slug: row.membership_slug, points: row.membership_points ?? 0 }
        : null;
    if (options.cardId && !membership) throw new Error('enroll_customer returned no membership');
    return { status: row.status, customerId: row.customer_id, customerName: row.customer_name, membership };
  }

  /**
   * Borra un cliente con la RPC `delete_customer`, que exige dueño o admin del
   * negocio (con la sesión de `db`). Sin movimientos se borra; con movimientos
   * se anonimiza para no romper el ledger. En ambos casos libera su cupo.
   */
  async delete(customerId: string, db: SupabaseClient<Database>): Promise<DeleteCustomerResult> {
    const { data, error } = await db.rpc('delete_customer', { p_customer_id: customerId });
    if (error) throw new Error(error.message);
    if (data !== 'deleted' && data !== 'anonymized') throw new Error('delete_customer returned no result');
    return data;
  }
}
