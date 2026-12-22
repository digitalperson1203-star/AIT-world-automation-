'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import AppIcon from '@/components/AppIcon';

interface Customer {
  id: string;
  customerCode: string;
  name: string;
  companyName: string;
  mobile: string;
  email: string;
  otpEligible: boolean;
  otpSetupMissing: boolean;
  otpTestMode: boolean;
  address: string;
  createdAt: string;
  tickets: any[];
}

export default function CustomerManagementPage() {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);

  // New Customer Form State
  const [name, setName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [createdCustomer, setCreatedCustomer] = useState<Customer | null>(null);

  const [formError, setFormError] = useState('');
  const [listError, setListError] = useState('');
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const dialog = React.useRef<HTMLDialogElement>(null);
  const closeModal = useCallback(() => {
    if (!submitting) setShowAddModal(false);
  }, [submitting]);

  useEffect(() => {
    if (!showAddModal) return;
    const node = dialog.current!;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    node.showModal();
    return () => {
      node.close();
      document.body.style.overflow = overflow;
    };
  }, [showAddModal]);

  useEffect(() => {
    if (createdCustomer) {
      dialog.current?.querySelector<HTMLButtonElement>('button')?.focus();
      dialog.current?.scrollTo(0, 0);
    }
  }, [createdCustomer]);

  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    async function load() {
      try {
        const res = await fetch('/api/customers?page=' + page + '&query=' + encodeURIComponent(searchQuery), { signal });
        const data = await res.json();
        if (signal.aborted) return;
        if (!res.ok || !data.success) throw new Error();
        setListError('');
        setCustomers(data.customers);
        setPages(Math.max(1, data.pagination.totalPages));
      } catch {
        if (!signal.aborted) setListError('Could not load customers. Please retry.');
      } finally {
        if (!signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [searchQuery, refresh, page]);

  const handleCreateCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setFormError('');
    if (!companyName.trim() || !name.trim()) {
      setFormError('Enter a company and contact name.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch('/api/customers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, companyName, mobile, email, address }),
      });
      const data = await res.json();
      if (res.ok && data.success && data.customer) {
        setCreatedCustomer(data.customer);
        setName('');
        setCompanyName('');
        setAddress('');
        setEmail('');
        setMobile('');
        setPage(1);
        setSearchQuery('');
        setRefresh(value => value + 1);
      } else {
        setFormError(data.message || 'Failed to create customer');
      }
    } catch {
      setFormError('Could not confirm creation. Check the customer list before retrying.');
    } finally {
      setSubmitting(false);
    }
  };

  const copyToClipboard = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      alert('Customer ID copied.');
    } catch {
      alert('Select the customer ID and copy it manually.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border-subtle pb-4">
        <div>
          <h1 className="text-2xl font-bold text-text-primary tracking-tight">Customer Management</h1>
          <p className="text-sm text-text-secondary">Search permanent Customer IDs and view complete service histories</p>
        </div>
        <button
          onClick={() => {
            setFormError('');
            setCreatedCustomer(null);
            setShowAddModal(true);
          }}
          className="btn-primary"
        >
          <AppIcon name="person_add" className="text-base" />
          Add New Customer
        </button>
      </div>

      {/* Search Input */}
      <div className="card-container p-4 bg-white">
        <div className="relative">
          <AppIcon name="search" className="absolute left-3 top-2.5 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => { setLoading(true); setPage(1); setSearchQuery(e.target.value); }}
            placeholder="Search by Customer ID (e.g. CUS-000124), Franchisee Name, Mobile, Email, or Ticket ID..."
            className="w-full pl-10 pr-4 py-2 border border-border-subtle rounded-md text-sm focus:outline-none focus:border-primary-container"
          />
        </div>
      </div>

      {/* Customers Table */}
      <div className="card-container p-0 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-text-primary">
            <thead className="bg-slate-100 text-xs font-bold uppercase text-text-secondary border-b border-border-subtle">
              <tr>
                <th className="py-3 px-4">Permanent Customer ID</th>
                <th className="py-3 px-4">Franchisee Name</th>
                <th className="py-3 px-4">Contact Person</th>
                <th className="py-3 px-4">Mobile &amp; Email</th>
                <th className="py-3 px-4">Total Tickets</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle bg-white">
              {loading ? (
                <tr>
                  <td colSpan={6} className="text-center py-8 text-slate-500 text-sm">
                    Loading customers...
                  </td>
                </tr>
              ) : listError ? (
                <tr><td colSpan={6} className="p-4 text-center" role="alert">
                  {listError} <button className="btn-secondary" onClick={() => { setLoading(true); setRefresh(v => v + 1); }}>Retry</button>
                </td></tr>
              ) : customers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center py-8 text-slate-500 text-sm">
                    No customers found matching &quot;{searchQuery}&quot;.
                  </td>
                </tr>
              ) : (
                customers.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50 transition-colors">
                    <td className="py-3.5 px-4 font-mono font-bold text-primary-container">
                      <Link href={`/company/customers/${c.id}`} className="hover:underline">
                        {c.customerCode}
                      </Link>
                    </td>
                    <td className="py-3.5 px-4 font-semibold text-text-primary">
                      {c.companyName}
                    </td>
                    <td className="py-3.5 px-4 text-text-secondary">{c.name}</td>
                    <td className="py-3.5 px-4 text-xs text-text-secondary">
                      <div>{c.mobile}</div>
                      <div>{c.email}</div>
                      <span className={`mt-1 inline-block rounded px-2 py-1 font-semibold ${c.otpEligible ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-900'}`}>
                        {c.otpSetupMissing ? 'OTP unavailable · Setup incomplete'
                          : c.otpEligible ? 'Eligible for OTP' : 'Not eligible for OTP'}
                        {c.otpTestMode && !c.otpSetupMissing && ' · Test mode'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-bold bg-slate-100 text-slate-800">
                        {c.tickets ? c.tickets.length : 0} Tickets
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right space-x-2">
                      <Link
                        href={`/company/customers/${c.id}`}
                        className="text-xs font-semibold text-primary-container hover:underline"
                      >
                        View History
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {pages > 1 && !listError && (
        <div className="flex items-center justify-center gap-2 text-sm">
          <button disabled={loading || page <= 1} className="btn-secondary" onClick={() => { setLoading(true); setPage(page - 1); }}>Previous</button>
          <span>{page} / {pages}</span>
          <button disabled={loading || page >= pages} className="btn-secondary" onClick={() => { setLoading(true); setPage(page + 1); }}>Next</button>
        </div>
      )}

      {showAddModal && (
        <dialog
          ref={dialog}
          className="m-auto w-[calc(100%-1.5rem)] max-w-lg max-h-[90vh] supports-[height:100dvh]:max-h-[90dvh] overflow-y-auto overscroll-contain rounded-lg bg-white p-0 shadow-xl backdrop:bg-black/50"
          onCancel={e => { e.preventDefault(); closeModal(); }}
          onClick={e => { if (e.target === e.currentTarget) closeModal(); }}
          aria-label={createdCustomer ? 'Customer Created Successfully' : 'Create New Customer'}
        >
          <div className="min-w-0 break-words">
            {createdCustomer ? (
              /* Success Screen */
              <div className="p-4 sm:p-6 space-y-4">
                <div className="flex justify-between items-center border-b border-border-subtle pb-3">
                  <h3 className="text-base sm:text-lg font-bold text-text-primary">Customer Created</h3>
                  <button
                    type="button"
                    onClick={closeModal}
                    disabled={submitting}
                    aria-label="Close modal"
                    className="text-slate-400 hover:text-slate-600 p-1 rounded"
                  >
                    <AppIcon name="close" />
                  </button>
                </div>

                <div className="text-center space-y-4">
                  <div className="w-12 h-12 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto">
                    <AppIcon name="check_circle" className="text-3xl" />
                  </div>
                  <h4 className="text-lg sm:text-xl font-bold text-text-primary">Customer Created Successfully</h4>

                  <div className="bg-slate-50 border border-border-subtle p-4 rounded text-center">
                    <div className="text-xs text-text-secondary uppercase font-semibold">Permanent Customer ID</div>
                    <div className="text-xl sm:text-2xl font-mono font-extrabold text-primary-container mt-1 break-all">
                      {createdCustomer.customerCode}
                    </div>
                    <p className="text-xs text-slate-500 mt-1">Use this ID for all future service tickets.</p>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:flex-wrap justify-center gap-2 sm:gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => copyToClipboard(createdCustomer.customerCode)}
                      className="btn-secondary text-xs w-full sm:w-auto"
                    >
                      <AppIcon name="content_copy" className="text-sm" />
                      Copy Customer ID
                    </button>
                    <Link
                      href={`/company/customers/${createdCustomer.id}`}
                      onClick={closeModal}
                      className="btn-secondary text-xs w-full sm:w-auto"
                    >
                      View Customer
                    </Link>
                    <Link
                      href={`/company/tickets/create?customerId=${createdCustomer.id}`}
                      onClick={closeModal}
                      className="btn-primary text-xs w-full sm:w-auto"
                    >
                      Create Ticket
                    </Link>
                  </div>
                </div>
              </div>
            ) : (
              /* Form Screen */
              <form onSubmit={handleCreateCustomer} className="p-4 sm:p-6 space-y-4">
                <div className="flex justify-between items-center border-b border-border-subtle pb-3">
                  <h3 className="text-base sm:text-lg font-bold text-text-primary">Create New Customer</h3>
                  <button
                    type="button"
                    onClick={closeModal}
                    disabled={submitting}
                    aria-label="Close modal"
                    className="text-slate-400 hover:text-slate-600 p-1 rounded"
                  >
                    <AppIcon name="close" />
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-text-secondary mb-1">Franchisee Name *</label>
                  <input
                    type="text"
                    required
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="e.g. ABC Surat"
                    className="w-full p-2 border border-border-subtle rounded text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-text-secondary mb-1">Contact Person Name *</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Rajesh Sharma"
                    className="w-full p-2 border border-border-subtle rounded text-sm"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-text-secondary mb-1">Mobile Number *</label>
                    <input
                      type="text"
                      required
                      value={mobile}
                      onChange={(e) => setMobile(e.target.value)}
                      placeholder="+91 98765 43210"
                      className="w-full p-2 border border-border-subtle rounded text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-text-secondary mb-1">Email Address *</label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="service@example.com"
                      className="w-full p-2 border border-border-subtle rounded text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-text-secondary mb-1">Address</label>
                  <textarea
                    rows={2}
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Industrial area, site address..."
                    className="w-full p-2 border border-border-subtle rounded text-sm"
                  />
                </div>

                {formError && <p role="alert" className="text-sm text-red-700">{formError}</p>}
                <div className="pt-3 border-t border-border-subtle flex flex-col-reverse sm:flex-row justify-end gap-2 sm:gap-3">
                  <button
                    type="button"
                    onClick={closeModal}
                    disabled={submitting}
                    className="btn-secondary w-full sm:w-auto"
                  >
                    Cancel
                  </button>
                  <button type="submit" disabled={submitting} className="btn-primary w-full sm:w-auto">
                    {submitting ? 'Generating Customer ID...' : 'Generate Customer ID'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </dialog>
      )}
    </div>
  );
}
