'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import AppIcon from '@/components/AppIcon';

export default function EngineerServiceResolutionPage({ params: pendingParams }: { params: Promise<{ id: string }> }) {
  const params = React.use(pendingParams);
  const { id } = params;
  const router = useRouter();

  const [ticket, setTicket] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  // Resolution Form Fields
  const [diagnosis, setDiagnosis] = useState('');
  const [workPerformed, setWorkPerformed] = useState('');
  const [partsUsed, setPartsUsed] = useState('');
  const [engineerNotes, setEngineerNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedSuccess, setSubmittedSuccess] = useState(false);
  const [startingWork, setStartingWork] = useState(false);

  const handleStartWork = async () => {
    setStartingWork(true);
    try {
      const res = await fetch(`/api/tickets/${id}/start`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });
      const data = await res.json();
      if (data.success) {
        setTicket(data.ticket);
      } else {
        alert(data.error || data.message || 'Failed to start ticket');
      }
    } catch (err) {
      console.error(err);
      alert('Network error while starting ticket');
    } finally {
      setStartingWork(false);
    }
  };

  useEffect(() => {
    async function loadTicket() {
      try {
        const res = await fetch(`/api/tickets/${id}`);
        const data = await res.json();
        if (data.success) {
          setTicket(data.ticket);
          if (data.ticket.resolutions && data.ticket.resolutions.length > 0) {
            const latest = data.ticket.resolutions[0];
            setDiagnosis(latest.diagnosis || '');
            setWorkPerformed(latest.workPerformed || '');
            setPartsUsed(latest.partsUsed || '');
            setEngineerNotes(latest.engineerNotes || '');
          }
        }
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    }
    loadTicket();
  }, [id]);

  const handleSubmitResolution = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch(`/api/tickets/${id}/resolution`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          diagnosis,
          workPerformed,
          partsUsed,
          engineerNotes,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setSubmittedSuccess(true);
        setTicket(data.ticket);
      } else {
        alert(data.message || 'Failed to submit resolution');
      }
    } catch (err) {
      console.error(err);
      alert('Error submitting resolution');
    } finally {
      setSubmitting(false);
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
        <Link href="/engineer" className="btn-secondary inline-flex mt-4">
          ← Back to My Tickets
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border-subtle pb-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-text-secondary mb-1">
            <Link href="/engineer" className="hover:underline">My Tickets</Link>
            <span>/</span>
            <span className="font-mono">{ticket.ticketNumber}</span>
          </div>
          <h1 className="text-2xl font-bold text-text-primary tracking-tight flex items-center gap-3">
            <span>Ticket {ticket.ticketNumber}</span>
            <span className="text-sm font-semibold uppercase text-text-secondary bg-slate-100 px-2.5 py-1 rounded">
              Service Resolution
            </span>
          </h1>
        </div>

        <div className="flex items-center gap-2">
          {ticket.status === 'AWAITING_CUSTOMER' ? (
            <span className="px-3 py-1 rounded text-xs font-bold bg-orange-100 text-orange-900 border border-orange-300">
              AWAITING CUSTOMER CONFIRMATION
            </span>
          ) : ticket.status === 'CLOSED' ? (
            <span className="px-3 py-1 rounded text-xs font-bold bg-emerald-100 text-emerald-800">
              CLOSED — CUSTOMER CONFIRMED
            </span>
          ) : (
            <span className="px-3 py-1 rounded text-xs font-bold bg-amber-100 text-amber-800">
              {ticket.status.replace('_', ' ')}
            </span>
          )}
        </div>
      </div>

      {/* Ticket Overview Card */}
      <div className="card-container bg-white space-y-4">
        <h2 className="text-base font-bold text-text-primary border-b border-border-subtle pb-2 uppercase tracking-wide">
          Customer &amp; Service Information
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
          <div>
            <span className="text-xs font-semibold text-text-secondary uppercase block">Customer / Company</span>
            <span className="font-bold text-text-primary">{ticket.customer.companyName}</span>
            <span className="text-xs font-mono text-primary-container block">{ticket.customer.customerCode}</span>
          </div>

          <div>
            <span className="text-xs font-semibold text-text-secondary uppercase block">Product &amp; Serial</span>
            <span className="font-medium text-text-primary">{ticket.productName}</span>
            <span className="text-xs font-mono text-slate-500 block">S/N: {ticket.serialNumber}</span>
          </div>

          <div>
            <span className="text-xs font-semibold text-text-secondary uppercase block">Service Visit Date</span>
            <span className="font-medium text-text-primary">{ticket.visitDate || 'Today'}</span>
          </div>
        </div>

        <div className="pt-2">
          <span className="text-xs font-semibold text-text-secondary uppercase block mb-1">Customer Problem Description</span>
          <div className="p-3 bg-slate-50 border border-border-subtle rounded text-sm text-text-primary">
            {ticket.problemDescription}
          </div>
        </div>
      </div>

      {/* Start Work Banner for ASSIGNED or REOPENED status */}
      {(ticket.status === 'ASSIGNED' || ticket.status === 'REOPENED') && (
        <div className="card-container bg-blue-50/80 border border-blue-300 p-5 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div>
            <h3 className="font-bold text-blue-900 text-base flex items-center gap-2">
              <AppIcon name="play_circle" className="text-blue-700" />
              Ready to begin diagnostics or service?
            </h3>
            <p className="text-xs text-blue-800 mt-1">
              Ticket is currently <strong>{ticket.status}</strong>. Start work to move this ticket to <strong>IN PROGRESS</strong> before submitting resolution details.
            </p>
          </div>
          <button
            type="button"
            disabled={startingWork}
            onClick={handleStartWork}
            className="btn-primary sm:whitespace-nowrap px-5 py-2.5 shadow-sm"
          >
            {startingWork ? 'Starting...' : 'Start Work (IN PROGRESS) →'}
          </button>
        </div>
      )}

      {/* Engineer Service Resolution Form */}
      {submittedSuccess || ticket.status === 'AWAITING_CUSTOMER' ? (
        <div className="card-container bg-orange-50/70 border border-orange-300 p-6 text-center space-y-4">
          <div className="w-12 h-12 bg-orange-100 text-orange-700 rounded-full flex items-center justify-center mx-auto">
            <AppIcon name="hourglass_top" className="text-3xl" />
          </div>
          <h2 className="text-xl font-bold text-orange-950">Resolution Submitted Successfully</h2>
          <p className="text-sm text-orange-900 max-w-lg mx-auto leading-relaxed">
            Status updated to <strong>AWAITING CUSTOMER</strong>. The ticket has been sent to the customer for OTP confirmation.
          </p>
          <div className="text-xs text-slate-600 bg-white p-4 rounded border border-orange-200 text-left space-y-2">
            <div><strong>Diagnosis:</strong> {diagnosis}</div>
            <div><strong>Work Performed:</strong> {workPerformed}</div>
            {partsUsed && <div><strong>Parts Used:</strong> {partsUsed}</div>}
            {engineerNotes && <div><strong>Engineer Notes:</strong> {engineerNotes}</div>}
          </div>
          <div className="pt-2 flex justify-center gap-3">
            <Link href="/engineer" className="btn-secondary">
              ← Return to My Tickets
            </Link>
          </div>
        </div>
      ) : ticket.status === 'IN_PROGRESS' ? (
        <form onSubmit={handleSubmitResolution} className="card-container bg-white p-6 space-y-5">
          <div className="border-b border-border-subtle pb-3">
            <h2 className="text-base font-bold text-text-primary uppercase tracking-wide flex items-center gap-2">
              <AppIcon name="build" className="text-primary-container" />
              Service Resolution Entry
            </h2>
            <p className="text-xs text-text-secondary">
              Record diagnosis and work performed. Submitting will set status to AWAITING CUSTOMER.
            </p>
          </div>

          <div>
            <label htmlFor="field-1" className="block text-xs font-semibold text-text-secondary mb-1">
              Diagnosis *
            </label>
            <textarea id="field-1"
              required
              rows={2}
              value={diagnosis}
              onChange={(e) => setDiagnosis(e.target.value)}
              placeholder="e.g. Motor winding failure due to voltage surge."
              className="w-full p-2.5 border border-border-subtle rounded text-sm focus:outline-none focus:border-primary-container"
            />
          </div>

          <div>
            <label htmlFor="field-2" className="block text-xs font-semibold text-text-secondary mb-1">
              Work Performed *
            </label>
            <textarea id="field-2"
              required
              rows={4}
              value={workPerformed}
              onChange={(e) => setWorkPerformed(e.target.value)}
              placeholder="e.g. Replaced defective motor assembly M200. Calibrated torque and pressure output. Tested for 45 minutes under full load."
              className="w-full p-2.5 border border-border-subtle rounded text-sm focus:outline-none focus:border-primary-container"
            />
          </div>

          <div>
            <label htmlFor="field-3" className="block text-xs font-semibold text-text-secondary mb-1">
              Parts / Components Used (Optional)
            </label>
            <input id="field-3"
              type="text"
              value={partsUsed}
              onChange={(e) => setPartsUsed(e.target.value)}
              placeholder="e.g. AIT Motor Assembly Unit M200 (SKU: MTR-X200-99)"
              className="w-full p-2.5 border border-border-subtle rounded text-sm font-mono"
            />
          </div>

          <div>
            <label htmlFor="field-4" className="block text-xs font-semibold text-text-secondary mb-1">
              Engineer Recommendations &amp; Notes (Optional)
            </label>
            <textarea id="field-4"
              rows={2}
              value={engineerNotes}
              onChange={(e) => setEngineerNotes(e.target.value)}
              placeholder="e.g. System operating normally. Recommended installing line 3 surge suppressor."
              className="w-full p-2.5 border border-border-subtle rounded text-sm"
            />
          </div>

          <div className="p-3 bg-blue-50 border border-blue-200 rounded text-xs text-blue-900 flex items-center gap-2">
            <AppIcon name="info" className="text-blue-600" />
            <span>
              <strong>Note:</strong> Engineers cannot close tickets directly. Submitting resolution will request customer OTP verification.
            </span>
          </div>

          <div className="pt-3 border-t border-border-subtle flex justify-end gap-3">
            <Link href="/engineer" className="btn-secondary">
              Cancel
            </Link>
            <button
              type="submit"
              disabled={submitting}
              className="btn-primary"
            >
              <AppIcon name="send" className="text-sm" />
              {submitting ? 'Submitting Resolution...' : 'Submit Resolution'}
            </button>
          </div>
        </form>
      ) : ticket.status === 'CLOSED' ? (
        <section className="card-container space-y-2 p-5">
          <h2 className="font-semibold">Completed service</h2>
          <p>{diagnosis}</p>
          <p>{workPerformed || 'No resolution recorded.'}</p>
          <Link className="btn-secondary" href={'/service-closure-report/' + ticket.id}>View closure report</Link>
        </section>
      ) : null}
    </div>
  );
}
