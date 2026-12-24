import { notFound } from 'next/navigation';
import { requirePageSession } from '@/lib/auth-guard';
import { prisma } from '@/lib/prisma';
import { ticketStatusSchema } from '@/lib/validations';
import DownloadForm from './DownloadForm';

export default async function Downloads() {
  const session = await requirePageSession('company');
  if (session.id !== 'admin') notFound();
  const [franchisees, engineers] = await Promise.all([
    prisma.franchisee.findMany({ orderBy: { name: 'asc' }, select: { name: true, code: true, city: true } }),
    prisma.engineer.findMany({ orderBy: { name: 'asc' }, select: { id: true, name: true, franchiseeCode: true } }),
  ]);
  return <div className="mx-auto max-w-5xl space-y-5">
    <h1 className="text-2xl font-bold">Downloads</h1>
    <DownloadForm statuses={ticketStatusSchema.options}
      franchisees={franchisees.map(f => [f.code, [f.name, f.city, f.code].filter(Boolean).join(' · ')])}
      engineers={engineers.map(e => [e.id, [e.name, e.franchiseeCode].filter(Boolean).join(' · ')])} />
  </div>;
}
