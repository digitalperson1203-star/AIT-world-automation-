'use client';

import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';

type Franchisee = { name: string | null; city: string; code: string };

export function franchiseeLabel(item: Franchisee) {
  return (item.name ? item.name + ' — ' : '') + item.city + ' (' + item.code + ')';
}

export default function FranchiseeField({ disabled, initialCode = '', legacyName }: {
  disabled: boolean; initialCode?: string; legacyName?: string;
}) {
  const id = useId();
  const [choices, setChoices] = useState<Franchisee[]>([]);
  const [selected, setSelected] = useState(initialCode);
  const [adding, setAdding] = useState(false);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const res = await fetch('/api/franchisees', { cache: 'no-store', signal: controller.signal });
        if (!res.ok) throw new Error();
        const data = await res.json();
        if (!controller.signal.aborted) setChoices(data.franchisees);
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [attempt]);

  return <div className="min-w-0 text-xs font-semibold text-text-secondary">
    <div className="flex flex-wrap items-center justify-between gap-1">
      <label htmlFor={id}>Franchisee Name{!legacyName && ' *'}</label>
      <button type="button" className="py-1 text-primary-container disabled:opacity-50"
        disabled={disabled || loading} onClick={() => setAdding(true)}>+ Add New Franchisee</button>
    </div>
    <select id={id} name="franchiseeCode" required={!legacyName} value={selected} disabled={disabled || loading || failed}
      onChange={event => setSelected(event.target.value)}
      className="mt-1 block w-full rounded border border-border-subtle bg-white p-2 text-sm font-normal text-text-primary">
      <option value="">{loading ? 'Loading franchisees…' : legacyName || (choices.length ? 'Select a franchisee' : 'Add a franchisee first')}</option>
      {choices.map(item => <option key={item.code} value={item.code}>{franchiseeLabel(item)}</option>)}
    </select>
    {failed && <p role="alert" className="mt-1 text-red-700">Could not load franchisees.{' '}
      <button type="button" className="underline" onClick={() => {
        setLoading(true);
        setFailed(false);
        setAttempt(value => value + 1);
      }}>Retry</button>
    </p>}
    {adding && <AddFranchisee onClose={() => setAdding(false)} onSaved={item => {
      setChoices(items => [...items, item]);
      setSelected(item.code);
      setAdding(false);
    }} />}
  </div>;
}

export function AddFranchisee({ onSaved, onClose }: { onSaved: (item: Franchisee) => void; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { dialog.current?.showModal(); }, []);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    event.stopPropagation();
    if (saving) return;
    setSaving(true);
    setError('');
    try {
      const response = await fetch('/api/franchisees', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(Object.fromEntries(new FormData(event.currentTarget))),
      });
      const data = await response.json();
      if (response.ok && data.franchisee) onSaved(data.franchisee);
      else setError(data.message || 'Could not save franchisee.');
    } catch {
      setError('Could not confirm registration. Check the franchisee list before retrying.');
    } finally {
      setSaving(false);
    }
  }

  return createPortal(<dialog ref={dialog} aria-labelledby="franchisee-title"
    onClose={event => { event.stopPropagation(); onClose(); }}
    onCancel={event => { event.stopPropagation(); if (saving) event.preventDefault(); }}
    className="m-auto w-[calc(100%-2rem)] max-w-md max-h-[90dvh] overflow-y-auto rounded-lg p-0 shadow-xl backdrop:bg-black/50">
    <form onSubmit={save} className="space-y-4 p-5">
      <h2 id="franchisee-title" className="font-bold text-xl">Add New Franchisee</h2>
      <label className="block text-xs font-semibold">Franchisee Name *
        <input required name="name" maxLength={100} placeholder="e.g. ABC Surat"
          className="mt-1 block w-full rounded border border-border-subtle p-2 text-sm font-normal" />
      </label>
      <label className="block text-xs font-semibold">City *
        <input required name="city" maxLength={100} className="mt-1 block w-full rounded border border-border-subtle p-2 text-sm font-normal" />
      </label>
      <label className="block text-xs font-semibold">Franchisee Email (optional)
        <input type="email" name="email" maxLength={100} placeholder="e.g. office@example.com"
          className="mt-1 block w-full rounded border border-border-subtle p-2 text-sm font-normal" />
      </label>
      <p className="text-sm text-text-secondary">A random six-digit franchisee code will be generated when you save.</p>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <div className="flex flex-wrap justify-end gap-3">
        <button type="button" className="btn-secondary" disabled={saving} onClick={onClose}>Cancel</button>
        <button className="btn-primary" disabled={saving}>{saving ? 'Saving...' : 'Save Franchisee'}</button>
      </div>
    </form>
  </dialog>, document.body);
}
