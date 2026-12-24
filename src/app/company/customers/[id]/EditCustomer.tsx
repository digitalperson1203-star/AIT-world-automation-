'use client';

import { useRef, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import FranchiseeField from '@/components/FranchiseeField';

type Customer = {
  id: string; updatedAt: string; name: string; franchiseeCode: string | null;
  companyName: string; mobile: string; email: string; address: string;
};

export default function EditCustomer({ customer }: { customer: Customer }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const input = 'mt-1 block w-full rounded border border-border-subtle p-2 text-sm font-normal';
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const form = new FormData(event.currentTarget);
    const changes: Record<string, string> = {};
    for (const key of ['name', 'mobile', 'email', 'address', 'franchiseeCode'] as const) {
      const value = form.get(key);
      if (typeof value === 'string' && value !== (customer[key] ?? '')) changes[key] = value;
    }
    if (!Object.keys(changes).length) return dialog.current?.close();
    setSaving(true);
    setError('');
    try {
      const response = await fetch('/api/customers/' + encodeURIComponent(customer.id), {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...changes, updatedAt: customer.updatedAt }),
      });
      const result = await response.json();
      if (!response.ok) return setError(result.message || 'Could not save changes.');
      dialog.current?.close();
      router.refresh();
    } catch {
      setError('Could not confirm the update. Refresh the profile before retrying.');
    } finally { setSaving(false); }
  }
  return <>
    <button className="btn-secondary" onClick={() => {
      setError(''); setOpen(true); dialog.current?.showModal();
    }}>Edit Customer</button>
    <dialog ref={dialog} aria-labelledby="edit-title" onClose={() => setOpen(false)}
      onCancel={event => { if (saving) event.preventDefault(); }}
      className="m-auto w-[94vw] max-w-lg max-h-[90dvh] overflow-y-auto rounded-lg bg-white p-5 backdrop:bg-black/50">
      {open && <form onSubmit={save}>
        <h2 id="edit-title" className="mb-4 text-xl font-bold">Edit customer details</h2>
        <fieldset disabled={saving} className="grid gap-4 text-xs font-semibold">
          <label>Customer Name *
            <input className={input} name="name" defaultValue={customer.name} required minLength={2} maxLength={100} />
          </label>
          <FranchiseeField disabled={saving} initialCode={customer.franchiseeCode ?? ''}
            legacyName={customer.franchiseeCode ? undefined : customer.companyName} />
          <label>Mobile Number *
            <input className={input} name="mobile" type="tel" defaultValue={customer.mobile} required maxLength={25} />
          </label>
          <label>Registered Email *
            <input className={input} name="email" type="email" defaultValue={customer.email} required maxLength={100} />
          </label>
          <p className="font-normal text-text-secondary">Changing the mobile number or email signs the customer out and expires pending codes.</p>
          <label>Site Address
            <textarea className={input} name="address" rows={2} defaultValue={customer.address} maxLength={300} />
          </label>
          {error && <p role="alert" className="text-red-700">{error}</p>}
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={() => dialog.current?.close()}>Cancel</button>
            <button className="btn-primary">{saving ? 'Saving…' : 'Save Changes'}</button>
          </div>
        </fieldset>
      </form>}
    </dialog>
  </>;
}
