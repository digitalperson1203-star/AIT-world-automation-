'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';

interface Customer {
  id: string;
  customerCode: string;
  name: string;
  companyName: string;
  mobile: string;
  email: string;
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

  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    async function load() {
      try {
        const res = await fetch('/api/customers?query=' + encodeURIComponent(searchQuery), { signal });
        const data = await res.json();
        if (!signal.aborted && data.success) setCustomers(data.customers);
      } catch (error) {
        if (!signal.aborted) console.error(error);
      } finally {
        if (!signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [searchQuery, refresh]);

  const handleCreateCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch('/api/customers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, companyName, mobile, email, address }),
      });
      const data = await res.json();
      if (data.success) {
        setCreatedCustomer(data.customer);
        setRefresh(value => value + 1);
      } else {
        alert(data.message || 'Failed to create customer');
      }
    } catch (err) {
      console.error(err);
      alert('Error creating customer');
    } finally {
      setSubmitting(false);
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    alert(`Copied ${text} to clipboard!`);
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
            setCreatedCustomer(null);
            setShowAddModal(true);
          }}
          className="btn-primary"
        >
          <span className="material-symbols-outlined text-base">person_add</span>
          Add New Customer
        </button>
      </div>

      {/* Search Input */}
      <div className="card-container p-4 bg-white">
        <div className="relative">
          <span className="material-symbols-outlined absolute left-3 top-2.5 text-slate-400">search</span>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => { setLoading(true); setSearchQuery(e.target.value); }}
            placeholder="Search by Customer ID (e.g. CUS-000124), Company Name, Mobile, Email, or Ticket ID..."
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
                <th className="py-3 px-4">Company Name</th>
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

      {/* Add Customer Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white max-w-lg w-full rounded-lg shadow-xl border border-border-subtle overflow-hidden">
            {createdCustomer ? (
              /* Success Screen */
              <div className="p-6 text-center space-y-4">
                <div className="w-12 h-12 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto">
                  <span className="material-symbols-outlined text-3xl">check_circle</span>
                </div>
                <h3 className="text-xl font-bold text-text-primary">Customer Created Successfully</h3>
                
                <div className="bg-slate-50 border border-border-subtle p-4 rounded text-center">
                  <div className="text-xs text-text-secondary uppercase font-semibold">Permanent Customer ID</div>
                  <div className="text-2xl font-mono font-extrabold text-primary-container mt-1">
                    {createdCustomer.customerCode}
                  </div>
                  <p className="text-xs text-slate-500 mt-1">Use this ID for all future service tickets.</p>
                </div>

                <div className="flex justify-center gap-3 pt-2">
                  <button
                    onClick={() => copyToClipboard(createdCustomer.customerCode)}
                    className="btn-secondary text-xs"
                  >
                    <span className="material-symbols-outlined text-sm">content_copy</span>
                    Copy Customer ID
                  </button>
                  <Link
                    href={`/company/customers/${createdCustomer.id}`}
                    onClick={() => setShowAddModal(false)}
                    className="btn-secondary text-xs"
                  >
                    View Customer
                  </Link>
                  <Link
                    href={`/company/tickets/create?customerId=${createdCustomer.id}`}
                    onClick={() => setShowAddModal(false)}
                    className="btn-primary text-xs"
                  >
                    Create Ticket
                  </Link>
                </div>
              </div>
            ) : (
              /* Form Screen */
              <form onSubmit={handleCreateCustomer} className="p-6 space-y-4">
                <div className="flex justify-between items-center border-b border-border-subtle pb-3">
                  <h3 className="text-lg font-bold text-text-primary">Create New Customer</h3>
                  <button
                    type="button"
                    onClick={() => setShowAddModal(false)}
                    className="text-slate-400 hover:text-slate-600"
                  >
                    <span className="material-symbols-outlined">close</span>
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-text-secondary mb-1">Company Name *</label>
                  <input
                    type="text"
                    required
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="e.g. ABC Industries Pvt Ltd"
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

                <div className="grid grid-cols-2 gap-3">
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
                      placeholder="service@company.com"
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

                <div className="pt-3 border-t border-border-subtle flex justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setShowAddModal(false)}
                    className="btn-secondary"
                  >
                    Cancel
                  </button>
                  <button type="submit" disabled={submitting} className="btn-primary">
                    {submitting ? 'Generating Customer ID...' : 'Generate Customer ID'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
