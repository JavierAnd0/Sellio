import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { ChevronLeft } from 'lucide-react';

import { createClient } from '@sellio/db/server';
import {
  SupabaseCardRepository,
  SupabaseCustomerRepository,
  SupabaseOrganizationRepository,
} from '@sellio/db/repositories';

import { CustomerTable } from '@/components/cards/customer-table';
import { ImportCustomersModal } from '@/components/customers/import-customers-modal';
import { CustomerCapBanner } from '@/components/dashboard/customer-cap-banner';
import { PLAN_CUSTOMER_LIMIT } from '@/lib/plans';

export const metadata: Metadata = { title: 'Clientes de tarjeta' };

interface CustomersPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ q?: string | string[] }>;
}

export default async function CardCustomersPage({ params, searchParams }: CustomersPageProps) {
  const { id } = await params;
  const { q } = await searchParams;
  const initialSearch = (Array.isArray(q) ? q[0] : q)?.slice(0, 100) ?? '';

  const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!UUID_REGEX.test(id)) {
    notFound();
  }

  const db = await createClient();
  const {
    data: { user },
  } = await db.auth.getUser();

  if (!user) redirect('/login');

  const [member, card] = await Promise.all([
    new SupabaseOrganizationRepository().findForMember(user.id),
    new SupabaseCardRepository().findById(id),
  ]);

  if (!member) redirect('/app/dashboard');
  const { org, role } = member;
  // Importar y borrar clientes: dueño o admin (el cajero solo suma y canjea).
  const canImport = role === 'owner' || role === 'admin';
  if (!card || card.orgId !== org.id) notFound();

  const customerRepo = new SupabaseCustomerRepository();
  // El tope del plan cuenta los clientes del negocio (todas sus tarjetas), no los de esta tarjeta.
  const [customers, orgCustomers] = await Promise.all([customerRepo.findByCard(id), customerRepo.countByOrg(org.id)]);
  const maxCustomers = PLAN_CUSTOMER_LIMIT[org.plan];

  return (
    <div className="flex flex-col gap-6 sm:gap-8 pb-12 w-full max-w-6xl mx-auto">
      {/* Header */}
      <div>
        {role === 'cashier' ? (
          <p className="mb-4 text-xs font-semibold text-muted">{card.name}</p>
        ) : (
        <Link
          href={`/app/cards/${id}`}
          className="mb-4 inline-flex items-center gap-1.5 text-xs font-semibold text-muted transition-colors hover:text-fg"
        >
          <ChevronLeft size={14} strokeWidth={3} />
          {card.name}
        </Link>
        )}
        <div className="flex items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-extrabold tracking-tight text-fg sm:text-4xl">
              Clientes
            </h1>
            <p className="mt-1 text-sm text-muted font-medium">
              {maxCustomers
                ? `${orgCustomers.toLocaleString('es-CO')} de ${maxCustomers.toLocaleString('es-CO')} clientes de tu plan`
                : `${customers.length.toLocaleString('es-CO')} ${customers.length === 1 ? 'cliente' : 'clientes'}`}
            </p>
          </div>
          {canImport && <ImportCustomersModal cardId={id} />}
        </div>
      </div>

      {role !== 'cashier' && <CustomerCapBanner plan={org.plan} count={orgCustomers} />}

      <CustomerTable
        customers={customers}
        pointsPerCheckin={card.pointsPerCheckin}
        pointsForReward={card.pointsForReward}
        rewardDescription={card.rewardDescription}
        rewardTiers={card.rewardTiers}
        cardType={card.design.cardType === 'points' ? 'points' : 'stamps'}
        initialSearch={initialSearch}
        canDelete={canImport}
      />
    </div>
  );
}
