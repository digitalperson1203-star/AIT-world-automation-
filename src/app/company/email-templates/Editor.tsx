'use client';

import { useRef, useState } from 'react';
import { defaults, emailHeaderBackground, labels, otpWarning, sample, substitute, templateError, type Kind, type Template } from '@/lib/email-templates';

type Branch = { code: string; city: string; name: string | null; email: string | null };
type Draft = Template & { kind: Kind; version: string | null; preset?: { id?: string; name: string } };
const control = 'block mt-1 w-full rounded border border-border-subtle bg-white p-2 text-sm font-normal';
const description = {
  franchisee: 'Sent automatically to the customer’s franchisee when a new ticket is saved.',
  customer: 'Sent when an admin selects Send Customer Notification after creating a ticket.',
  otp: 'Used for customer login and closure verification. The code and security warning are added automatically.',
};

async function save(data: object) {
  const response = await fetch('/api/email-templates', {
    method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.message || 'Save failed. Please try again.');
  return result;
}

export default function Editor({ initial, branches, library }: { initial: Draft[]; branches: Branch[]; library: Draft[] }) {
  const [drafts, setDrafts] = useState([...initial, ...library]);
  const [saved, setSaved] = useState([...initial, ...library]);
  const subjectRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const target = useRef<'subject' | 'body'>('body');
  const [index, setIndex] = useState(0);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const draft = drafts[index];
  const { kind, subject, body, preset } = draft;
  const activeIndex = initial.findIndex(item => item.kind === kind);
  const dirty = draft !== saved[index];
  function select(i: number) {
    target.current = 'body';
    setIndex(i);
    setNotice('');
  }
  function create() {
    if (drafts.length > saved.length) {
      select(saved.length);
      setNotice('Save or cancel this draft before creating another template.');
      return;
    }
    setDrafts(items => [...items, { kind, subject, body, version: null, preset: { name: '' } }]);
    select(drafts.length);
  }
  function insert(key: string) {
    const field = target.current;
    const input = field === 'subject' ? subjectRef.current : bodyRef.current;
    if (!input) return;
    const start = input.selectionStart ?? input.value.length;
    const token = '{{' + key + '}}';
    const value = input.value.slice(0, start) + token + input.value.slice(input.selectionEnd ?? start);
    if (value.length > input.maxLength) return setNotice('Shorten the text before inserting a field.');
    change({ [field]: value });
    requestAnimationFrame(() => {
      input.focus();
      input.setSelectionRange(start + token.length, start + token.length);
    });
  }
  function change(values: Partial<Draft>) {
    setDrafts(items => items.map((d, i) => i === index ? { ...d, ...values } : d));
    setNotice('');
  }
  async function submit(activate = false) {
    const error = templateError(kind, draft);
    if (error) return setNotice(error);
    if (activate && !window.confirm('Replace the current ' + labels[kind].toLowerCase() +
      ' with this template? This will affect future emails.')) return;
    const destination = activate ? activeIndex : index;
    const payload = activate ? { ...saved[activeIndex], subject, body } : draft;
    setBusy(true);
    try {
      const updated = { ...payload, ...await save(payload) };
      const replace = (items: Draft[]) => {
        const next = [...items];
        next[destination] = updated;
        return next;
      };
      setDrafts(replace);
      setSaved(replace);
      setNotice(updated.preset ? 'Saved to your library. Choose Use for future emails to activate it.'
        : 'Template saved. Future emails will use these changes.');
    } catch (e) { setNotice(e instanceof Error ? e.message : 'Save failed.'); }
    finally { setBusy(false); }
  }
  return <>
    <fieldset disabled={busy} className="card-container space-y-4 text-sm">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <label className="min-w-0 flex-1 font-semibold">Saved templates
          <select className={control} value={index} onChange={e => select(Number(e.target.value))}>
            <optgroup label="Active emails">
              {initial.map((item, i) => <option key={item.kind} value={i}>{labels[item.kind]}</option>)}
            </optgroup>
            {drafts.length > initial.length && <optgroup label="My templates">
              {drafts.map((item, i) => item.preset && <option key={i} value={i}>
                {item.preset.name || 'Untitled template'}{item !== saved[i] ? ' (unsaved)' : ''}
              </option>)}
            </optgroup>}
          </select>
        </label>
        <button className="btn-primary" onClick={create}>+ Create Template</button>
      </div>
      {preset ? <div className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="font-semibold">Template name
            <input className={control} maxLength={80} value={preset.name} placeholder="e.g. New installation notice"
              onChange={e => change({ preset: { ...preset, name: e.target.value } })} />
          </label>
          <label className="font-semibold">Email type
            <select className={control} disabled={!!preset.id} value={kind} onChange={e => {
              const next = e.target.value as Kind;
              const source = drafts[initial.findIndex(item => item.kind === next)];
              if ((subject !== drafts[activeIndex].subject || body !== drafts[activeIndex].body) &&
                !window.confirm('Load the selected email type and replace the current draft text?')) return;
              change({ kind: next, subject: source.subject, body: source.body });
            }}>
              {initial.map(item => <option key={item.kind} value={item.kind}>{labels[item.kind]}</option>)}
            </select>
          </label>
        </div>
        <p className="text-text-secondary">Edit the sample text or <button className="underline text-primary-container"
          onClick={() => change({ subject: '', body: '' })}>start blank</button>. Saving a copy leaves active emails unchanged.</p>
      </div> : <p className="text-text-secondary">{description[kind]}</p>}
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="space-y-3 font-semibold">
          <label className="block">Subject
            <input ref={subjectRef} onFocus={() => { target.current = 'subject'; }} className={control} value={subject} maxLength={180} onChange={e => change({ subject: e.target.value })} />
          </label>
          <label className="block">Message
            <textarea ref={bodyRef} onFocus={() => { target.current = 'body'; }} className={control} rows={10} maxLength={4000} value={body} onChange={e => change({ body: e.target.value })} />
          </label>
          {kind !== 'otp' && <div className="space-y-2 text-xs font-normal text-text-secondary">
            <p>Click in the subject or message, then insert a field. Include the ticket number at least once.</p>
            <div className="flex flex-wrap gap-2">{Object.keys(sample).map(key =>
              <button key={key} className="rounded border px-2 py-2 capitalize hover:bg-slate-100" onClick={() => insert(key)}>
                + {key.replace(/[A-Z]/g, letter => ' ' + letter.toLowerCase())}
              </button>)}</div>
          </div>}
        </div>
        <section className="min-w-0 rounded bg-slate-50 p-4">
          <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-text-secondary">Preview with sample data</h2>
          <p className="mb-3 font-semibold">{substitute(subject, sample)}</p>
          <div style={{ backgroundColor: emailHeaderBackground }} className="p-3 text-center font-bold text-white">AIT WORLD AUTOMATION</div>
          <div className="border bg-white p-4 leading-6">
            <p className="whitespace-pre-wrap">{substitute(body, sample)}</p>
            {kind === 'otp' && <><p className="my-4 text-xl font-bold tracking-widest">123456</p>{otpWarning}</>}
          </div>
        </section>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button className="btn-primary" disabled={!subject.trim() || !body.trim() || (!!preset && !preset.name.trim())} onClick={() => submit()}>
          {busy ? 'Saving…' : 'Save Template'}
        </button>
        {preset?.id && <button className="btn-secondary" disabled={dirty || drafts[activeIndex] !== saved[activeIndex]}
          onClick={() => submit(true)}>Use for future emails</button>}
        {preset?.id && drafts[activeIndex] !== saved[activeIndex] &&
          <p>Save changes to the active email before switching templates.</p>}
        {preset && !preset.id && <button className="btn-secondary" onClick={() => {
          setDrafts(items => items.filter((_, i) => i !== index));
          select(activeIndex);
        }}>Cancel</button>}
        <button className="btn-secondary" onClick={() => change(defaults[kind])}>Load default text</button>
        <p role="status">{notice}</p>
      </div>
    </fieldset>
    {kind === 'franchisee' && !preset && <Recipients initial={branches} />}
  </>;
}

function Recipients({ initial }: { initial: Branch[] }) {
  const [branches, setBranches] = useState(initial);
  const [code, setCode] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  return <form className="card-container space-y-3 text-sm" onSubmit={async event => {
    event.preventDefault();
    if (!code || busy) return;
    setBusy(true);
    try {
      const saved = await save({ code, email: email.trim(), previous: branches.find(b => b.code === code)?.email });
      setBranches(items => items.map(b => b.code === code ? { ...b, email: saved.email } : b));
      setEmail(saved.email ?? '');
      setMessage('Franchisee email saved.');
    } catch (e) { setMessage(e instanceof Error ? e.message : 'Save failed.'); }
    finally { setBusy(false); }
  }}>
    <h2 className="text-base font-bold">Franchisee recipients</h2>
    <p>Leave the email blank to disable ticket notices for that franchisee.</p>
    <fieldset disabled={busy} className="grid gap-3 font-semibold sm:grid-cols-2">
      <label className="min-w-0">Franchisee<select required className={control} value={code} onChange={e => {
        setCode(e.target.value); setEmail(branches.find(b => b.code === e.target.value)?.email ?? ''); setMessage('');
      }}>
        <option value="">Select a franchisee</option>
        {branches.map(b => <option key={b.code} value={b.code}>{b.name || b.city} ({b.code}){!b.email && ' — No email'}</option>)}
      </select></label>
      <label>Franchisee email<input className={control} disabled={!code} type="email" maxLength={100}
        value={email} onChange={e => { setEmail(e.target.value); setMessage(''); }} /></label>
    </fieldset>
    <button className="btn-secondary" disabled={!code || busy}>Save Email</button>
    <p role="status">{message}</p>
  </form>;
}
