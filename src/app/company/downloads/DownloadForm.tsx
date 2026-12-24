'use client';

import { useEffect, useState } from 'react';
import { reports, priorities, maxRows, type Report } from '@/lib/report-fields';

type Options = [string, string][];
type Props = { statuses: string[]; franchisees: Options; engineers: Options };
const control = 'mt-1 block w-full rounded border border-border-subtle bg-white px-3 py-2 text-sm font-normal';
const defaults = (report: Report) => reports[report].slice(0, report === 'Tickets' ? 13 : 6);

export default function DownloadForm(props: Props) {
  const [report, setReport] = useState<Report>('Tickets');
  const [columns, setColumns] = useState<string[]>(defaults('Tickets'));
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [total, setTotal] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const fields: readonly string[] = reports[report];
  const selected = fields.filter(field => columns.includes(field));
  const body = JSON.stringify({ report, ...filters, columns: selected });

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch('/api/downloads', { method: 'POST', signal: controller.signal,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ report, ...filters, columns: defaults(report), preview: true }) });
        const data = await response.json();
        if (!controller.signal.aborted) {
          if (response.ok) setTotal(data.total);
          else setError(data.error || 'Unable to count records.');
        }
      } catch {
        if (!controller.signal.aborted) setError('Unable to count records. Check your connection and try again.');
      }
    }, 300);
    return () => { controller.abort(); clearTimeout(timer); };
  }, [report, filters]);

  function reset(next: Report) {
    setReport(next); setColumns(defaults(next)); setFilters({}); setError(''); setTotal(null);
  }
  function bind(key: string) {
    return { className: control, value: filters[key] || '',
      onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
        const updated = { ...filters, [key]: event.target.value };
        if (!updated[key]) delete updated[key];
        setError(''); setTotal(null); setFilters(updated);
      } };
  }
  function dropdown(key: string, label: string, options: Options) {
    return <label>{label}<select {...bind(key)}>
      <option value="">All</option>
      {options.map(([value, name]) => <option key={value} value={value}>{name}</option>)}
    </select></label>;
  }
  async function download() {
    setBusy(true); setError('');
    try {
      const response = await fetch('/api/downloads', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body });
      if (!response.ok) {
        setError((await response.json()).error || 'Download failed.');
        return;
      }
      const link = document.createElement('a');
      link.href = URL.createObjectURL(await response.blob());
      link.download = response.headers.get('Content-Disposition')?.split('"')[1] || report + '.xlsx';
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 60000);
    } catch {
      setError('Download failed. Check your connection and try again.');
    } finally { setBusy(false); }
  }

  return <fieldset disabled={busy} className="rounded-lg border border-border-subtle bg-white text-sm">
    <div className="flex border-b border-border-subtle px-2 sm:px-5" aria-label="Report type">
      {(Object.keys(reports) as Report[]).map(name =>
        <button key={name} aria-pressed={name === report} onClick={() => reset(name)}
          className={'flex-1 sm:flex-none px-1 sm:px-5 py-4 font-semibold border-b-2 ' +
            (name === report ? 'border-primary-container text-primary-container' : 'border-transparent text-text-secondary')}>
          {name}
        </button>)}
    </div>
    <div className="p-4 sm:p-6 space-y-6">
      <section>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-base font-bold">Filters</h2>
          <button className="underline" onClick={() => reset(report)}>Reset report</button>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 font-medium [&>label]:min-w-0">
          <label>Created from (IST)<input type="date" {...bind('from')} /></label>
          <label>Created through (IST)<input type="date" {...bind('to')} /></label>
          {dropdown('franchisee', report === 'Tickets' ? 'Customer franchisee' : 'Franchisee', props.franchisees)}
          {report === 'Tickets' && <>
            {dropdown('status', 'Ticket status', props.statuses.map(s => [s, s.replaceAll('_', ' ')]))}
            {dropdown('priority', 'Priority', priorities.map(p => [p, p]))}
            {dropdown('engineer', 'Engineer', [['unassigned', 'Unassigned'], ...props.engineers])}
          </>}
          <label className="sm:col-span-2 lg:col-span-3">Search
            <input type="search" maxLength={100} {...bind('query')}
              placeholder={report === 'Tickets' ? 'Ticket ID, customer, product or serial number' : 'Name, email or mobile'} />
          </label>
        </div>
      </section>
      <section className="border-t border-border-subtle pt-5">
        <div className="flex items-center justify-between gap-2 mb-2">
          <h2 className="text-base font-bold">Columns ({selected.length})</h2>
          <button className="underline" onClick={() => setColumns(selected.length === fields.length ? [] : [...fields])}>
            {selected.length === fields.length ? 'Clear all' : 'Select all'}
          </button>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-x-3">
          {fields.map(name => <label key={name} className="flex items-center gap-2 py-2.5 cursor-pointer">
            <input type="checkbox" className="size-4 shrink-0 accent-primary-container"
              checked={columns.includes(name)} onChange={e => setColumns(e.target.checked
                ? [...columns, name] : columns.filter(c => c !== name))} />{name}
          </label>)}
        </div>
      </section>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center justify-between border-t border-border-subtle pt-5">
        <div aria-live="polite">
          {total !== null && <strong>{total.toLocaleString('en-IN')} matching {total === 1 ? 'record' : 'records'}</strong>}
          {error ? <p className="text-primary-container">{error}</p> :
            <p className="text-text-secondary">{total === null ? 'Counting records…' : !selected.length ?
              'Choose at least one column.' : !total ? 'Try a wider date range or fewer filters.' :
              total > maxRows ? 'Narrow the filters to 5,000 records or fewer.' : 'Excel workbook (.xlsx)'}</p>}
        </div>
        <button className="btn-primary disabled:opacity-50" onClick={download}
          disabled={busy || !total || total > maxRows || !selected.length}>
          {busy ? 'Preparing file…' : 'Download Excel'}
        </button>
      </div>
    </div>
  </fieldset>;
}
