'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';

export default function CustomerTicketReviewPage({ params: pendingParams }: { params: Promise<{ id: string }> }) {
  const params = React.use(pendingParams);
  const { id } = params;

  const [ticket, setTicket] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  // Modals state
  const [showCloseModal, setShowCloseModal] = useState(false);
  const [showReopenModal, setShowReopenModal] = useState(false);

  // Close Flow State
  const [closeConfirmedCheckbox, setCloseConfirmedCheckbox] = useState(false);
  const [closeOtpSent, setCloseOtpSent] = useState(false);
  const [closeOtpInput, setCloseOtpInput] = useState('');
  const [closeDevOtp, setCloseDevOtp] = useState<string | null>(null);
  const [submittingClose, setSubmittingClose] = useState(false);

  // Reopen Flow State
  const [reopenReason, setReopenReason] = useState('Problem still exists');
  const [reopenComments, setReopenComments] = useState('');
  const [submittingReopen, setSubmittingReopen] = useState(false);

  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    async function load() {
      try {
        const res = await fetch('/api/tickets/' + encodeURIComponent(id), { signal });
        const data = await res.json();
        if (!signal.aborted) setTicket(data.success ? data.ticket : null);
      } catch (error) {
        if (!signal.aborted) console.error(error);
      } finally {
        if (!signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [id, revision]);

  const handleSendCloseOtp = async () => {
    if (!closeConfirmedCheckbox) {
      alert('Please check the confirmation checkbox first.');
      return;
    }
    try {
      const res = await fetch('/api/auth/otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'send', target: ticket.customer.customerCode }),
      });
      const data = await res.json();
      if (data.success) {
        setCloseDevOtp(data.devOtp || null);
        setCloseOtpSent(true);
      }
    } catch (err) {
      console.error(err);
      alert('Error sending OTP');
    }
  };

  const handleConfirmCloseTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!closeOtpInput.trim()) return;
    setSubmittingClose(true);
    try {
      const res = await fetch(`/api/tickets/${id}/close`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          otp: closeOtpInput,
          customerName: ticket.customer.name,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setShowCloseModal(false);
        setRevision(value => value + 1);
      } else {
        alert(data.message || 'Verification failed');
      }
    } catch (err) {
      console.error(err);
      alert('Error closing ticket');
    } finally {
      setSubmittingClose(false);
    }
  };

  const handleReopenTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingReopen(true);
    try {
      const res = await fetch(`/api/tickets/${id}/reopen`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reopenReason,
          reopenComments,
          customerName: ticket.customer.name,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setShowReopenModal(false);
        setRevision(value => value + 1);
      } else {
        alert(data.message || 'Failed to reopen ticket');
      }
    } catch (err) {
      console.error(err);
      alert('Error reopening ticket');
    } finally {
      setSubmittingReopen(false);
    }
  };

  if (loading) {
    return (
      <div className="text-center py-12">
        <div className="w-10 h-10 border-4 border-primary-container border-t-transparent rounded-full animate-spin mx-auto mb-2"></div>
        <p className="text-sm text-slate-500">Loading ticket details...</p>
      </div>
    );
  }

  if (!ticket) {
    return (
      <div className="text-center py-12">
        <h2 className="text-xl font-bold text-red-700">Ticket Not Found</h2>
        <Link href="/customer" className="btn-secondary inline-flex mt-4">
          ← Back to My Tickets
        </Link>
      </div>
    );
  }

  const latestRes = ticket.resolutions[0];
  const latestConf = ticket.confirmations[0];

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border-subtle pb-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-text-secondary mb-1">
            <Link href="/customer" className="hover:underline">My Tickets</Link>
            <span>/</span>
            <span className="font-mono">{ticket.ticketNumber}</span>
          </div>
          <h1 className="text-2xl font-bold text-text-primary tracking-tight flex items-center gap-3">
            <span>Ticket {ticket.ticketNumber}</span>
          </h1>
        </div>

        <div>
          {ticket.status === 'CLOSED' ? (
            <div className="flex items-center gap-3">
              <span className="px-3 py-1 rounded text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                CLOSED — CUSTOMER CONFIRMED
              </span>
              <Link
                href={`/service-closure-report/${ticket.id}`}
                target="_blank"
                className="btn-primary text-xs"
              >
                <span className="material-symbols-outlined text-sm">picture_as_pdf</span>
                Download Closure PDF
              </Link>
            </div>
          ) : ticket.status === 'AWAITING_CUSTOMER' ? (
            <span className="px-3 py-1 rounded text-xs font-bold bg-orange-100 text-orange-900 border border-orange-300 animate-pulse">
              ACTION REQUIRED: AWAITING YOUR CONFIRMATION
            </span>
          ) : ticket.status === 'REOPENED' ? (
            <span className="px-3 py-1 rounded text-xs font-bold bg-red-100 text-red-800 border border-red-300">
              REOPENED BY YOU
            </span>
          ) : (
            <span className="px-3 py-1 rounded text-xs font-bold bg-amber-100 text-amber-800">
              {ticket.status.replace('_', ' ')}
            </span>
          )}
        </div>
      </div>

      {/* Ticket Details */}
      <div className="card-container bg-white space-y-4">
        <h2 className="text-base font-bold text-text-primary border-b border-border-subtle pb-2 uppercase tracking-wide">
          Service Request Summary
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
          <div>
            <span className="text-xs font-semibold text-text-secondary uppercase block">Customer ID</span>
            <span className="font-mono font-bold text-primary-container">{ticket.customer.customerCode}</span>
          </div>

          <div>
            <span className="text-xs font-semibold text-text-secondary uppercase block">Product Name</span>
            <span className="font-medium text-text-primary">{ticket.productName}</span>
            <span className="text-xs font-mono text-slate-500 block">S/N: {ticket.serialNumber}</span>
          </div>

          <div>
            <span className="text-xs font-semibold text-text-secondary uppercase block">Assigned Engineer</span>
            <span className="font-medium text-text-primary">{ticket.engineer ? ticket.engineer.name : 'Unassigned'}</span>
          </div>
        </div>

        <div className="pt-2">
          <span className="text-xs font-semibold text-text-secondary uppercase block mb-1">Problem Reported</span>
          <div className="p-3 bg-slate-50 border border-border-subtle rounded text-sm text-text-primary">
            {ticket.problemDescription}
          </div>
        </div>
      </div>

      {/* Engineer Service Report */}
      {latestRes && (
        <div className="card-container bg-white space-y-4 border-l-4 border-l-primary-container">
          <div className="flex justify-between items-center border-b border-border-subtle pb-2">
            <h2 className="text-base font-bold text-text-primary uppercase tracking-wide flex items-center gap-2">
              <span className="material-symbols-outlined text-primary-container">handyman</span>
              Engineer Service Report
            </h2>
            <span className="text-xs text-text-secondary">
              Submitted: {new Date(latestRes.submittedAt).toLocaleString('en-IN')}
            </span>
          </div>

          <div className="space-y-3 text-sm">
            <div>
              <span className="text-xs font-semibold text-text-secondary uppercase block mb-1">Diagnosis</span>
              <div className="font-medium text-text-primary bg-slate-50 p-3 rounded border border-border-subtle">
                {latestRes.diagnosis}
              </div>
            </div>

            <div>
              <span className="text-xs font-semibold text-text-secondary uppercase block mb-1">Work Performed</span>
              <div className="font-medium text-text-primary bg-slate-50 p-3 rounded border border-border-subtle leading-relaxed">
                {latestRes.workPerformed}
              </div>
            </div>

            {latestRes.partsUsed && (
              <div>
                <span className="text-xs font-semibold text-text-secondary uppercase block mb-1">Parts Replaced</span>
                <div className="font-mono text-xs text-slate-800 bg-slate-50 p-2.5 rounded border border-border-subtle">
                  {latestRes.partsUsed}
                </div>
              </div>
            )}

            {latestRes.engineerNotes && (
              <div>
                <span className="text-xs font-semibold text-text-secondary uppercase block mb-1">Engineer Notes</span>
                <div className="italic text-text-secondary bg-slate-50 p-2.5 rounded border border-border-subtle">
                  &ldquo;{latestRes.engineerNotes}&rdquo;
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Customer Confirmation Action Box (When AWAITING_CUSTOMER) */}
      {ticket.status === 'AWAITING_CUSTOMER' && (
        <div className="card-container bg-amber-50/80 border-2 border-amber-300 p-6 space-y-4 text-center">
          <div className="space-y-1">
            <span className="material-symbols-outlined text-amber-800 text-3xl">help</span>
            <h3 className="text-lg font-bold text-amber-950">Has your service issue been resolved?</h3>
            <p className="text-xs text-amber-900 max-w-lg mx-auto">
              Please review the engineer&apos;s service report above and confirm if the service has been completed satisfactorily.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row justify-center gap-4 pt-2">
            <button
              onClick={() => {
                setCloseConfirmedCheckbox(false);
                setCloseOtpSent(false);
                setCloseOtpInput('');
                setShowCloseModal(true);
              }}
              className="bg-emerald-700 hover:bg-emerald-800 text-white font-bold px-5 py-3 rounded-md transition-colors flex items-center justify-center gap-2 text-sm shadow-sm"
            >
              <span className="material-symbols-outlined text-base">check_circle</span>
              Service Resolved — Close Ticket
            </button>

            <button
              onClick={() => setShowReopenModal(true)}
              className="bg-red-700 hover:bg-red-800 text-white font-bold px-5 py-3 rounded-md transition-colors flex items-center justify-center gap-2 text-sm shadow-sm"
            >
              <span className="material-symbols-outlined text-base">replay</span>
              Problem Not Resolved — Reopen Ticket
            </button>
          </div>
        </div>
      )}

      {/* Closed Proof Card */}
      {ticket.status === 'CLOSED' && latestConf && (
        <div className="card-container bg-emerald-50/80 border border-emerald-300 p-6 space-y-3">
          <div className="flex justify-between items-center border-b border-emerald-200 pb-2">
            <h3 className="text-base font-bold text-emerald-900 uppercase tracking-tight flex items-center gap-2">
              <span className="material-symbols-outlined text-emerald-600">verified</span>
              CLOSED — CUSTOMER CONFIRMED
            </h3>
            <Link
              href={`/service-closure-report/${ticket.id}`}
              target="_blank"
              className="btn-primary text-xs"
            >
              <span className="material-symbols-outlined text-sm">picture_as_pdf</span>
              Closure PDF
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div>
              <span className="text-emerald-800 font-semibold block uppercase">Closed By</span>
              <span className="font-bold text-slate-900">{latestConf.closedBy}</span>
            </div>
            <div>
              <span className="text-emerald-800 font-semibold block uppercase">Verification Method</span>
              <span className="font-medium text-slate-900">{latestConf.verificationMethod} Verified</span>
            </div>
            <div>
              <span className="text-emerald-800 font-semibold block uppercase">Confirmation ID</span>
              <span className="font-mono font-bold text-primary-container">{latestConf.confirmationCode}</span>
            </div>
          </div>
        </div>
      )}

      {/* CLOSE TICKET MODAL */}
      {showCloseModal && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
          <div className="bg-white max-w-lg w-full rounded-lg shadow-2xl border border-border-subtle p-6 space-y-5">
            <div className="flex justify-between items-center border-b border-border-subtle pb-3">
              <h3 className="text-lg font-bold text-text-primary flex items-center gap-2">
                <span className="material-symbols-outlined text-emerald-600">verified_user</span>
                CONFIRM SERVICE COMPLETION
              </h3>
              <button onClick={() => setShowCloseModal(false)} className="text-slate-400 hover:text-slate-600">
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <p className="text-xs text-text-secondary leading-relaxed">
              Please confirm that the service described above has been completed and your service issue has been resolved satisfactorily.
            </p>

            {/* Checkbox */}
            <div className="bg-slate-50 p-3 rounded border border-border-subtle flex items-start gap-3">
              <input
                type="checkbox"
                id="closeCheckbox"
                checked={closeConfirmedCheckbox}
                onChange={(e) => setCloseConfirmedCheckbox(e.target.checked)}
                className="mt-0.5 w-4 h-4 text-primary-container rounded border-slate-300"
              />
              <label htmlFor="closeCheckbox" className="text-xs font-semibold text-text-primary cursor-pointer select-none">
                I confirm that the service has been completed and the reported issue is resolved.
              </label>
            </div>

            {/* OTP Section */}
            {!closeOtpSent ? (
              <button
                type="button"
                disabled={!closeConfirmedCheckbox}
                onClick={handleSendCloseOtp}
                className="btn-primary w-full py-2.5 disabled:opacity-50"
              >
                Send Verification OTP Code
              </button>
            ) : (
              <form onSubmit={handleConfirmCloseTicket} className="space-y-4 pt-2 border-t border-border-subtle">
                <div className="bg-blue-50 border border-blue-200 p-2.5 rounded text-center text-xs text-blue-900">
                  Verification OTP sent to your Customer ID <strong className="font-mono">{ticket.customer.customerCode}</strong>
                </div>

                {closeDevOtp && (
                  <div className="p-2 bg-amber-50 border border-amber-300 rounded text-center text-xs text-amber-900">
                    🔑 Active Demo OTP: <strong className="font-mono font-bold text-sm bg-white px-2 py-0.5 rounded border">{closeDevOtp}</strong>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-text-secondary mb-1 uppercase tracking-wider text-center">
                    Enter 6-Digit OTP Code
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={6}
                    value={closeOtpInput}
                    onChange={(e) => setCloseOtpInput(e.target.value)}
                    placeholder="123456"
                    className="w-full text-center tracking-widest text-xl font-mono p-2 border border-border-subtle rounded focus:outline-none focus:border-primary-container font-bold"
                  />
                </div>

                <div className="flex justify-end gap-3 pt-2">
                  <button type="button" onClick={() => setShowCloseModal(false)} className="btn-secondary">
                    Cancel
                  </button>
                  <button type="submit" disabled={submittingClose} className="btn-primary">
                    {submittingClose ? 'Confirming Closure...' : 'Confirm & Close Ticket'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* REOPEN TICKET MODAL */}
      {showReopenModal && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
          <div className="bg-white max-w-lg w-full rounded-lg shadow-2xl border border-border-subtle p-6 space-y-5">
            <div className="flex justify-between items-center border-b border-border-subtle pb-3">
              <h3 className="text-lg font-bold text-red-700 flex items-center gap-2">
                <span className="material-symbols-outlined text-red-600">replay</span>
                REOPEN SERVICE TICKET
              </h3>
              <button onClick={() => setShowReopenModal(false)} className="text-slate-400 hover:text-slate-600">
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <form onSubmit={handleReopenTicket} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-text-secondary mb-2 uppercase tracking-wider">
                  Why are you reopening this ticket? *
                </label>
                <div className="space-y-2 text-sm">
                  {[
                    'Problem still exists',
                    'Same problem came back',
                    'Service was incomplete',
                    'Other',
                  ].map((opt) => (
                    <label key={opt} className="flex items-center gap-2 p-2 rounded border border-border-subtle hover:bg-slate-50 cursor-pointer">
                      <input
                        type="radio"
                        name="reopenReason"
                        value={opt}
                        checked={reopenReason === opt}
                        onChange={(e) => setReopenReason(e.target.value)}
                        className="text-primary-container"
                      />
                      <span>{opt}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-text-secondary mb-1 uppercase tracking-wider">
                  Additional Comments
                </label>
                <textarea
                  rows={3}
                  value={reopenComments}
                  onChange={(e) => setReopenComments(e.target.value)}
                  placeholder="Provide any additional details for the support team..."
                  className="w-full p-2.5 border border-border-subtle rounded text-sm"
                />
              </div>

              <div className="p-2.5 bg-slate-50 border border-slate-200 rounded text-xs text-slate-600">
                ℹ️ Previous engineer resolution and history will remain fully preserved.
              </div>

              <div className="flex justify-end gap-3 pt-2 border-t border-border-subtle">
                <button type="button" onClick={() => setShowReopenModal(false)} className="btn-secondary">
                  Cancel
                </button>
                <button type="submit" disabled={submittingReopen} className="bg-red-700 hover:bg-red-800 text-white font-bold px-4 py-2 rounded text-sm">
                  {submittingReopen ? 'Reopening Ticket...' : 'Reopen Ticket'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
