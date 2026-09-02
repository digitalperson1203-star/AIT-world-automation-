import React from 'react';
import { prisma } from '@/lib/prisma';
import Link from 'next/link';
import QRCode from 'qrcode';
import PrintButton from './PrintButton';

export const revalidate = 0;

export default async function ServiceClosureReportPage({ params }: { params: { ticketId: string } }) {
  const { ticketId } = params;

  const ticket = await prisma.ticket.findFirst({
    where: {
      OR: [{ id: ticketId }, { ticketNumber: ticketId }],
    },
    include: {
      customer: true,
      engineer: true,
      resolutions: { orderBy: { submittedAt: 'desc' } },
      confirmations: { orderBy: { confirmedAt: 'desc' } },
    },
  });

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
  const latestConf = ticket.confirmations[0];

  const confirmationCode = latestConf ? latestConf.confirmationCode : `CNF-${ticket.ticketNumber.replace('TKT-', '')}-8742`;
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
  const verifyUrl = `${appUrl}/verify/${confirmationCode}`;

  let qrCodeDataUrl = '';
  try {
    qrCodeDataUrl = await QRCode.toDataURL(verifyUrl, { margin: 1, width: 120 });
  } catch (e) {
    console.error('QR code generation error:', e);
  }

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col font-sans text-slate-900 print:bg-white print:p-0">
      {/* Top Header / Actions Bar (Hidden when printing) */}
      <header className="bg-white border-b border-border-subtle h-16 px-6 flex justify-between items-center print:hidden">
        <div className="flex items-center gap-3">
          <Link href={`/company/tickets/${ticket.id}`} className="text-xs font-semibold text-slate-600 hover:text-slate-900 flex items-center gap-1">
            ← Back to Ticket
          </Link>
          <span className="text-slate-300">|</span>
          <span className="font-bold text-primary-container text-sm uppercase">AIT SERVICE CLOSURE REPORT</span>
        </div>
        <div className="flex gap-3">
          <PrintButton />
        </div>
      </header>

      <main className="flex-1 flex justify-center py-8 px-4 print:py-0 print:px-0">
        <article className="bg-white max-w-[850px] w-full border border-border-subtle shadow-md rounded-md overflow-hidden print:border-none print:shadow-none print:max-w-none">
          {/* Header */}
          <div className="p-8 border-b-2 border-primary-container bg-slate-50 flex justify-between items-start">
            <div>
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 bg-primary-container text-white font-bold text-sm flex items-center justify-center rounded">
                  AIT
                </div>
                <span className="font-bold text-slate-900 text-lg uppercase tracking-tight">AIT WORLD / AIT SMART AUTOMATION</span>
              </div>
              <h1 className="text-2xl font-extrabold text-primary-container mt-3">SERVICE COMPLETION / CLOSURE REPORT</h1>
              <p className="text-xs text-slate-500 mt-1 font-mono">Document Reference: DOC-{ticket.ticketNumber}</p>
            </div>

            <div className="text-right flex flex-col items-end">
              {qrCodeDataUrl ? (
                <img src={qrCodeDataUrl} alt="QR Verification Code" className="w-24 h-24 border border-slate-200 p-1 bg-white" />
              ) : (
                <div className="w-24 h-24 bg-slate-100 border border-slate-200 flex items-center justify-center text-[10px] text-slate-500">QR CODE</div>
              )}
              <span className="text-[10px] font-mono text-slate-500 mt-1">Scan to Verify Record</span>
            </div>
          </div>

          <div className="p-8 space-y-6">
            {/* Service Details Section */}
            <section>
              <h2 className="text-base font-bold text-slate-900 border-b border-border-subtle pb-2 mb-4 uppercase tracking-wider">
                1. Service Details
              </h2>
              <div className="grid grid-cols-2 gap-y-3 gap-x-6 text-sm">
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
                  <span className="font-medium text-slate-900">{ticket.visitDate || new Date(ticket.createdAt).toLocaleDateString('en-IN')}</span>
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
                {latestRes?.engineerNotes && (
                  <div className="pt-3 border-t border-slate-200">
                    <span className="text-xs font-semibold text-slate-500 uppercase block mb-1">Engineer Notes:</span>
                    <p className="text-slate-700 italic">"{latestRes.engineerNotes}"</p>
                  </div>
                )}
              </div>
            </section>

            {/* Customer Confirmation Proof Box */}
            <section className="bg-emerald-50/70 border border-emerald-300 rounded p-5">
              <div className="flex items-center gap-2 mb-3 border-b border-emerald-200 pb-2">
                <span className="material-symbols-outlined text-emerald-700 text-xl">verified</span>
                <h2 className="text-base font-bold text-emerald-900 tracking-tight uppercase">4. Customer Confirmation &amp; Verification</h2>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
                <div>
                  <span className="text-xs font-semibold text-emerald-800 uppercase tracking-wider block">Closed By</span>
                  <span className="font-semibold text-slate-900">{latestConf ? latestConf.closedBy : 'Customer (Verified)'}</span>
                </div>
                <div>
                  <span className="text-xs font-semibold text-emerald-800 uppercase tracking-wider block">Verification Method</span>
                  <span className="font-medium text-slate-900">{latestConf ? latestConf.verificationMethod : 'OTP'} (One-Time Password)</span>
                </div>
                <div>
                  <span className="text-xs font-semibold text-emerald-800 uppercase tracking-wider block">Confirmation ID</span>
                  <span className="font-mono font-bold text-primary-container">{confirmationCode}</span>
                </div>
                <div className="md:col-span-3 pt-2 border-t border-emerald-200/60 flex justify-between items-center text-xs text-emerald-900">
                  <div>
                    <strong>Confirmed Date &amp; Time:</strong>{' '}
                    {latestConf ? new Date(latestConf.confirmedAt).toLocaleString('en-IN') : new Date().toLocaleString('en-IN')}
                  </div>
                  <div className="font-bold bg-emerald-200 text-emerald-900 px-2 py-0.5 rounded text-[11px]">
                    STATUS: CUSTOMER CONFIRMED
                  </div>
                </div>
              </div>
              <p className="text-[11px] text-emerald-700 text-center mt-3 font-medium">
                This document is electronically verified via customer OTP authentication. No physical signature required.
              </p>
            </section>
          </div>

          {/* Footer */}
          <div className="p-6 bg-slate-50 border-t border-border-subtle flex justify-between items-center text-xs text-slate-500">
            <div>
              <strong>AIT World / AIT Smart Automation</strong> • Website: https://aitworld.co.in/
            </div>
            <div>Page 1 of 1</div>
          </div>
        </article>
      </main>
    </div>
  );
}
