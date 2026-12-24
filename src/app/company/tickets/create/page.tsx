'use client';

import React, { useState, useEffect, useRef, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import AppIcon from '@/components/AppIcon';
import AddEngineer from '@/components/AddEngineer';

interface Customer {
  id: string;
  customerCode: string;
  name: string;
  companyName: string;
}

interface Engineer {
  id: string;
  name: string;
  specialization: string;
}

function CreateTicketForm() {
  const [loadError, setLoadError] = useState('');
  const [formError, setFormError] = useState('');
  const [retry, setRetry] = useState(0);
  const searchParams = useSearchParams();
  const preselectedCustomerId = searchParams.get('customerId');

  const [showSearch, setShowSearch] = useState(false);
  const [customerSearch, setCustomerSearch] = useState('');
  const [engineerSearch, setEngineerSearch] = useState('');
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [engineers, setEngineers] = useState<Engineer[]>([]);
  const [loading, setLoading] = useState(true);

  // Form Fields
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const selectedCustomer = customers.find(c => c.id === selectedCustomerId);
  const [productName, setProductName] = useState('');
  const [serialNumber, setSerialNumber] = useState('');
  const [problemDescription, setProblemDescription] = useState('');
  const [priority, setPriority] = useState('Medium');
  const [engineerId, setEngineerId] = useState('');
  const [visitDate, setVisitDate] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [createdTicket, setCreatedTicket] = useState<any>(null);
  const [notifSending, setNotifSending] = useState(false);
  const [notifResult, setNotifResult] = useState<{ success: boolean; message: string } | null>(null);

  const handleSendNotification = async () => {
    if (!createdTicket) return;
    setNotifSending(true);
    setNotifResult(null);
    try {
      const res = await fetch('/api/notifications/ticket-created', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ticketId: createdTicket.id }),
      });
      const data = await res.json();
      setNotifResult(data);
    } catch (err: any) {
      setNotifResult({
        success: false,
        message: 'Failed to dispatch notification request.',
      });
    } finally {
      setNotifSending(false);
    }
  };

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    async function loadData() {
      try {
        const params = new URLSearchParams({ customer: customerSearch, engineer: engineerSearch });
        if (preselectedCustomerId) params.set('customerId', preselectedCustomerId);
        const res = await fetch('/api/tickets/options?' + params, { signal });
        const data = await res.json();
        if (!res.ok || !data.success) throw new Error();
        if (signal.aborted) return;
        const options: Customer[] = data.customers;
        setCustomers(old => [...old.filter(c => c.id === selectedCustomerId && !options.some(o => o.id === c.id)), ...options]);
        setEngineers(old => [...old.filter(e => e.id === engineerId && !data.engineers.some((o: Engineer) => o.id === e.id)), ...data.engineers]);
        const found = options.find(c => c.id === preselectedCustomerId);
        if (loading && !selectedCustomerId && found) {
          setSelectedCustomerId(found.id);
        }
        setLoadError('');
      } catch {
        if (!signal.aborted) setLoadError('Could not load customers or engineers.');
      } finally {
        if (!signal.aborted) setLoading(false);
      }
    }
    const timer = setTimeout(loadData, loading ? 0 : 250);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [preselectedCustomerId, retry, customerSearch, engineerSearch, selectedCustomerId, engineerId, loading]);

  const submission = useRef<{ body: string; key: string } | null>(null);
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || loading || loadError) return;
    setFormError('');
    if (!selectedCustomerId) {
      setFormError('Please select a customer.');
      return;
    }
    setSubmitting(true);
    try {
      const body = JSON.stringify({ customerId: selectedCustomerId, productName, serialNumber,
        problemDescription, priority, engineerId, visitDate });
      if (submission.current?.body !== body) submission.current = { body, key: crypto.randomUUID() };
      const res = await fetch('/api/tickets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': submission.current.key },
        body,
      });
      const data = await res.json();
      if (res.ok && data.success && data.ticket) {
        submission.current = null;
        setCreatedTicket(data.ticket);
      } else {
        setFormError(data.message || 'Failed to create ticket.');
      }
    } catch (err) {
      console.error(err);
      setFormError('Could not confirm creation. Check tickets before retrying.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <p role="status" className="p-6 text-center">Loading customers and engineers...</p>;
  if (loadError) return (
    <div role="alert" className="p-6 text-center">
      {loadError} <button className="btn-secondary" onClick={() => { setLoading(true); setRetry(v => v + 1); }}>Retry</button>
    </div>
  );

  if (createdTicket) {
    return (
      <div className="max-w-xl mx-auto py-8">
        <div className="card-container bg-white text-center p-4 sm:p-8 space-y-6 break-words">
          <div className="w-14 h-14 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto">
            <AppIcon name="check_circle" className="text-4xl" />
          </div>
          <h2 className="text-2xl font-bold text-text-primary">Ticket Created Successfully</h2>
          
          <div className="bg-slate-50 border border-border-subtle p-4 rounded text-center space-y-1">
            <div className="text-xs text-text-secondary uppercase font-semibold">Generated Unique Ticket ID</div>
            <div className="text-xl sm:text-3xl break-all font-mono font-extrabold text-primary-container">
              {createdTicket.ticketNumber}
            </div>
            <div className="text-xs text-slate-500">
              Customer: <strong>{createdTicket.customer.companyName}</strong> ({createdTicket.customer.customerCode})
            </div>
          </div>

          {notifResult && (
            <div
              className={`p-3 rounded text-xs font-medium text-left ${
                notifResult.success
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                  : 'bg-amber-50 text-amber-800 border border-amber-200'
              }`}
            >
              <strong>{notifResult.success ? '✓ Dispatched:' : '⚠️ Notice:'}</strong> {notifResult.message}
            </div>
          )}

          <div className="flex flex-col sm:flex-row justify-center gap-3 pt-2">
            <button
              onClick={handleSendNotification}
              disabled={notifSending}
              className="btn-secondary"
            >
              <AppIcon name="notifications_active" className="text-base" />
              {notifSending ? 'Dispatching Notification...' : 'Send Customer Notification'}
            </button>
            <Link href={`/company/tickets/${createdTicket.id}`} className="btn-primary">
              View Ticket Details
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      {/* Top Banner */}
      <div className="flex items-center justify-between border-b border-border-subtle pb-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-text-secondary mb-1">
            <Link href="/company" className="hover:underline">Dashboard</Link>
            <span>/</span>
            <Link href="/company/tickets" className="hover:underline">Tickets</Link>
            <span>/</span>
            <span>Create</span>
          </div>
          <h1 className="text-2xl font-bold text-text-primary tracking-tight">Create Service Ticket</h1>
        </div>
      </div>

      <form aria-describedby={formError ? "ticket-error" : undefined} onSubmit={handleSubmit} className="card-container bg-white p-6 space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pb-4 border-b border-border-subtle">
          <div className="md:col-span-3 min-w-0">
            <div className="flex flex-wrap items-center justify-between mb-1 gap-2">
              <label htmlFor="field-1" className="block text-xs font-semibold text-text-secondary">Customer Name *</label>
              <button type="button" aria-expanded={showSearch} aria-controls="customer-filter"
                className="text-xs text-primary-container font-semibold hover:underline"
                onClick={() => { setShowSearch(!showSearch); setCustomerSearch(''); }}>
                {showSearch ? 'Clear and hide search' : 'Search customers'}
              </button>
            </div>
            <input id="customer-filter" type="search" hidden={!showSearch} aria-label="Search customers"
              className="mb-2 w-full rounded border p-2 text-sm" value={customerSearch}
              placeholder="Name, franchisee or customer code" onChange={e => setCustomerSearch(e.target.value)} />
            <select id="field-1"
              required
              value={selectedCustomerId}
              onChange={(e) => setSelectedCustomerId(e.target.value)}
              className="w-full p-2.5 border border-border-subtle rounded text-sm bg-white font-medium"
            >
              <option value="">-- Select Existing Customer --</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} - {c.companyName} ({c.customerCode})
                </option>
              ))}
            </select>
            <div className="mt-1 text-xs text-slate-500">
              Need a new customer?{' '}
              <Link href="/company/customers/create?from=ticket" className="text-primary-container font-semibold hover:underline">
                Create New Customer →
              </Link>
            </div>
          </div>
          <label className="block text-xs font-semibold text-text-secondary md:col-span-2">
            Franchisee Name (Auto-Filled)
            <input readOnly value={selectedCustomer?.companyName ?? ''} placeholder="Select a customer above"
              className="mt-1 w-full p-2.5 border border-border-subtle rounded text-sm bg-slate-100 text-text-primary" />
          </label>
          <label className="block text-xs font-semibold text-text-secondary">
            Customer ID (Auto-Filled)
            <input readOnly value={selectedCustomer?.customerCode ?? ''} placeholder="CUS-XXXXXX"
              className="mt-1 w-full p-2.5 border border-border-subtle rounded text-sm font-mono font-bold bg-slate-100 text-primary-container" />
          </label>

        </div>

        {/* Product & Problem Details */}
        <div className="space-y-4">
          <h3 className="text-sm font-bold text-text-primary uppercase tracking-wider">Product &amp; Issue Details</h3>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="field-3" className="block text-xs font-semibold text-text-secondary mb-1">Product Name *</label>
              <input id="field-3"
                type="text"
                required
                value={productName}
                onChange={(e) => setProductName(e.target.value)}
                placeholder="e.g. Industrial Pump X200"
                className="w-full p-2 border border-border-subtle rounded text-sm"
              />
            </div>
            <div>
              <label htmlFor="field-4" className="block text-xs font-semibold text-text-secondary mb-1">Serial Number / Asset Tag</label>
              <input id="field-4"
                type="text"
                value={serialNumber}
                onChange={(e) => setSerialNumber(e.target.value)}
                placeholder="e.g. PX200-77821"
                className="w-full p-2 border border-border-subtle rounded text-sm font-mono"
              />
            </div>
          </div>

          <div>
            <label htmlFor="field-5" className="block text-xs font-semibold text-text-secondary mb-1">Problem Description *</label>
            <textarea id="field-5"
              required
              rows={3}
              value={problemDescription}
              onChange={(e) => setProblemDescription(e.target.value)}
              placeholder="Describe the issue reported by the customer..."
              className="w-full p-2 border border-border-subtle rounded text-sm"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label htmlFor="field-6" className="block text-xs font-semibold text-text-secondary mb-1">Priority</label>
              <select id="field-6"
                value={priority}
                onChange={(e) => setPriority(e.target.value)}
                className="w-full p-2 border border-border-subtle rounded text-sm bg-white"
              >
                <option value="Low">Low</option>
                <option value="Medium">Medium</option>
                <option value="High">High</option>
                <option value="Critical">Critical</option>
              </select>
            </div>
            <div>
              <label className="block mb-3 text-xs font-semibold">Find engineer
                <input type="search" className="mt-1 block w-full rounded border p-2 text-sm" value={engineerSearch}
                  placeholder="Name, specialization or franchisee code" onChange={e => setEngineerSearch(e.target.value)} />
              </label>
              <div className="flex flex-wrap items-center justify-between gap-1 mb-1">
                <label htmlFor="assign-engineer" className="text-xs font-semibold text-text-secondary">Assign Engineer</label>
                <AddEngineer onCreated={engineer => {
                  setEngineers(list => [...list, engineer].sort((a, b) => a.name.localeCompare(b.name)));
                  setEngineerId(engineer.id);
                }} />
              </div>
              <select
                id="assign-engineer"
                value={engineerId}
                onChange={(e) => setEngineerId(e.target.value)}
                className="w-full p-2 border border-border-subtle rounded text-sm bg-white"
              >
                <option value="">-- Unassigned --</option>
                {engineers.map((eng) => (
                  <option key={eng.id} value={eng.id}>
                    {eng.name} ({eng.specialization})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="field-7" className="block text-xs font-semibold text-text-secondary mb-1">Scheduled Visit Date</label>
              <input id="field-7"
                type="date"
                value={visitDate}
                onChange={(e) => setVisitDate(e.target.value)}
                className="w-full p-2 border border-border-subtle rounded text-sm"
              />
            </div>
          </div>
        </div>

        {/* Submit Actions */}
        <div className="pt-4 border-t border-border-subtle flex flex-wrap justify-end gap-3">
          <Link href="/company/tickets" className="btn-secondary">
            Cancel
          </Link>
          {formError && <p id="ticket-error" role="alert" className="w-full text-sm text-red-700">{formError}</p>}
          <button type="submit" disabled={submitting} className="btn-primary">
            {submitting ? 'Generating Ticket...' : 'Create Ticket'}
          </button>
        </div>
      </form>
    </div>
  );
}

export default function CreateTicketPage() {
  return (
    <Suspense fallback={<div className="text-center py-12 text-slate-500">Loading ticket creation form...</div>}>
      <CreateTicketForm />
    </Suspense>
  );
}
