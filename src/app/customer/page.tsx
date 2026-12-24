import ClosureActions from '@/components/ClosureActions';
import Pager from '@/components/Pager';
import { pageNumber, pageSize } from '@/lib/paging';
import React from 'react';
import Link from 'next/link';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { verifySession, SESSION_COOKIE_NAME } from '@/lib/auth-session';
import AppIcon from '@/components/AppIcon';

export const revalidate = 0;

export default async function CustomerDashboardPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const currentPage = pageNumber((await searchParams).page);
  const offset = (currentPage - 1) * pageSize;
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const session = sessionCookie ? await verifySession(sessionCookie) : null;

  if (!session || (session.role !== 'customer' && session.role !== 'company')) {
    redirect('/customer/login');
  }

  const customerId = session.id;

  const customer = await prisma.customer.findUnique({
    where: { id: customerId },
    include: {
      _count: { select: { tickets: true } },
      tickets: {
        skip: offset, take: pageSize,
        include: {
          engineer: { select: { name: true } },
          confirmations: { take: 1, orderBy: [{ confirmedAt: 'desc' }, { id: 'desc' }], select: { actionType: true } },
          resolutions: { take: 1, select: { workPerformed: true }, orderBy: { submittedAt: 'desc' } },
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      },
    },
  });

  if (!customer) {
    return (
      <div className="text-center py-12">
        <h2 className="text-xl font-bold text-red-700">Customer Profile Not Found</h2>
        <Link href="/customer/login" className="btn-primary inline-flex mt-4">
          Log In
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-3xl mx-auto">
      {/* Header Banner */}
      <div className="card-container bg-white p-6 border-l-4 border-l-primary-container space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <span className="text-xs font-semibold text-text-secondary uppercase tracking-wider block">Customer Service Dashboard</span>
            <h1 className="text-2xl font-extrabold text-text-primary tracking-tight">Welcome, {customer.companyName}</h1>
            <p className="text-xs text-text-secondary">Contact: {customer.name} ({customer.email})</p>
          </div>
          <div className="bg-slate-50 border border-border-subtle p-3 rounded text-center">
            <span className="text-[10px] text-text-secondary uppercase font-bold block">Permanent Customer ID</span>
            <span className="text-xl font-mono font-bold text-primary-container">{customer.customerCode}</span>
          </div>
        </div>
      </div>

      {/* Tickets Section */}
      <div className="space-y-4">
        <div className="flex justify-between items-center border-b border-border-subtle pb-2">
          <h2 className="text-lg font-bold text-text-primary uppercase tracking-tight flex items-center gap-2">
            <AppIcon name="confirmation_number" className="text-primary-container" />
            My Service Tickets ({customer._count.tickets})
          </h2>
          <span className="text-xs text-text-secondary">Showing all service requests</span>
        </div>

        {customer.tickets.length === 0 ? (
          <div className="card-container bg-white text-center py-12 text-slate-500">
            <AppIcon name="assignment_late" className="text-4xl text-slate-300 mb-2" />
            <p>No service tickets found for your Customer ID.</p>
          </div>
        ) : (
          customer.tickets.map((t) => {
            let statusBadge = <span className="px-2.5 py-1 rounded text-xs font-bold bg-slate-100">{t.status}</span>;

            if (t.status === 'NEW') statusBadge = <span className="px-2.5 py-1 rounded text-xs font-bold bg-blue-100 text-blue-800">NEW</span>;
            if (t.status === 'ASSIGNED' || t.status === 'IN_PROGRESS') statusBadge = <span className="px-2.5 py-1 rounded text-xs font-bold bg-amber-100 text-amber-800">{t.status.replace('_', ' ')}</span>;
            if (t.status === 'AWAITING_CUSTOMER') statusBadge = <span className="px-2.5 py-1 rounded text-xs font-bold bg-orange-100 text-orange-900 border border-orange-300 animate-pulse">ACTION REQUIRED: AWAITING CONFIRMATION</span>;
            if (t.status === 'CLOSED') statusBadge = <span className="px-2.5 py-1 rounded text-xs font-bold bg-emerald-100 text-emerald-800">CLOSED — CUSTOMER CONFIRMED</span>;
            if (t.status === 'REOPENED') statusBadge = <span className="px-2.5 py-1 rounded text-xs font-bold bg-red-100 text-red-800">REOPENED</span>;

            return (
              <div key={t.id} className="card-container bg-white space-y-3 hover:border-primary-container/40 transition-colors">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-border-subtle pb-2">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="font-mono font-bold text-primary-container text-lg">{t.ticketNumber}</span>
                    {statusBadge}
                  </div>
                  <div className="text-xs text-text-secondary">
                    Created: {new Date(t.createdAt).toLocaleDateString('en-IN')}
                  </div>
                </div>

                <div className="space-y-1">
                  <h3 className="font-bold text-text-primary text-base">
                    {t.productName} <span className="text-xs text-text-secondary font-mono font-normal">({t.serialNumber})</span>
                  </h3>
                  <p className="text-xs text-text-secondary line-clamp-2">{t.problemDescription}</p>
                </div>

                {t.resolutions.length > 0 && (
                  <div className="p-3 bg-emerald-50/60 border border-emerald-200 rounded text-xs space-y-1">
                    <div className="font-bold text-emerald-900 flex items-center gap-1">
                      <AppIcon name="build" className="text-sm" />
                      Engineer Resolution Submitted:
                    </div>
                    <div className="text-slate-800 font-medium line-clamp-2">{t.resolutions[0].workPerformed}</div>
                  </div>
                )}

                <div className="pt-2 flex flex-wrap gap-3 justify-between items-center">
                  <div className="text-xs text-slate-500">
                    Engineer: <strong>{t.engineer ? t.engineer.name : 'Unassigned'}</strong>
                  </div>
                  {t.status === 'CLOSED' && t.confirmations[0]?.actionType === 'CLOSED' && <ClosureActions number={t.ticketNumber} />}
                  <Link
                    href={`/customer/tickets/${t.ticketNumber}`}
                    className="btn-primary text-xs"
                  >
                    View Ticket &amp; Resolution →
                  </Link>
                </div>
              </div>
            );
          })
        )}
      </div>
      <Pager page={currentPage} total={customer._count.tickets} />
    </div>
  );
}
