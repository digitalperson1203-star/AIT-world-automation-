'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState, useTransition } from 'react';

export default function Assignment({ id, current, engineers }: {
  id: string;
  current: string | null;
  engineers: { id: string; name: string; franchiseeCode: string | null }[];
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [selected, select] = useState('');
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [matches, setMatches] = useState(engineers);
  useEffect(() => {
    const abort = new AbortController();
    const timer = setTimeout(async () => {
      if (!query) return setMatches(engineers);
      try {
        const res = await fetch('/api/tickets/options?only=engineer&engineer=' + encodeURIComponent(query), { signal: abort.signal });
        if (!res.ok) throw new Error();
        const data = await res.json();
        if (!abort.signal.aborted) setMatches(data.engineers);
      } catch {
        if (!abort.signal.aborted) setError('Could not search engineers.');
      }
    }, 250);
    return () => { clearTimeout(timer); abort.abort(); };
  }, [query, engineers]);
  const options = matches.filter(e => e.id !== current);
  return <form className="flex flex-wrap items-end gap-2" onSubmit={event => {
    event.preventDefault();
    if (pending || !selected) return;
    setError('');
    start(async () => {
      try {
        const response = await fetch('/api/tickets/' + id + '/assign', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ engineerId: selected, expectedEngineerId: current }),
        });
        if (!response.ok) setError((await response.json()).message || 'Assignment failed.');
        else start(() => router.refresh());
      } catch {
        setError('Unable to confirm assignment. Refresh the ticket.');
      }
    });
  }}>
    <label className="w-full text-sm">Find engineer
      <input type="search" className="block w-full rounded border p-2" value={query} disabled={pending}
        onChange={e => { setQuery(e.target.value); select(''); setMatches([]); setError(''); }} />
    </label>
    <label className="min-w-0 flex-1 text-sm">Service engineer
      <select required disabled={pending} className="block w-full rounded border p-2"
        value={selected} onChange={event => select(event.target.value)}>
        <option value="">{options.length ? 'Choose engineer' : 'No other engineers found'}</option>
        {options.map(e => <option key={e.id} value={e.id}>{e.name} ({e.franchiseeCode ?? e.id})</option>)}
      </select>
    </label>
    <button className="btn-primary" disabled={pending || !selected}>
      {pending ? 'Saving…' : current ? 'Reassign' : 'Assign'}
    </button>
    {error && <p className="w-full text-red-700" role="alert">{error}</p>}
  </form>;
}
