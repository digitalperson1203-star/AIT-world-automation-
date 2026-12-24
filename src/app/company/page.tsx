import TicketTable from '@/components/TicketTable';
import React from 'react';
import Link from 'next/link';
import { prisma } from '@/lib/prisma';
import { requirePageSession } from '@/lib/auth-guard';
import AppIcon from '@/components/AppIcon';

export const revalidate = 0;

export default async function CompanyDashboardPage() {
  await requirePageSession('company');
  const [totalCustomers, totals, recentTickets] = await Promise.all([
    prisma.customer.count(),
    prisma.ticket.groupBy({ by: ['status'], _count: true }),
    prisma.ticket.findMany({
      select: {
        id: true, ticketNumber: true, productName: true, status: true, createdAt: true,
        customer: { select: { companyName: true, customerCode: true } },
        engineer: { select: { name: true } },
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 10,
    }),
  ]);
  const counts = new Map(totals.map(row => [row.status, row._count]));
  const openTickets = ['NEW', 'ASSIGNED', 'IN_PROGRESS', 'REOPENED']
    .reduce((sum, status) => sum + (counts.get(status) ?? 0), 0);
  const awaitingCustomer = counts.get('AWAITING_CUSTOMER') ?? 0;
  const closedTickets = counts.get('CLOSED') ?? 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight">Service overview</h1>
        <Link href="/company/tickets/create" className="btn-primary">
          <AppIcon name="add" className="text-base" /> Create Ticket
        </Link>
      </div>

      <dl className="grid grid-cols-2 sm:grid-cols-4 gap-px overflow-hidden rounded-lg border border-border-subtle bg-border-subtle">
        {[
          { label: 'Open tickets', count: openTickets },
          { label: 'Awaiting customer', count: awaitingCustomer, href: '/company/tickets?status=AWAITING_CUSTOMER' },
          { label: 'Closed tickets', count: closedTickets, href: '/company/tickets?status=CLOSED' },
          { label: 'Customers', count: totalCustomers, href: '/company/customers' },
        ].map(({ label, count, href }) => (
          <div key={label} className="relative bg-white p-3 sm:p-5">
            <dt className="text-xs sm:text-sm font-medium text-text-secondary">
              {href ? <Link className="after:absolute after:inset-0 hover:text-primary-container" href={href}>{label}</Link> : label}
            </dt>
            <dd className="mt-1 text-2xl sm:text-3xl font-semibold tabular-nums">{count}</dd>
          </div>
        ))}
      </dl>
      <div className="card-container p-0 overflow-hidden">
        <div className="p-4 border-b border-border-subtle flex justify-between items-center">
          <h2 className="font-bold text-text-primary text-base">Recent tickets</h2>
          <Link href="/company/tickets" className="text-xs font-semibold text-primary-container hover:underline">
            View all →
          </Link>
        </div>

        <TicketTable tickets={recentTickets} empty="No service tickets yet." />
      </div>
    </div>
  );
}
