export default function CompanyLoading() {
  return (
    <div role="status" className="space-y-5 motion-safe:animate-pulse">
      <span className="sr-only">Loading portal…</span>
      <div className="h-7 w-48 rounded bg-slate-200" />
      <div className="h-3 w-2/3 rounded bg-slate-200" />
      <div className="h-44 rounded-lg border border-border-subtle bg-white" />
    </div>
  );
}
