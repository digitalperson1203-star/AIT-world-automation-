import TicketTable from '@/components/TicketTable';
import React from 'react';
import Link from 'next/link';
import { ticketSearch } from '@/lib/ticket-search';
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
    where.OR = ticketSearch(query);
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
        </div>
        <Link href="/company/tickets/create" className="btn-primary">
          <AppIcon name="add" className="text-base" />
          Create New Ticket
        </Link>
      </div>

      {/* Filter & Search Controls */}
      <div className="card-container p-4 bg-white space-y-3">
        <form method="GET" className="flex flex-col sm:flex-row gap-3">
          <div className="min-w-0 flex-1 relative">
            <AppIcon name="search" className="absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              name="query" aria-label="Search tickets"
              defaultValue={query || ''}
              placeholder="Search tickets, products or customers"
              className="w-full pl-10 pr-4 py-2 border border-border-subtle rounded-md text-sm focus:outline-none focus:border-primary-container"
            />
          </div>
          <select
            name="status" aria-label="Ticket status"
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

        {(query || statusFilter) && <Link href="/company/tickets" className="inline-block text-sm text-primary-container hover:underline">Clear filters</Link>}
      </div>

      {/* Tickets Table */}
      <div className="card-container p-0 overflow-hidden">
        <TicketTable tickets={tickets} empty="No tickets match these filters." />
        {(hasNext || page > 1) && (
          <nav aria-label="Ticket pages" className="flex flex-wrap items-center justify-center gap-3 p-3 text-sm">
            {page > 1 && <Link prefetch={false} className="btn-secondary" href={pageUrl(page - 1)}>Previous</Link>}
            <span>Page {page}</span>
            {hasNext && <Link prefetch={false} className="btn-secondary" href={pageUrl(page + 1)}>Next</Link>}
          </nav>
        )}
      </div>
    </div>
  );
}
