import React from 'react';
import { prisma } from '@/lib/prisma';
import Link from 'next/link';

export const revalidate = 0;

export default async function VerificationPage({ params }: { params: { confirmationId: string } }) {
  const { confirmationId } = params;

  const confirmation = await prisma.customerConfirmation.findFirst({
    where: { confirmationCode: confirmationId },
    include: {
      ticket: {
        include: {
          customer: true,
          engineer: true,
          resolutions: { orderBy: { submittedAt: 'desc' } },
        },
      },
    },
  });

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white border border-border-subtle rounded-lg shadow-sm overflow-hidden">
        {/* Header */}
        <div className="bg-primary-container text-white p-6 text-center">
          <div className="w-12 h-12 bg-white/10 rounded-full flex items-center justify-center mx-auto mb-2 text-2xl font-bold">
            AIT
          </div>
          <h1 className="text-xl font-bold tracking-tight">AIT SERVICE RECORD VERIFICATION</h1>
          <p className="text-xs text-white/80 mt-1">Official Authenticated Service Closure Proof</p>
        </div>

        {/* Content */}
        <div className="p-6">
          {confirmation ? (
            <div className="space-y-4">
              <div className="bg-emerald-50 border border-emerald-200 rounded-md p-4 text-center">
                <span className="material-symbols-outlined text-emerald-600 text-3xl mb-1">verified</span>
                <div className="text-emerald-800 font-bold text-lg">✓ Authenticated &amp; Verified</div>
                <div className="text-emerald-700 text-xs mt-0.5">This service closure proof is genuine and recorded in the AIT audit system.</div>
              </div>

              <div className="border border-border-subtle rounded-md divide-y divide-border-subtle text-sm">
                <div className="p-3 flex justify-between">
                  <span className="text-text-secondary font-medium">Ticket ID</span>
                  <span className="font-bold text-text-primary">{confirmation.ticket.ticketNumber}</span>
                </div>
                <div className="p-3 flex justify-between">
                  <span className="text-text-secondary font-medium">Customer ID</span>
                  <span className="font-mono text-primary-container font-semibold">{confirmation.ticket.customer.customerCode}</span>
                </div>
                <div className="p-3 flex justify-between">
                  <span className="text-text-secondary font-medium">Customer Name</span>
                  <span className="font-medium text-text-primary">{confirmation.ticket.customer.companyName}</span>
                </div>
                <div className="p-3 flex justify-between">
                  <span className="text-text-secondary font-medium">Product</span>
                  <span className="font-medium text-text-primary">{confirmation.ticket.productName} ({confirmation.ticket.serialNumber})</span>
                </div>
                <div className="p-3 flex justify-between">
                  <span className="text-text-secondary font-medium">Status</span>
                  <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-bold bg-emerald-100 text-emerald-800">
                    {confirmation.actionType === 'CLOSED' ? 'CLOSED — CUSTOMER CONFIRMED' : 'REOPENED BY CUSTOMER'}
                  </span>
                </div>
                <div className="p-3 flex justify-between">
                  <span className="text-text-secondary font-medium">Confirmation ID</span>
                  <span className="font-mono text-xs text-slate-800 font-bold">{confirmation.confirmationCode}</span>
                </div>
                <div className="p-3 flex justify-between">
                  <span className="text-text-secondary font-medium">Verification Method</span>
                  <span className="font-medium text-text-primary">{confirmation.verificationMethod} Verified</span>
                </div>
                <div className="p-3 flex justify-between">
                  <span className="text-text-secondary font-medium">Confirmed Date</span>
                  <span className="font-medium text-text-primary">{new Date(confirmation.confirmedAt).toLocaleDateString('en-IN', { dateStyle: 'medium' })}</span>
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-red-50 border border-red-200 rounded-md p-6 text-center text-red-800">
              <span className="material-symbols-outlined text-red-600 text-4xl mb-2">error</span>
              <div className="font-bold text-base">Invalid or Unverified Confirmation ID</div>
              <div className="text-xs text-red-700 mt-1">The requested verification reference could not be found in our official records.</div>
            </div>
          )}

          <div className="mt-6 text-center">
            <Link href="/company" className="text-xs text-primary-container font-semibold hover:underline">
              ← Return to AIT Service Portal
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
