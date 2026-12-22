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
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border-subtle pb-4">
        <div>
          <h1 className="text-2xl font-bold text-text-primary tracking-tight">Company Dashboard</h1>
          <p className="text-sm text-text-secondary">AIT WORLD AUTOMATION customer service portal operational overview and ticket dispatch</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Link href="/company/customers" className="btn-secondary">
            <AppIcon name="people" className="text-base" />
            Manage Customers
          </Link>
          <Link href="/company/tickets/create" className="btn-primary">
            <AppIcon name="add" className="text-base" />
            Create Ticket
          </Link>
        </div>
      </div>

      {/* Metric Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="card-container flex items-center justify-between">
          <div>
            <div className="text-xs font-semibold text-text-secondary uppercase tracking-wider">Total Customers</div>
            <div className="text-3xl font-extrabold text-text-primary mt-1">{totalCustomers}</div>
          </div>
          <div className="w-10 h-10 rounded-full bg-slate-100 text-slate-700 flex items-center justify-center">
            <AppIcon name="badge" className="text-xl" />
          </div>
        </div>

        <div className="card-container flex items-center justify-between">
          <div>
            <div className="text-xs font-semibold text-text-secondary uppercase tracking-wider">Open Tickets</div>
            <div className="text-3xl font-extrabold text-blue-700 mt-1">{openTickets}</div>
          </div>
          <div className="w-10 h-10 rounded-full bg-blue-50 text-blue-700 flex items-center justify-center">
            <AppIcon name="confirmation_number" className="text-xl" />
          </div>
        </div>

        <div className="card-container flex items-center justify-between border-amber-300 bg-amber-50/30">
          <div>
            <div className="text-xs font-semibold text-amber-800 uppercase tracking-wider">Awaiting Customer</div>
            <div className="text-3xl font-extrabold text-amber-700 mt-1">{awaitingCustomer}</div>
          </div>
          <div className="w-10 h-10 rounded-full bg-amber-100 text-amber-800 flex items-center justify-center">
            <AppIcon name="hourglass_top" className="text-xl" />
          </div>
        </div>

        <div className="card-container flex items-center justify-between">
          <div>
            <div className="text-xs font-semibold text-text-secondary uppercase tracking-wider">Closed Tickets</div>
            <div className="text-3xl font-extrabold text-emerald-700 mt-1">{closedTickets}</div>
          </div>
          <div className="w-10 h-10 rounded-full bg-emerald-50 text-emerald-700 flex items-center justify-center">
            <AppIcon name="check_circle" className="text-xl" />
          </div>
        </div>
      </div>

      {/* Recent Tickets Table */}
      <div className="card-container p-0 overflow-hidden">
        <div className="p-4 border-b border-border-subtle flex justify-between items-center bg-slate-50">
          <h2 className="font-bold text-text-primary text-base">Recent Service Tickets</h2>
          <Link href="/company/tickets" className="text-xs font-semibold text-primary-container hover:underline">
            View All Tickets →
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[54rem] text-left text-sm text-text-primary">
            <thead className="bg-slate-100 text-xs font-bold uppercase text-text-secondary border-b border-border-subtle">
              <tr>
                <th className="py-3 px-4">Ticket ID</th>
                <th className="py-3 px-4">Customer</th>
                <th className="py-3 px-4">Product</th>
                <th className="py-3 px-4">Engineer</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Created Date</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle bg-white">
              {recentTickets.map((t) => {
                let statusBadge = (
                  <span className="px-2.5 py-1 rounded text-xs font-bold bg-slate-100 text-slate-700">
                    {t.status}
                  </span>
                );

                if (t.status === 'NEW') {
                  statusBadge = <span className="px-2.5 py-1 rounded text-xs font-bold bg-blue-100 text-blue-800">NEW</span>;
                } else if (t.status === 'ASSIGNED' || t.status === 'IN_PROGRESS') {
                  statusBadge = <span className="px-2.5 py-1 rounded text-xs font-bold bg-amber-100 text-amber-800">{t.status.replace('_', ' ')}</span>;
                } else if (t.status === 'AWAITING_CUSTOMER') {
                  statusBadge = <span className="px-2.5 py-1 rounded text-xs font-bold bg-orange-100 text-orange-900 border border-orange-300">AWAITING CUSTOMER</span>;
                } else if (t.status === 'CLOSED') {
                  statusBadge = <span className="px-2.5 py-1 rounded text-xs font-bold bg-emerald-100 text-emerald-800">CLOSED</span>;
                } else if (t.status === 'REOPENED') {
                  statusBadge = <span className="px-2.5 py-1 rounded text-xs font-bold bg-red-100 text-red-800">REOPENED</span>;
                }

                return (
                  <tr key={t.id} className="hover:bg-slate-50 transition-colors">
                    <td className="py-3.5 px-4 font-mono font-bold text-primary-container">
                      <Link href={`/company/tickets/${t.id}`} className="hover:underline">
                        {t.ticketNumber}
                      </Link>
                    </td>
                    <td className="py-3.5 px-4 font-medium">
                      <div>{t.customer.companyName}</div>
                      <div className="text-xs text-text-secondary font-mono">{t.customer.customerCode}</div>
                    </td>
                    <td className="py-3.5 px-4">{t.productName}</td>
                    <td className="py-3.5 px-4 text-text-secondary">
                      {t.engineer ? t.engineer.name : <span className="italic text-slate-400">Unassigned</span>}
                    </td>
                    <td className="py-3.5 px-4">{statusBadge}</td>
                    <td className="py-3.5 px-4 text-text-secondary text-xs">
                      {new Date(t.createdAt).toLocaleDateString('en-IN')}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <Link
                        href={`/company/tickets/${t.id}`}
                        className="text-xs font-semibold text-primary-container hover:underline inline-flex items-center gap-1"
                      >
                        View Ticket
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
