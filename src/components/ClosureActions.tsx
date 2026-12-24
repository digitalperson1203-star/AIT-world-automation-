import Link from 'next/link';

export default function ClosureActions({ number, downloadOnly = false }: { number: string; downloadOnly?: boolean }) {
  const key = encodeURIComponent(number);
  return <div className="flex flex-wrap items-center gap-2 print:hidden">
    {!downloadOnly && <Link prefetch={false} href={'/service-closure-report/' + key} className="btn-secondary">
      View closure report
    </Link>}
    <a href={'/api/tickets/' + key + '/closure-pdf'} download className="btn-primary">Download PDF</a>
  </div>;
}
