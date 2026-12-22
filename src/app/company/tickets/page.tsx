import React from 'react';
import Link from 'next/link';
import { prisma } from '@/lib/prisma';
import { requirePageSession } from '@/lib/auth-guard';
import { ticketStatusSchema } from '@/lib/validations';
import AppIcon from '@/components/AppIcon';

export const revalidate = 0;

const PAGE_SIZE = 50;

export default async function CompanyTicketsPage({ searchParams: pendingParams }: { searchParams: Promise<{ status?: string; query?: string; page?: string }> }) {
  const searchParams = await pendingParams;
  await requirePageSession('company');
  const parsedStatus = searchParams.status ? ticketStatusSchema.safeParse(searchParams.status) : null;
  const statusFilter = parsedStatus?.success ? parsedStatus.data : undefined;
  const query = typeof searchParams.query === 'string' ? searchParams.query.trim() : '';
  const requestedPage = Number(searchParams.page);
  const page = Number.isInteger(requestedPage) && requestedPage > 0 && requestedPage <= 1000000 ? requestedPage : 1;
  function pageUrl(nextPage: number) {
    const filters = new URLSearchParams({ page: String(nextPage) });
    if (query) filters.set('query', query);
    if (statusFilter) filters.set('status', statusFilter);
    return '/company/tickets?' + filters.toString();
  }

  const where: any = {};
  if (statusFilter) where.status = statusFilter;
  if (query) {
    where.OR = [
      { ticketNumber: { contains: query } },
      { productName: { contains: query } },
      { serialNumber: { contains: query } },
      { problemDescription: { contains: query } },
      { customer: { companyName: { contains: query } } },
      { customer: { customerCode: { contains: query } } },
    ];
  }

  const rows = await prisma.ticket.findMany({
    where,
    select: {
      id: true, ticketNumber: true, status: true, productName: true, serialNumber: true, createdAt: true,
      customer: { select: { customerCode: true, companyName: true } },
      engineer: { select: { name: true } },
    },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    skip: (page - 1) * PAGE_SIZE,
    take: PAGE_SIZE + 1,
  });
  const hasNext = rows.length > PAGE_SIZE;
  const tickets = rows.slice(0, PAGE_SIZE);

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border-subtle pb-4">
        <div>
          <h1 className="text-2xl font-bold text-text-primary tracking-tight">All Service Tickets</h1>
          <p className="text-sm text-text-secondary">Complete operational log of service requests and assignments</p>
        </div>
        <Link href="/company/tickets/create" className="btn-primary">
          <AppIcon name="add" className="text-base" />
          Create New Ticket
        </Link>
      </div>

      {/* Filter & Search Controls */}
      <div className="card-container p-4 bg-white space-y-3">
        <form method="GET" className="flex flex-col sm:flex-row gap-3">
          <div className="flex-1 relative">
            <AppIcon name="search" className="absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              name="query"
              defaultValue={query || ''}
              placeholder="Search by Ticket ID, Customer ID, Product, Serial No..."
              className="w-full pl-10 pr-4 py-2 border border-border-subtle rounded-md text-sm focus:outline-none focus:border-primary-container"
            />
          </div>
          <select
            name="status"
            defaultValue={statusFilter || ''}
            className="py-2 px-3 border border-border-subtle rounded-md text-sm focus:outline-none focus:border-primary-container bg-white"
          >
            <option value="">All Statuses</option>
            <option value="NEW">NEW</option>
            <option value="ASSIGNED">ASSIGNED</option>
            <option value="IN_PROGRESS">IN PROGRESS</option>
            <option value="AWAITING_CUSTOMER">AWAITING CUSTOMER</option>
            <option value="CLOSED">CLOSED</option>
            <option value="REOPENED">REOPENED</option>
          </select>
          <button type="submit" className="btn-secondary text-xs">
            Apply Filters
          </button>
        </form>

        {/* Quick Filter Badges */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-border-subtle text-xs">
          <span className="text-text-secondary font-medium">Quick Filter:</span>
          <Link
            href="/company/tickets"
            className={`px-2.5 py-1 rounded font-medium ${!statusFilter ? 'bg-primary-container text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}`}
          >
            All Tickets
          </Link>
          <Link
            href="/company/tickets?status=AWAITING_CUSTOMER"
            className={`px-2.5 py-1 rounded font-medium ${statusFilter === 'AWAITING_CUSTOMER' ? 'bg-orange-600 text-white' : 'bg-orange-50 text-orange-800 border border-orange-200 hover:bg-orange-100'}`}
          >
            Awaiting Customer
          </Link>
          <Link
            href="/company/tickets?status=CLOSED"
            className={`px-2.5 py-1 rounded font-medium ${statusFilter === 'CLOSED' ? 'bg-emerald-600 text-white' : 'bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100'}`}
          >
            Closed
          </Link>
          <Link
            href="/company/tickets?status=REOPENED"
            className={`px-2.5 py-1 rounded font-medium ${statusFilter === 'REOPENED' ? 'bg-red-600 text-white' : 'bg-red-50 text-red-800 border border-red-200 hover:bg-red-100'}`}
          >
            Reopened
          </Link>
        </div>
      </div>

      {/* Tickets Table */}
      <div className="card-container p-0 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-text-primary">
            <thead className="bg-slate-100 text-xs font-bold uppercase text-text-secondary border-b border-border-subtle">
              <tr>
                <th className="py-3 px-4">Ticket ID</th>
                <th className="py-3 px-4">Customer ID &amp; Name</th>
                <th className="py-3 px-4">Product &amp; Serial</th>
                <th className="py-3 px-4">Assigned Engineer</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Created Date</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle bg-white">
              {tickets.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-8 text-slate-500 text-sm">
                    No tickets found matching current filters.
                  </td>
                </tr>
              ) : (
                tickets.map((t) => {
                  let statusBadge = <span className="px-2 py-0.5 rounded text-xs font-bold bg-slate-100">{t.status}</span>;
                  if (t.status === 'NEW') statusBadge = <span className="px-2 py-0.5 rounded text-xs font-bold bg-blue-100 text-blue-800">NEW</span>;
                  if (t.status === 'ASSIGNED' || t.status === 'IN_PROGRESS') statusBadge = <span className="px-2 py-0.5 rounded text-xs font-bold bg-amber-100 text-amber-800">{t.status.replace('_', ' ')}</span>;
                  if (t.status === 'AWAITING_CUSTOMER') statusBadge = <span className="px-2 py-0.5 rounded text-xs font-bold bg-orange-100 text-orange-900 border border-orange-300">AWAITING CUSTOMER</span>;
                  if (t.status === 'CLOSED') statusBadge = <span className="px-2 py-0.5 rounded text-xs font-bold bg-emerald-100 text-emerald-800">CLOSED</span>;
                  if (t.status === 'REOPENED') statusBadge = <span className="px-2 py-0.5 rounded text-xs font-bold bg-red-100 text-red-800">REOPENED</span>;

                  return (
                    <tr key={t.id} className="hover:bg-slate-50 transition-colors">
                      <td className="py-3.5 px-4 font-mono font-bold text-primary-container">
                        <Link href={`/company/tickets/${t.id}`} className="hover:underline">
                          {t.ticketNumber}
                        </Link>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-text-primary">{t.customer.companyName}</div>
                        <div className="text-xs font-mono text-primary-container">{t.customer.customerCode}</div>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-medium">{t.productName}</div>
                        <div className="text-xs text-text-secondary font-mono">{t.serialNumber}</div>
                      </td>
                      <td className="py-3.5 px-4 text-text-secondary text-sm">
                        {t.engineer ? t.engineer.name : <span className="italic text-slate-400">Unassigned</span>}
                      </td>
                      <td className="py-3.5 px-4">{statusBadge}</td>
                      <td className="py-3.5 px-4 text-xs text-text-secondary">
                        {new Date(t.createdAt).toLocaleDateString('en-IN')}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <Link href={`/company/tickets/${t.id}`} className="text-xs font-semibold text-primary-container hover:underline">
                          View Ticket
                        </Link>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        {(hasNext || page > 1) && (
          <nav aria-label="Ticket pages" className="flex items-center justify-center gap-4 p-4 text-sm">
            {page > 1 && <Link prefetch={false} className="btn-secondary" href={pageUrl(page - 1)}>Previous</Link>}
            <span>Page {page}</span>
            {hasNext && <Link prefetch={false} className="btn-secondary" href={pageUrl(page + 1)}>Next</Link>}
          </nav>
        )}
      </div>
    </div>
  );
}
