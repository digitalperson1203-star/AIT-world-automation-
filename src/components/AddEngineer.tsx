'use client';

import { useState, useEffect, useRef, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import FranchiseeField, { AddFranchisee, franchiseeLabel } from './FranchiseeField';
import AppIcon from './AppIcon';

type Engineer = { franchiseeCode: string; id: string; name: string; specialization: string };
const fields = [
  ['name', 'Full name', 'text', 2, 100],
  ['specialization', 'Technical specialization', 'text', 2, 120],
  ['email', 'Work email', 'email', 3, 100],
  ['mobile', 'Mobile number', 'tel', 8, 25],
  ['password', 'Engineer access key (at least 12 characters)', 'password', 12, 128],
] as const;

export default function AddEngineer({ onCreated, initialCode }: { initialCode?: string; onCreated?: (engineer: Engineer) => void }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [adding, setAdding] = useState(false);
  useEffect(() => { if (open) dialog.current?.showModal(); }, [open]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    event.stopPropagation();
    if (saving) return;
    const form = new FormData(event.currentTarget);
    const body = JSON.stringify(Object.fromEntries(form));
    setSaving(true);
    setError('');
    try {
      const response = await fetch('/api/engineers', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body,
      });
      const data = await response.json();
      if (!response.ok || !data.engineer) {
        setError(data.message || 'Could not add engineer.');
        return;
      }
      if (onCreated) onCreated({ ...data.engineer, franchiseeCode: String(form.get('franchiseeCode')) });
      else router.refresh();
      setNotice(data.engineer.name + ' added.');
      dialog.current?.close();
    } catch {
      setError('Could not confirm registration. Check the Engineers list before retrying.');
    } finally {
      setSaving(false);
    }
  }

  return <div className="flex flex-wrap items-center gap-2">
    {!onCreated && <button type="button" className="btn-secondary" onClick={() => {
      setNotice('');
      setAdding(true);
    }}>Add New Franchisee</button>}
    {adding && <AddFranchisee onClose={() => setAdding(false)} onSaved={item => {
      setAdding(false);
      setNotice(franchiseeLabel(item) + ' added.');
    }} />}
    <button type="button" className={onCreated ? 'inline-flex items-center gap-1 text-xs font-semibold text-primary-container' : 'btn-primary'}
      onClick={() => { setNotice(''); setError(''); setOpen(true); }}>
      <AppIcon name="add" /> Add Engineer
    </button>
    {notice && <p role="status" className="text-xs text-green-700">{notice}</p>}
    {open && createPortal(
      <dialog ref={dialog} aria-labelledby="new-engineer-title"
        className="m-auto w-[calc(100%-2rem)] max-w-md max-h-[90dvh] overflow-y-auto rounded-lg p-0 shadow-xl backdrop:bg-black/50"
        onCancel={e => { if (saving) e.preventDefault(); }}
        onClose={() => setOpen(false)}
        onClick={e => { if (!saving && e.target === e.currentTarget) dialog.current?.close(); }}>
        <form onSubmit={save} className="space-y-4 p-5">
          <div className="flex items-center justify-between">
            <h2 id="new-engineer-title" className="font-bold text-xl">Add Service Engineer</h2>
            <button type="button" disabled={saving} aria-label="Close" onClick={() => dialog.current?.close()}><AppIcon name="close" /></button>
          </div>
          <p className="text-sm text-text-secondary">This creates an engineer login. Share the access key privately with the engineer.</p>
          <FranchiseeField disabled={saving} initialCode={initialCode} />
          {fields.map(([name, label, type, min, max]) => (
            <label key={name} className="block text-xs font-semibold">{label}
              <input required name={name} type={type} minLength={min} maxLength={max}
                autoComplete={type === 'password' ? 'new-password' : 'off'}
                className="mt-1 block w-full rounded border border-border-subtle p-2 text-sm font-normal" />
            </label>
          ))}
          {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
          <div className="flex justify-end gap-3">
            <button type="button" className="btn-secondary" disabled={saving} onClick={() => dialog.current?.close()}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={saving}>{saving ? 'Saving…' : 'Save Engineer'}</button>
          </div>
        </form>
      </dialog>, document.body)}
  </div>;
}
