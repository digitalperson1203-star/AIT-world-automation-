'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import FranchiseeField from '@/components/FranchiseeField';
import AppIcon from '@/components/AppIcon';

export default function CustomerForm({ cancelHref }: { cancelHref: string }) {
  const router = useRouter();
  const cancel = () => router.replace(cancelHref);
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [createdCustomer, setCreatedCustomer] = useState<{ id: string; customerCode: string } | null>(null);

  const [formError, setFormError] = useState('');

  const handleCreateCustomer = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (submitting) return;
    setFormError('');
    const franchiseeCode = new FormData(e.currentTarget).get('franchiseeCode');
    if (!franchiseeCode || !name.trim()) {
      setFormError('Select a franchisee and enter a contact name.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch('/api/customers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, franchiseeCode, mobile, email, address }),
      });
      const data = await res.json();
      if (res.ok && data.success && data.customer) {
        setCreatedCustomer(data.customer);
        window.scrollTo(0, 0);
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
    <div className="card-container p-0 mx-auto max-w-xl min-w-0 break-words bg-white">
    {createdCustomer ? (
      /* Success Screen */
      <div className="p-4 sm:p-6 space-y-4">
        <div className="flex justify-between items-center border-b border-border-subtle pb-3">
          <h1 className="text-base sm:text-lg font-bold text-text-primary">Customer Created</h1>
          <button
            type="button"
            onClick={cancel}
            disabled={submitting}
            aria-label="Close"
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
              className="btn-secondary text-xs w-full sm:w-auto"
            >
              View Customer
            </Link>
            <Link
              href={`/company/tickets/create?customerId=${createdCustomer.id}`}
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
          <h1 className="text-base sm:text-lg font-bold text-text-primary">Create New Customer</h1>
          <button
            type="button"
            onClick={cancel}
            disabled={submitting}
            aria-label="Close"
            className="text-slate-400 hover:text-slate-600 p-1 rounded"
          >
            <AppIcon name="close" />
          </button>
        </div>

        <FranchiseeField disabled={submitting} />

        <div>
          <label htmlFor="name" className="block text-xs font-semibold text-text-secondary mb-1">Contact Person Name *</label>
          <input id="name"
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
            <label htmlFor="mobile" className="block text-xs font-semibold text-text-secondary mb-1">Mobile Number *</label>
            <input id="mobile"
              type="text"
              required
              value={mobile}
              onChange={(e) => setMobile(e.target.value)}
              placeholder="+91 98765 43210"
              className="w-full p-2 border border-border-subtle rounded text-sm"
            />
          </div>
          <div>
            <label htmlFor="email" className="block text-xs font-semibold text-text-secondary mb-1">Email Address *</label>
            <input id="email"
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
          <label htmlFor="address" className="block text-xs font-semibold text-text-secondary mb-1">Address</label>
          <textarea id="address"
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
            onClick={cancel}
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
  );
}
