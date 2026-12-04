import {
  normalizePhone,
  type CreateCustomerInput,
  type Customer,
  type EnrollCustomerLimits,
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
      .maybeSingle();

    if (error) throw new Error(error.message);
    if (!data) return null;

    return customerRowToEntity(data);
  }

  /**
   * Busca por teléfono normalizado (o tal cual, para filas viejas que el
   * backfill no pudo normalizar sin chocar con otra). Para dar de alta usa
   * `enroll`, que compara `normalize_phone(phone)` en SQL.
   */
  async findByPhone(orgId: string, phone: string): Promise<Customer | null> {
    const db = await createClient();

    const { data, error } = await db
      .from('customers')
      .select()
      .eq('org_id', orgId)
      .in('phone', Array.from(new Set([normalizePhone(phone), phone.trim()])))
      .order('created_at', { ascending: true })
      .limit(1)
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
      .select('*, customers(*)')
      .eq('card_id', cardId)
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
      .eq('org_id', orgId);

    if (error) throw new Error(error.message);
    return count ?? 0;
  }

  /**
   * Crea el cliente (o encuentra el que ya existe con ese teléfono) con la RPC
   * `enroll_customer`, que serializa las altas del negocio y aplica el tope y
   * los frenos solo a clientes nuevos. Solo funciona con el cliente de
   * servicio (`createAdminClient`): los miembros ya no insertan por PostgREST.
   * Quien llama ya comprobó que el usuario puede dar de alta en `orgId`.
   */
  async enroll(
    input: CreateCustomerInput,
    limits: EnrollCustomerLimits,
    admin: SupabaseClient<Database>,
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
    });
    if (error) throw new Error(error.message);
    const row = data?.[0];
    if (!row) throw new Error('enroll_customer returned no row');
    if (row.status === 'cap' || row.status === 'throttled') return { status: row.status };
    if (!row.customer_id) throw new Error('enroll_customer returned no customer');
    return { status: row.status, customerId: row.customer_id, customerName: row.customer_name };
  }
}
