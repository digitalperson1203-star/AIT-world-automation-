import ClosureActions from '@/components/ClosureActions';
import { closureReport, confirmationTime } from '@/lib/closure-report';
import Image from 'next/image';
import React from 'react';
import Link from 'next/link';
import PrintButton from './PrintButton';
import { cookies } from 'next/headers';
import { verifySession, SESSION_COOKIE_NAME } from '@/lib/auth-session';
import AppIcon from '@/components/AppIcon';

export const revalidate = 0;

export default async function ServiceClosureReportPage({ params: pendingParams }: { params: Promise<{ ticketId: string }> }) {
  const params = await pendingParams;
  const { ticketId } = params;

  // 1. Authenticate private report access
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const session = sessionCookie ? await verifySession(sessionCookie) : null;

  if (!session) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-slate-50 text-slate-800">
        <div className="card-container max-w-md w-full bg-white p-8 text-center space-y-4 shadow-md rounded-lg border border-border-subtle">
          <div className="w-12 h-12 bg-red-100 text-red-700 rounded-full flex items-center justify-center mx-auto">
            <AppIcon name="lock" className="text-3xl" />
          </div>
          <h1 className="text-xl font-bold text-slate-900">Authentication Required</h1>
          <p className="text-sm text-slate-600">
            This detailed service closure report contains private diagnostic records and customer information. Please sign in to view this document.
          </p>
          <div className="pt-2">
            <Link href={`/login?redirect=/service-closure-report/${ticketId}`} className="btn-primary inline-flex py-2 px-6">
              Sign In to Access Report →
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const ticket = await closureReport(ticketId, session);
  if (!ticket) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-slate-50 text-slate-800">
        <div className="text-center">
          <h1 className="text-2xl font-bold text-red-700">Closure Report Not Found</h1>
          <p className="mt-2 text-sm">The requested ticket reference could not be found.</p>
        </div>
      </div>
    );
  }

  const latestRes = ticket.resolutions[0];
  const latestConf = ticket.confirmations[0]?.actionType === ticket.status ? ticket.confirmations[0] : undefined;
  const confirmationCode = latestConf?.confirmationCode;
  let reportStatus: string;
  let statusBadgeColor: string;
  let statusBannerBg: string;

  switch (ticket.status) {
    case 'CLOSED':
      reportStatus = latestConf ? 'CUSTOMER CONFIRMED' : 'CLOSED';
      statusBadgeColor = 'bg-emerald-200 text-emerald-900';
      statusBannerBg = 'bg-emerald-50/70 border-emerald-300';
      break;

    case 'REOPENED':
      reportStatus = 'REOPENED';
      statusBadgeColor = 'bg-red-200 text-red-900';
      statusBannerBg = 'bg-red-50/70 border-red-300';
      break;

    case 'AWAITING_CUSTOMER':
      reportStatus = 'AWAITING CUSTOMER CONFIRMATION';
      statusBadgeColor = 'bg-amber-200 text-amber-900';
      statusBannerBg = 'bg-amber-50/70 border-amber-300';
      break;

    case 'IN_PROGRESS':
      reportStatus = 'SERVICE IN PROGRESS';
      statusBadgeColor = 'bg-blue-200 text-blue-900';
      statusBannerBg = 'bg-blue-50/70 border-blue-300';
      break;

    default:
      reportStatus = ticket.status;
      statusBadgeColor = 'bg-slate-200 text-slate-900';
      statusBannerBg = 'bg-slate-50 border-slate-300';
  }

  const backHref = session.role === 'company'
    ? `/company/tickets/${ticket.id}`
    : session.role === 'engineer'
    ? `/engineer/tickets/${ticket.id}`
    : `/customer/tickets/${ticket.ticketNumber}`;

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col font-sans text-slate-900 print:bg-white print:p-0">
      {/* Top Header / Actions Bar (Hidden when printing) */}
      <header className="bg-white border-b border-border-subtle min-h-16 py-3 px-3 sm:px-6 flex flex-wrap gap-2 justify-between items-center print:hidden">
        <div className="flex items-center gap-3">
          <Link href={backHref} className="text-xs font-semibold text-slate-600 hover:text-slate-900 flex items-center gap-1">
            ← Back to Ticket
          </Link>
          <span className="hidden md:inline text-slate-300">|</span>
          <span className="hidden md:inline font-bold text-primary-container text-sm uppercase">AIT SERVICE CLOSURE REPORT</span>
        </div>
        <div className="flex flex-wrap gap-2">
          {ticket.status === 'CLOSED' && latestConf && <ClosureActions number={ticket.ticketNumber} downloadOnly />}
          <PrintButton />
        </div>
      </header>

      <div className="flex-1 flex justify-center py-3 sm:py-8 sm:px-4 print:py-0 print:px-0">
        <article className="bg-white max-w-[850px] w-full border border-border-subtle shadow-md rounded-md overflow-hidden print:border-none print:shadow-none print:max-w-none">
          {/* Header */}
          <div className="p-4 sm:p-8 gap-4 flex-col sm:flex-row print:flex-row border-b-2 border-primary-container bg-slate-50 flex justify-between items-start">
            <div>
              <div className="flex items-center gap-3">
                <Image unoptimized width={537} height={465}
                  src="/logo.png"
                  alt="AIT WORLD AUTOMATION"
                  className="h-10 w-auto object-contain"
                />
                <div>
                  <div className="font-extrabold text-slate-900 text-lg uppercase tracking-tight leading-tight">
                    AIT WORLD AUTOMATION
                  </div>
                  <div className="text-xs text-slate-500 font-medium">
                    customer service portal
                  </div>
                </div>
              </div>
              <h1 className="text-2xl font-extrabold text-primary-container mt-3">Service closure report</h1>
              <p className="text-xs text-slate-500 mt-1 font-mono">Document Reference: DOC-{ticket.ticketNumber}</p>
            </div>

          </div>

          <div className="p-4 sm:p-8 space-y-6">
            {/* Service Details Section */}
            <section>
              <h2 className="text-base font-bold text-slate-900 border-b border-border-subtle pb-2 mb-4 uppercase tracking-wider">
                1. Service Details
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 gap-y-3 gap-x-6 text-sm">
                <div className="border-b border-slate-100 pb-2">
                  <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider block">Customer / Company</span>
                  <span className="font-semibold text-slate-900">{ticket.customer.companyName} ({ticket.customer.name})</span>
                </div>
                <div className="border-b border-slate-100 pb-2">
                  <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider block">Customer ID</span>
                  <span className="font-mono font-bold text-primary-container">{ticket.customer.customerCode}</span>
                </div>
                <div className="border-b border-slate-100 pb-2">
                  <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider block">Ticket ID</span>
                  <span className="font-mono font-bold text-slate-900">{ticket.ticketNumber}</span>
                </div>
                <div className="border-b border-slate-100 pb-2">
                  <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider block">Product Name</span>
                  <span className="font-medium text-slate-900">{ticket.productName}</span>
                </div>
                <div className="border-b border-slate-100 pb-2">
                  <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider block">Serial Number</span>
                  <span className="font-mono text-slate-800">{ticket.serialNumber}</span>
                </div>
                <div className="border-b border-slate-100 pb-2">
                  <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider block">Assigned Engineer</span>
                  <span className="font-medium text-slate-900">{ticket.engineer ? ticket.engineer.name : 'Unassigned'}</span>
                </div>
                <div className="border-b border-slate-100 pb-2 col-span-2">
                  <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider block">Service Date</span>
                  <span className="font-medium text-slate-900">{ticket.visitDate || 'Not recorded'}</span>
                </div>
              </div>
            </section>

            {/* Problem & Diagnosis */}
            <section>
              <h2 className="text-base font-bold text-slate-900 border-b border-border-subtle pb-2 mb-4 uppercase tracking-wider">
                2. Problem Reported &amp; Diagnosis
              </h2>
              <div className="bg-slate-50 border border-border-subtle p-4 rounded text-sm space-y-3">
                <div>
                  <span className="text-xs font-semibold text-slate-500 uppercase block mb-1">Problem Description:</span>
                  <p className="text-slate-800 leading-relaxed">{ticket.problemDescription}</p>
                </div>
                {latestRes && (
                  <div className="pt-3 border-t border-slate-200">
                    <span className="text-xs font-semibold text-slate-500 uppercase block mb-1">Engineer Diagnosis:</span>
                    <p className="text-slate-900 font-medium leading-relaxed">{latestRes.diagnosis}</p>
                  </div>
                )}
              </div>
            </section>

            {/* Work Performed & Parts Used */}
            <section>
              <h2 className="text-base font-bold text-slate-900 border-b border-border-subtle pb-2 mb-4 uppercase tracking-wider">
                3. Work Performed &amp; Parts Used
              </h2>
              <div className="bg-slate-50 border border-border-subtle p-4 rounded text-sm space-y-3">
                <div>
                  <span className="text-xs font-semibold text-slate-500 uppercase block mb-1">Resolution Work Performed:</span>
                  <p className="text-slate-900 leading-relaxed font-medium">{latestRes ? latestRes.workPerformed : 'Pending resolution'}</p>
                </div>
                {latestRes?.partsUsed && (
                  <div className="pt-3 border-t border-slate-200">
                    <span className="text-xs font-semibold text-slate-500 uppercase block mb-1">Parts / Components Replaced:</span>
                    <p className="text-slate-800 font-mono text-xs">{latestRes.partsUsed}</p>
                  </div>
                )}
                {session.role !== 'customer' && latestRes?.engineerNotes && (
                  <div className="pt-3 border-t border-slate-200">
                    <span className="text-xs font-semibold text-slate-500 uppercase block mb-1">Engineer Notes:</span>
                    <p className="text-slate-700 italic">&ldquo;{latestRes.engineerNotes}&rdquo;</p>
                  </div>
                )}
              </div>
            </section>

            {/* Customer Confirmation / Status Box */}
            <section className={`border rounded p-5 ${statusBannerBg}`}>
              <div className="flex flex-wrap gap-2 items-center justify-between mb-3 border-b pb-2">
                <div className="flex items-center gap-2">
                  <AppIcon
                    name={ticket.status === 'CLOSED' ? 'verified' : ticket.status === 'REOPENED' ? 'replay' : 'pending_actions'}
                    className={`text-xl ${ticket.status === 'CLOSED' ? 'text-emerald-700' : ticket.status === 'REOPENED' ? 'text-red-700' : 'text-amber-700'}`}
                  />
                  <h2 className="text-base font-bold tracking-tight uppercase">
                    4. Customer Verification &amp; Confirmation Status
                  </h2>
                </div>
                <span className={`font-bold px-2.5 py-0.5 rounded text-xs uppercase ${statusBadgeColor}`}>
                  {`STATUS: ${reportStatus}`}
                </span>
              </div>

              {ticket.status === 'CLOSED' && latestConf ? (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
                  <div>
                    <span className="text-xs font-semibold text-emerald-800 uppercase tracking-wider block">Closed By</span>
                    <span className="font-semibold text-slate-900">{latestConf.closedBy}</span>
                  </div>
                  <div>
                    <span className="text-xs font-semibold text-emerald-800 uppercase tracking-wider block">Verification Method</span>
                    <span className="font-medium text-slate-900">{latestConf.verificationMethod} (One-Time Password)</span>
                  </div>
                  <div>
                    <span className="text-xs font-semibold text-emerald-800 uppercase tracking-wider block">Confirmation ID</span>
                    <span className="font-mono font-bold text-primary-container">{confirmationCode}</span>
                  </div>
                  <div className="md:col-span-3 pt-2 border-t border-emerald-200/60 text-xs text-emerald-900">
                    <strong>Confirmed Date &amp; Time:</strong>{' '}
                    {confirmationTime(latestConf.confirmedAt)}
                  </div>
                </div>
              ) : ticket.status === 'REOPENED' ? (
                <div className="space-y-3 text-sm">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <span className="text-xs font-semibold text-red-800 uppercase tracking-wider block">Reopened By</span>
                      <span className="font-semibold text-slate-900">{latestConf?.closedBy || `Customer (${ticket.customer.name})`}</span>
                    </div>
                    <div>
                      <span className="text-xs font-semibold text-red-800 uppercase tracking-wider block">Reopen Date</span>
                      <span className="font-medium text-slate-900">
                        {latestConf ? confirmationTime(latestConf.confirmedAt) : 'N/A'}
                      </span>
                    </div>
                  </div>
                  {latestConf?.reopenReason && (
                    <div className="bg-white/80 p-3 rounded border border-red-200 text-xs">
                      <strong className="text-red-900 block mb-1">Customer Reopen Reason:</strong>
                      <p className="text-slate-800">{latestConf.reopenReason}</p>
                      {latestConf.reopenComments && (
                        <p className="text-slate-600 mt-1 italic">{latestConf.reopenComments}</p>
                      )}
                    </div>
                  )}
                  <div className="text-xs font-mono text-slate-500">
                    Confirmation Reference: {confirmationCode ?? 'Confirmation not available'}
                  </div>
                </div>
              ) : (
                <div className="text-center py-3 text-slate-600 text-sm">
                  <p className="font-semibold text-slate-800">Confirmation not available</p>
                  <p className="text-xs text-slate-500 mt-1">
                    This ticket is currently in <strong>{ticket.status}</strong> status. Digital OTP sign-off will be generated upon customer confirmation.
                  </p>
                </div>
              )}
            </section>
          </div>

          {/* Footer */}
          <div className="p-4 sm:p-6 bg-slate-50 border-t border-border-subtle flex flex-wrap gap-2 justify-between items-center text-xs text-slate-500">
            <div>
              <strong>AIT WORLD AUTOMATION</strong> • customer service portal • Website: https://aitworld.co.in/
            </div>

          </div>
        </article>
      </div>
    </div>
  );
}
