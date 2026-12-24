'use client';

import React, { useState, useEffect } from 'react';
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
  const [listError, setListError] = useState('');
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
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

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border-subtle pb-4">
        <div>
          <h1 className="text-2xl font-bold text-text-primary tracking-tight">Customer Management</h1>
          <p className="text-sm text-text-secondary">Search permanent Customer IDs and view complete service histories</p>
        </div>
        <Link href="/company/customers/create" className="btn-primary">
          <AppIcon name="person_add" className="text-base" />
          Add New Customer
        </Link>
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
    </div>
  );
}
