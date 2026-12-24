import { supersededClosure } from '@/lib/confirmation';
import Image from 'next/image';
import React from 'react';
import crypto from 'crypto';
import { prisma } from '@/lib/prisma';
import Link from 'next/link';
import AppIcon from '@/components/AppIcon';

export const revalidate = 0;

export default async function VerificationPage({ params: pendingParams }: { params: Promise<{ confirmationId: string }> }) {
  const params = await pendingParams;
  const { confirmationId } = params;

  // Strict field selection: Public QR verification exposes ONLY public non-PII verification proof (Item 65):
  // Ticket number, Product, Serial, Engineer name, Completion date, Verification status, Confirmation code
  // Supports high-entropy verificationToken as well as legacy confirmationCode (Item 75)
  const tokenHash = crypto.createHash('sha256').update(confirmationId).digest('hex');

  const confirmation = await prisma.customerConfirmation.findFirst({
    where: {
      OR: [
        { verificationToken: confirmationId },
        { tokenHash },
        { confirmationCode: confirmationId },
      ],
    },
    select: {
      id: true,
      confirmationCode: true,
      verificationToken: true,
      tokenRevokedAt: true,
      actionType: true,
      verificationMethod: true,
      confirmedAt: true,
      ticket: {
        select: {
          status: true,
          confirmations: {
            select: { id: true, confirmedAt: true },
            orderBy: [{ confirmedAt: 'desc' }, { id: 'desc' }],
            take: 2,
          },
          ticketNumber: true,
          productName: true,
          serialNumber: true,
          engineer: {
            select: {
              name: true,
            },
          },
        },
      },
    },
  });

  const isRevoked = confirmation && (confirmation.tokenRevokedAt !== null || supersededClosure(confirmation));

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white border border-border-subtle rounded-lg shadow-sm overflow-hidden">
        {/* Header */}
        <div className="bg-primary-container text-white p-6 text-center">
          <div className="w-14 h-14 bg-white rounded-full flex items-center justify-center mx-auto mb-3 p-2 shadow-sm">
            <Image unoptimized width={537} height={465} src="/logo.png" alt="AIT WORLD AUTOMATION" className="w-full h-full object-contain" />
          </div>
          <h1 className="text-xl font-extrabold tracking-tight uppercase">AIT WORLD AUTOMATION</h1>
          <p className="text-xs text-white/90 mt-0.5 font-medium">customer service portal &bull; Record Verification</p>
        </div>

        {/* Content */}
        <div className="p-6">
          {!confirmation ? (
            <div className="bg-red-50 border border-red-200 rounded-md p-6 text-center text-red-800">
              <AppIcon name="error" className="text-red-600 text-4xl mb-2" />
              <div className="font-bold text-base">Invalid or Unverified Confirmation ID</div>
              <div className="text-xs text-red-700 mt-1">The requested verification reference could not be found in our official records.</div>
            </div>
          ) : isRevoked ? (
            <div className="space-y-4">
              <div className="bg-amber-50 border border-amber-300 rounded-md p-5 text-center">
                <AppIcon name="warning" className="text-amber-600 text-4xl mb-1" />
                <div className="text-amber-900 font-bold text-lg">⚠️ VERIFICATION TOKEN REVOKED</div>
                <div className="text-amber-800 text-xs mt-1">
                  This confirmation has been revoked or superseded and is no longer valid proof.
                </div>
                {confirmation.tokenRevokedAt && (
                  <div className="text-[11px] text-amber-700 mt-2">
                    Revoked on: {new Date(confirmation.tokenRevokedAt).toLocaleString('en-IN')}
                  </div>
                )}
              </div>

              <div className="border border-border-subtle rounded-md divide-y divide-border-subtle text-sm opacity-75">
                <div className="p-3 flex flex-wrap gap-2 justify-between">
                  <span className="text-text-secondary font-medium">Ticket Number</span>
                  <span className="font-bold text-text-primary">{confirmation.ticket.ticketNumber}</span>
                </div>
                <div className="p-3 flex flex-wrap gap-2 justify-between items-center">
                  <span className="text-text-secondary font-medium">Verification Status</span>
                  <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-bold bg-red-100 text-red-800">
                    REVOKED / INVALIDATED
                  </span>
                </div>
                <div className="p-3 flex flex-wrap gap-2 justify-between">
                  <span className="text-text-secondary font-medium">Confirmation Code</span>
                  <span className="font-mono text-xs text-slate-800 line-through">{confirmation.confirmationCode}</span>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="bg-emerald-50 border border-emerald-200 rounded-md p-4 text-center">
                <AppIcon name="verified" className="text-emerald-600 text-3xl mb-1" />
                <div className="text-emerald-800 font-bold text-lg">✓ Authenticated &amp; Verified</div>
                <div className="text-emerald-700 text-xs mt-0.5">This service confirmation is genuine and officially recorded.</div>
              </div>

              <div className="border border-border-subtle rounded-md divide-y divide-border-subtle text-sm">
                <div className="p-3 flex flex-wrap gap-2 justify-between">
                  <span className="text-text-secondary font-medium">Ticket Number</span>
                  <span className="font-bold text-text-primary">{confirmation.ticket.ticketNumber}</span>
                </div>
                <div className="p-3 flex flex-wrap gap-2 justify-between">
                  <span className="text-text-secondary font-medium">Product</span>
                  <span className="font-medium text-text-primary">{confirmation.ticket.productName}</span>
                </div>
                <div className="p-3 flex flex-wrap gap-2 justify-between">
                  <span className="text-text-secondary font-medium">Serial Number</span>
                  <span className="font-mono text-slate-800">{confirmation.ticket.serialNumber}</span>
                </div>
                <div className="p-3 flex flex-wrap gap-2 justify-between">
                  <span className="text-text-secondary font-medium">Engineer</span>
                  <span className="font-medium text-text-primary">
                    {confirmation.ticket.engineer ? confirmation.ticket.engineer.name : 'AIT Service Team'}
                  </span>
                </div>
                <div className="p-3 flex flex-wrap gap-2 justify-between">
                  <span className="text-text-secondary font-medium">Completion Date</span>
                  <span className="font-medium text-text-primary">
                    {new Date(confirmation.confirmedAt).toLocaleDateString('en-IN', { dateStyle: 'medium' })}
                  </span>
                </div>
                <div className="p-3 flex flex-wrap gap-2 justify-between items-center">
                  <span className="text-text-secondary font-medium">Verification Status</span>
                  <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-bold ${
                    confirmation.actionType === 'CLOSED'
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-red-100 text-red-800'
                  }`}>
                    {confirmation.actionType === 'CLOSED' ? 'CLOSED — CUSTOMER CONFIRMED' : 'REOPENED'}
                  </span>
                </div>
                <div className="p-3 flex flex-wrap gap-2 justify-between">
                  <span className="text-text-secondary font-medium">Confirmation Code</span>
                  <span className="font-mono text-xs text-slate-800 font-bold">{confirmation.confirmationCode}</span>
                </div>
              </div>
            </div>
          )}

          <div className="mt-6 text-center">
            <Link href="/login" className="text-xs text-primary-container font-semibold hover:underline">
              ← Return to customer service portal
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
