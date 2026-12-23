import Assignment from './Assignment';
import React from 'react';
import Link from 'next/link';
import { prisma } from '@/lib/prisma';
import { requirePageSession } from '@/lib/auth-guard';
import AppIcon from '@/components/AppIcon';

export const revalidate = 0;

export default async function CompanyTicketDetailPage({ params: pendingParams }: { params: Promise<{ id: string }> }) {
  const params = await pendingParams;
  const session = await requirePageSession('company');
  const { id } = params;

  const ticket = await prisma.ticket.findFirst({
    where: {
      OR: [{ id }, { ticketNumber: id }],
    },
    include: {
      customer: true,
      engineer: true,
      resolutions: { take: 1, orderBy: { submittedAt: 'desc' } },
      confirmations: { take: 1, orderBy: { confirmedAt: 'desc' } },
    },
  });

  if (!ticket) {
    return (
      <div className="text-center py-12">
        <h2 className="text-xl font-bold text-red-700">Ticket Not Found</h2>
        <Link href="/company/tickets" className="btn-secondary inline-flex mt-4">
          ← Back to Tickets
        </Link>
      </div>
    );
  }

  const canAssign = session.id === 'admin' && ticket.status !== 'CLOSED';
  const engineers = canAssign ? await prisma.engineer.findMany({
    select: { id: true, name: true, franchiseeCode: true }, take: 30, orderBy: [{ name: 'asc' }, { id: 'asc' }],
  }) : [];
  const latestRes = ticket.resolutions[0];
  const latestConf = ticket.confirmations[0];

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border-subtle pb-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-text-secondary mb-1">
            <Link href="/company/tickets" className="hover:underline">Tickets</Link>
            <span>/</span>
            <span className="font-mono">{ticket.ticketNumber}</span>
          </div>
          <h1 className="text-2xl font-bold text-text-primary tracking-tight flex items-center gap-3">
            <span>Ticket {ticket.ticketNumber}</span>
            {ticket.status === 'CLOSED' ? (
              <span className="px-3 py-1 text-xs font-bold rounded bg-emerald-100 text-emerald-800 border border-emerald-300">
                CLOSED — CUSTOMER CONFIRMED
              </span>
            ) : ticket.status === 'AWAITING_CUSTOMER' ? (
              <span className="px-3 py-1 text-xs font-bold rounded bg-orange-100 text-orange-900 border border-orange-300 animate-pulse">
                AWAITING CUSTOMER CONFIRMATION
              </span>
            ) : ticket.status === 'REOPENED' ? (
              <span className="px-3 py-1 text-xs font-bold rounded bg-red-100 text-red-800 border border-red-300">
                REOPENED BY CUSTOMER
              </span>
            ) : (
              <span className="px-3 py-1 text-xs font-bold rounded bg-blue-100 text-blue-800">
                {ticket.status.replace('_', ' ')}
              </span>
            )}
          </h1>
        </div>

        <div className="flex items-center gap-3">
          {ticket.status === 'CLOSED' && (
            <Link
              href={`/service-closure-report/${ticket.id}`}
              target="_blank"
              className="btn-primary"
            >
              <AppIcon name="picture_as_pdf" className="text-base" />
              Download Closure PDF
            </Link>
          )}
        </div>
      </div>

      {/* Ticket Details & Timeline Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Details */}
        <div className="lg:col-span-2 space-y-6">
          <div className="card-container bg-white space-y-4">
            <h2 className="text-base font-bold text-text-primary border-b border-border-subtle pb-2 uppercase tracking-wide">
              Ticket &amp; Customer Overview
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
              <div>
                <span className="text-xs font-semibold text-text-secondary uppercase block">Customer / Company</span>
                <Link
                  href={`/company/customers/${ticket.customer.id}`}
                  className="font-bold text-primary-container hover:underline"
                >
                  {ticket.customer.companyName} ({ticket.customer.name})
                </Link>
              </div>

              <div>
                <span className="text-xs font-semibold text-text-secondary uppercase block">Permanent Customer ID</span>
                <span className="font-mono font-bold text-primary-container">{ticket.customer.customerCode}</span>
              </div>

              <div>
                <span className="text-xs font-semibold text-text-secondary uppercase block">Product Name</span>
                <span className="font-medium text-text-primary">{ticket.productName}</span>
              </div>

              <div>
                <span className="text-xs font-semibold text-text-secondary uppercase block">Serial Number</span>
                <span className="font-mono text-text-primary">{ticket.serialNumber}</span>
              </div>

              <div>
                <span className="text-xs font-semibold text-text-secondary uppercase block">Assigned Engineer</span>
                <span className="font-medium text-text-primary">{ticket.engineer ? ticket.engineer.name : 'Unassigned'}</span>
              </div>
              {canAssign && <Assignment key={ticket.updatedAt.toISOString()} id={ticket.id}
                current={ticket.engineerId} engineers={engineers} />}

              <div>
                <span className="text-xs font-semibold text-text-secondary uppercase block">Service Visit Date</span>
                <span className="font-medium text-text-primary">{ticket.visitDate || 'Not scheduled'}</span>
              </div>
            </div>

            <div className="pt-3 border-t border-border-subtle">
              <span className="text-xs font-semibold text-text-secondary uppercase block mb-1">Problem Description</span>
              <p className="text-sm text-text-primary bg-slate-50 p-3 rounded border border-border-subtle leading-relaxed">
                {ticket.problemDescription}
              </p>
            </div>
          </div>

          {/* Engineer Service Resolution Card */}
          {latestRes ? (
            <div className="card-container bg-white space-y-3 border-l-4 border-l-primary-container">
              <div className="flex justify-between items-center border-b border-border-subtle pb-2">
                <h2 className="text-base font-bold text-text-primary uppercase tracking-wide flex items-center gap-2">
                  <AppIcon name="build" className="text-primary-container" />
                  Engineer Service Resolution
                </h2>
                <span className="text-xs text-text-secondary">
                  Submitted: {new Date(latestRes.submittedAt).toLocaleString('en-IN')}
                </span>
              </div>

              <div className="space-y-3 text-sm">
                <div>
                  <span className="text-xs font-semibold text-text-secondary uppercase block mb-1">Diagnosis</span>
                  <p className="font-medium text-text-primary bg-slate-50 p-2.5 rounded border border-border-subtle">
                    {latestRes.diagnosis}
                  </p>
                </div>

                <div>
                  <span className="text-xs font-semibold text-text-secondary uppercase block mb-1">Work Performed</span>
                  <p className="font-medium text-text-primary bg-slate-50 p-2.5 rounded border border-border-subtle leading-relaxed">
                    {latestRes.workPerformed}
                  </p>
                </div>

                {latestRes.partsUsed && (
                  <div>
                    <span className="text-xs font-semibold text-text-secondary uppercase block mb-1">Parts Used</span>
                    <p className="font-mono text-xs text-slate-800 bg-slate-50 p-2 rounded border border-border-subtle">
                      {latestRes.partsUsed}
                    </p>
                  </div>
                )}

                {latestRes.engineerNotes && (
                  <div>
                    <span className="text-xs font-semibold text-text-secondary uppercase block mb-1">Engineer Notes</span>
                    <p className="italic text-text-secondary bg-slate-50 p-2.5 rounded border border-border-subtle">
                      &ldquo;{latestRes.engineerNotes}&rdquo;
                    </p>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="card-container bg-slate-50 text-center py-6 text-sm text-slate-500">
              <AppIcon name="engineering" className="text-3xl mb-1 text-slate-400" />
              <p>Engineer has not submitted a service resolution yet.</p>
            </div>
          )}

          {/* Customer Confirmation Proof Details */}
          {latestConf && (
            <div className="card-container bg-emerald-50/60 border border-emerald-200 space-y-3">
              <div className="flex justify-between items-center border-b border-emerald-200 pb-2">
                <h2 className="text-base font-bold text-emerald-900 uppercase tracking-wide flex items-center gap-2">
                  <AppIcon name="verified" className="text-emerald-600" />
                  Customer Confirmation Details
                </h2>
                <span className="text-xs font-bold px-2 py-0.5 rounded bg-emerald-200 text-emerald-900">
                  {latestConf.actionType}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
                <div>
                  <span className="text-xs font-semibold text-emerald-800 uppercase block">Closed By</span>
                  <span className="font-semibold text-slate-900">{latestConf.closedBy}</span>
                </div>
                <div>
                  <span className="text-xs font-semibold text-emerald-800 uppercase block">Verification</span>
                  <span className="font-medium text-slate-900">{latestConf.verificationMethod} Code Verified</span>
                </div>
                <div>
                  <span className="text-xs font-semibold text-emerald-800 uppercase block">Confirmation ID</span>
                  <span className="font-mono font-bold text-primary-container">{latestConf.confirmationCode}</span>
                </div>
                <div className="md:col-span-3">
                  <span className="text-xs font-semibold text-emerald-800 uppercase block">Confirmation Timestamp</span>
                  <span className="font-medium text-slate-900">{new Date(latestConf.confirmedAt).toLocaleString('en-IN')}</span>
                </div>
              </div>

              {latestConf.actionType === 'REOPENED' && (
                <div className="pt-2 border-t border-emerald-200 text-xs text-red-800">
                  <strong>Reopen Reason:</strong> {latestConf.reopenReason} <br />
                  <strong>Comments:</strong> {latestConf.reopenComments || 'None'}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right Column: Ticket Lifecycle Timeline & Audit Log */}
        <div className="space-y-6">
          <div className="card-container bg-white space-y-4">
            <h2 className="text-base font-bold text-text-primary border-b border-border-subtle pb-2 uppercase tracking-wide">
              Ticket Lifecycle Timeline
            </h2>

            <div className="relative pl-6 border-l-2 border-slate-200 space-y-6 text-sm">
              <div className="relative">
                <span className="absolute -left-[31px] top-0.5 w-4 h-4 rounded-full bg-emerald-500 ring-4 ring-white"></span>
                <div className="font-bold text-slate-900">Ticket Created</div>
                <div className="text-xs text-slate-500">{new Date(ticket.createdAt).toLocaleString('en-IN')}</div>
              </div>

              <div className="relative">
                <span className={`absolute -left-[31px] top-0.5 w-4 h-4 rounded-full ${ticket.engineer ? 'bg-emerald-500' : 'bg-slate-300'} ring-4 ring-white`}></span>
                <div className="font-bold text-slate-900">Engineer Assigned</div>
                <div className="text-xs text-slate-500">{ticket.engineer ? ticket.engineer.name : 'Pending assignment'}</div>
              </div>

              <div className="relative">
                <span className={`absolute -left-[31px] top-0.5 w-4 h-4 rounded-full ${latestRes ? 'bg-emerald-500' : 'bg-slate-300'} ring-4 ring-white`}></span>
                <div className="font-bold text-slate-900">Resolution Submitted</div>
                <div className="text-xs text-slate-500">{latestRes ? new Date(latestRes.submittedAt).toLocaleString('en-IN') : 'Pending engineer resolution'}</div>
              </div>

              <div className="relative">
                <span className={`absolute -left-[31px] top-0.5 w-4 h-4 rounded-full ${latestConf ? 'bg-emerald-500' : 'bg-slate-300'} ring-4 ring-white`}></span>
                <div className="font-bold text-slate-900">Customer Confirmation</div>
                <div className="text-xs text-slate-500">{latestConf ? `${latestConf.verificationMethod} Verified` : 'Awaiting customer review'}</div>
              </div>

              <div className="relative">
                <span className={`absolute -left-[31px] top-0.5 w-4 h-4 rounded-full ${ticket.status === 'CLOSED' ? 'bg-emerald-500' : 'bg-slate-300'} ring-4 ring-white`}></span>
                <div className="font-bold text-slate-900">Ticket Closure</div>
                <div className="text-xs text-slate-500">{ticket.status === 'CLOSED' ? 'Officially Closed' : 'In Progress'}</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
