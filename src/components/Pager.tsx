import Link from 'next/link';
import { pageSize } from '@/lib/paging';

export default function Pager({ page, total }: { page: number; total: number }) {
  if (page === 1 && total <= pageSize) return null;
  return <nav aria-label="Pagination" className="flex flex-wrap items-center justify-center gap-3 text-sm">
    {page > 1 && <Link className="btn-secondary" href={'?page=' + (page - 1)}>Previous</Link>}
    <span>Page {page} of {Math.max(1, Math.ceil(total / pageSize))}</span>
    {page * pageSize < total && <Link className="btn-secondary" href={'?page=' + (page + 1)}>Next</Link>}
  </nav>;
}
