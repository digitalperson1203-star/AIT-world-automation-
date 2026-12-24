import ClosureActions from '@/components/ClosureActions';
import EditCustomer from './EditCustomer';
import Pager from '@/components/Pager';
import { pageNumber, pageSize } from '@/lib/paging';
import React from 'react';
import Link from 'next/link';
import { prisma } from '@/lib/prisma';
import { requirePageSession } from '@/lib/auth-guard';
import AppIcon from '@/components/AppIcon';

export const revalidate = 0;

export default async function CustomerDetailPage({ params: pendingParams, searchParams }: { searchParams: Promise<{ page?: string }>; params: Promise<{ id: string }> }) {
  const currentPage = pageNumber((await searchParams).page);
  const offset = (currentPage - 1) * pageSize;
  const params = await pendingParams;
  const session = await requirePageSession('company');
  const { id } = params;

  const customer = await prisma.customer.findFirst({
    where: {
      OR: [{ id }, { customerCode: id }],
    },
    include: {
      franchisee: { select: { name: true, city: true } },
      _count: { select: { tickets: true } },
      tickets: {
        skip: offset, take: pageSize,
        include: {
          engineer: { select: { name: true } },
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      },
    },
  });

  if (!customer) {
    return (
      <div className="text-center py-12">
        <h2 className="text-xl font-bold text-red-700">Customer Not Found</h2>
        <p className="text-sm text-text-secondary mt-1">The requested customer profile could not be found.</p>
        <Link href="/company/customers" className="btn-secondary inline-flex mt-4">
          ← Back to Customers
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-border-subtle pb-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-text-secondary mb-1">
            <Link href="/company/customers" className="hover:underline">Customers</Link>
            <span>/</span>
            <span>Profile</span>
          </div>
          <h1 className="text-2xl font-bold text-text-primary tracking-tight">{customer.name}</h1>
          <p className="text-sm text-text-secondary">Franchisee: {customer.franchisee?.name || customer.companyName}
            {customer.franchiseeCode && <> · {customer.franchiseeCode}</>}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 lg:shrink-0">
          {session.id === 'admin' && <EditCustomer key={customer.updatedAt.toISOString()} customer={{
            id: customer.id, name: customer.name, franchiseeCode: customer.franchiseeCode,
            companyName: customer.companyName, mobile: customer.mobile, email: customer.email,
            address: customer.address, updatedAt: customer.updatedAt.toISOString(),
          }} />}
          <Link
            href={`/company/tickets/create?customerId=${customer.id}`}
            className="btn-primary"
          >
            <AppIcon name="add" className="text-base" />
            Create Ticket for Customer
          </Link>
        </div>
      </div>

      {/* Profile Overview Card */}
      <div className="card-container bg-white">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 pb-4 border-b border-border-subtle">
          <div>
            <span className="text-xs font-semibold text-text-secondary uppercase tracking-wider block">
              Permanent Customer ID
            </span>
            <span className="text-3xl font-mono font-extrabold text-primary-container">
              {customer.customerCode}
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            <span className="px-3 py-1 rounded bg-slate-100 text-slate-800 font-bold text-sm">
              Total Service Tickets: {customer._count.tickets}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-4 text-sm">
          <div>
            <span className="text-xs font-semibold text-text-secondary uppercase block">Mobile Number</span>
            <span className="font-medium text-text-primary">{customer.mobile}</span>
          </div>
          <div>
            <span className="text-xs font-semibold text-text-secondary uppercase block">Registered Email</span>
            <span className="font-medium text-text-primary">{customer.email}</span>
          </div>
          <div>
            <span className="text-xs font-semibold text-text-secondary uppercase block">Site Address</span>
            <span className="font-medium text-text-primary">{customer.address || 'N/A'}</span>
          </div>
        </div>
      </div>

      {/* Service History Section */}
      <div className="card-container p-0 overflow-hidden">
        <div className="p-4 border-b border-border-subtle bg-slate-50 flex justify-between items-center">
          <div>
            <h2 className="font-bold text-text-primary text-base uppercase tracking-tight">
              Service History
            </h2>
            <p className="text-xs text-text-secondary">
              All ticket records linked to Customer ID <strong className="font-mono">{customer.customerCode}</strong>
            </p>
          </div>
          <span className="text-xs font-mono font-bold bg-primary-container text-white px-2.5 py-1 rounded">
            {customer.customerCode} → {customer._count.tickets} Tickets
          </span>
        </div>

        <div className="divide-y divide-border-subtle bg-white">
          {customer.tickets.length === 0 ? (
            <div className="p-8 text-center text-slate-500 text-sm">
              No tickets recorded for this customer yet.
            </div>
          ) : (
            customer.tickets.map((t) => {
              let statusLabel = t.status;
              let statusClass = 'bg-slate-100 text-slate-800';

              if (t.status === 'NEW') {
                statusLabel = 'NEW';
                statusClass = 'bg-blue-100 text-blue-800';
              } else if (t.status === 'ASSIGNED' || t.status === 'IN_PROGRESS') {
                statusLabel = t.status.replace('_', ' ');
                statusClass = 'bg-amber-100 text-amber-800';
              } else if (t.status === 'AWAITING_CUSTOMER') {
                statusLabel = 'AWAITING CUSTOMER CONFIRMATION';
                statusClass = 'bg-orange-100 text-orange-900 border border-orange-300 font-bold';
              } else if (t.status === 'CLOSED') {
                statusLabel = 'Closed — Customer Confirmed';
                statusClass = 'bg-emerald-100 text-emerald-800 font-bold';
              } else if (t.status === 'REOPENED') {
                statusLabel = 'Reopened by Customer';
                statusClass = 'bg-red-100 text-red-800 font-bold';
              }

              return (
                <div key={t.id} className="p-4 hover:bg-slate-50 transition-colors flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-3">
                      <span className="font-mono font-bold text-primary-container text-base">
                        {t.ticketNumber}
                      </span>
                      <span className={`px-2.5 py-0.5 rounded text-xs ${statusClass}`}>
                        {statusLabel}
                      </span>
                    </div>
                    <div className="font-bold text-text-primary text-sm">
                      {t.productName} <span className="text-xs text-text-secondary font-mono font-normal">({t.serialNumber})</span>
                    </div>
                    <p className="text-xs text-text-secondary line-clamp-1">{t.problemDescription}</p>
                    <div className="text-xs text-slate-400 flex gap-4 pt-1">
                      <span>Engineer: {t.engineer ? t.engineer.name : 'Unassigned'}</span>
                      <span>Created: {new Date(t.createdAt).toLocaleDateString('en-IN')}</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 self-start md:self-center">
                    <Link
                      href={`/company/tickets/${t.id}`}
                      className="btn-secondary text-xs"
                    >
                      View Ticket
                    </Link>
                    {t.status === 'CLOSED' && (
                      <ClosureActions number={t.ticketNumber} />
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
      <Pager page={currentPage} total={customer._count.tickets} />
    </div>
  );
}
