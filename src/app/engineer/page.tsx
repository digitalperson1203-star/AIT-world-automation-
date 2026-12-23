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

export default async function EngineerDashboardPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const currentPage = pageNumber((await searchParams).page);
  const offset = (currentPage - 1) * pageSize;
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const session = sessionCookie ? await verifySession(sessionCookie) : null;

  if (!session || (session.role !== 'engineer' && session.role !== 'company')) {
    redirect('/login');
  }

  const engineerId = session.id;

  const engineer = await prisma.engineer.findUnique({
    where: { id: engineerId },
  });

  const total = await prisma.ticket.count({ where: { engineerId } });
  const assignedTickets = await prisma.ticket.findMany({
    where: { engineerId }, skip: offset, take: pageSize,
    include: {
      customer: true,
      resolutions: { take: 1, select: { workPerformed: true }, orderBy: { submittedAt: 'desc' } },
    },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
  });

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border-subtle pb-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-text-secondary mb-1">
            <span>Engineer Portal</span>
            <span>/</span>
            <span>{engineer?.name}</span>
          </div>
          <h1 className="text-2xl font-bold text-text-primary tracking-tight">My Assigned Service Tickets</h1>
          <p className="text-sm text-text-secondary">Perform service visits, record diagnosis, and submit resolutions for customer confirmation</p>
        </div>
        <div className="bg-slate-100 px-3 py-1.5 rounded border border-border-subtle text-xs">
          Logged in as: <strong className="text-text-primary">{engineer?.name}</strong> ({engineer?.specialization})
        </div>
      </div>

      {/* Ticket List */}
      <div className="space-y-4">
        {assignedTickets.length === 0 ? (
          <div className="card-container bg-white text-center py-12 text-slate-500">
            <AppIcon name="assignment_turned_in" className="text-4xl text-slate-400 mb-2" />
            <p>No active tickets assigned to you right now.</p>
          </div>
        ) : (
          assignedTickets.map((t) => {
            let statusBadge = <span className="px-2.5 py-1 rounded text-xs font-bold bg-amber-100 text-amber-800">{t.status.replace('_', ' ')}</span>;

            if (t.status === 'AWAITING_CUSTOMER') {
              statusBadge = <span className="px-2.5 py-1 rounded text-xs font-bold bg-orange-100 text-orange-900 border border-orange-300">AWAITING CUSTOMER CONFIRMATION</span>;
            } else if (t.status === 'CLOSED') {
              statusBadge = <span className="px-2.5 py-1 rounded text-xs font-bold bg-emerald-100 text-emerald-800">CLOSED</span>;
            } else if (t.status === 'REOPENED') {
              statusBadge = <span className="px-2.5 py-1 rounded text-xs font-bold bg-red-100 text-red-800">REOPENED BY CUSTOMER</span>;
            }

            return (
              <div key={t.id} className="card-container bg-white space-y-3 hover:border-primary-container/40 transition-colors">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-border-subtle pb-2">
                  <div className="flex items-center gap-3">
                    <span className="font-mono font-bold text-primary-container text-lg">
                      {t.ticketNumber}
                    </span>
                    {statusBadge}
                  </div>
                  <div className="text-xs text-text-secondary">
                    Visit Date: <strong className="text-text-primary">{t.visitDate || 'Today'}</strong>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-sm">
                  <div>
                    <span className="text-xs font-semibold text-text-secondary uppercase block">Customer &amp; ID</span>
                    <span className="font-bold text-text-primary">{t.customer.companyName}</span>
                    <span className="text-xs font-mono text-primary-container block">{t.customer.customerCode}</span>
                  </div>

                  <div>
                    <span className="text-xs font-semibold text-text-secondary uppercase block">Product Name</span>
                    <span className="font-medium text-text-primary">{t.productName}</span>
                    <span className="text-xs font-mono text-slate-500 block">S/N: {t.serialNumber}</span>
                  </div>

                  <div>
                    <span className="text-xs font-semibold text-text-secondary uppercase block">Site Contact</span>
                    <span className="text-slate-800">{t.customer.name} ({t.customer.mobile})</span>
                  </div>
                </div>

                <div className="bg-slate-50 p-3 rounded text-xs text-slate-700">
                  <strong className="text-slate-900 block mb-0.5">Reported Issue:</strong>
                  {t.problemDescription}
                </div>

                <div className="pt-2 flex justify-between items-center">
                  <div className="text-xs text-slate-500">
                    {t.resolutions.length > 0 ? (
                      <span className="text-emerald-700 font-semibold flex items-center gap-1">
                        <AppIcon name="check" className="text-sm" />
                        Resolution Submitted
                      </span>
                    ) : (
                      <span className="text-amber-700 font-medium">Pending Service Resolution</span>
                    )}
                  </div>
                  <Link
                    href={`/engineer/tickets/${t.id}`}
                    className="btn-primary text-xs"
                  >
                    Open Ticket &amp; Service Resolution
                  </Link>
                </div>
              </div>
            );
          })
        )}
      </div>
      <Pager page={currentPage} total={total} />
    </div>
  );
}
