import ResetAccess from './ResetAccess';
import Pager from '@/components/Pager';
import { pageNumber, pageSize } from '@/lib/paging';
import React from 'react';
import AddEngineer from '@/components/AddEngineer';
import { prisma } from '@/lib/prisma';
import { requirePageSession } from '@/lib/auth-guard';

export const revalidate = 0;

type EngineerCard = {
  id: string;
  name: string;
  email: string;
  mobile: string;
  specialization: string;
  franchisee: string | null;
  activeCount: number;
  tickets: { id: string; ticketNumber: string; status: string; companyName: string }[];
};

export default async function EngineersPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const currentPage = pageNumber((await searchParams).page);
  const offset = (currentPage - 1) * pageSize;
  const session = await requirePageSession('company');
  // Count the entire workload, but join customers only for the three visible rows.
  const total = await prisma.engineer.count();
  const engineers = await prisma.$queryRaw<EngineerCard[]>`
    SELECT e.id, e.name, e.email, e.mobile, e.specialization,
      COALESCE(f.name || ' — ', '') || f.city || ' (' || f.code || ')' AS franchisee,
      COALESCE(cards.active, 0) AS "activeCount",
      COALESCE(cards.tickets, '[]'::jsonb) AS tickets
    FROM "Engineer" e
    LEFT JOIN "Franchisee" f ON f.code = e."franchiseeCode"
    LEFT JOIN LATERAL (
      SELECT max(t.active)::int AS active,
        jsonb_agg(jsonb_build_object(
          'id', t.id, 'ticketNumber', t."ticketNumber", 'status', t.status,
          'companyName', c."companyName"
        ) ORDER BY t."createdAt" DESC, t.id DESC) AS tickets
      FROM (
        SELECT id, "customerId", "ticketNumber", status, "createdAt",
          count(*) FILTER (WHERE status <> 'CLOSED') OVER () AS active
        FROM "Ticket"
        WHERE "engineerId" = e.id
        ORDER BY "createdAt" DESC, id DESC
        LIMIT 3
      ) t
      JOIN "Customer" c ON c.id = t."customerId"
    ) cards ON true
    ORDER BY e.name, e.id LIMIT ${pageSize} OFFSET ${offset}
  `;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap gap-3 justify-between items-center border-b border-border-subtle pb-4">
        <div>
          <h1 className="text-2xl font-bold text-text-primary tracking-tight">Service Engineers</h1>
          <p className="text-sm text-text-secondary">Field engineering team and active ticket assignments</p>
        </div>
        <AddEngineer />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
        {engineers.map((eng) => {
          return (
            <div key={eng.id} className="card-container min-w-0 break-words bg-white space-y-4 max-sm:p-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-slate-100 text-slate-700 rounded-full flex items-center justify-center font-bold">
                  {eng.name.split(' ').map((n) => n[0]).join('')}
                </div>
                <div>
                  <h3 className="font-bold text-text-primary text-base">{eng.name}</h3>
                  <p className="text-xs text-text-secondary">{eng.specialization}</p>
                </div>
              </div>

              <div className="border-t border-b border-border-subtle py-3 text-xs space-y-1">
                <div>Email: <strong className="text-text-primary">{eng.email}</strong></div>
                <div className="break-words">Franchisee: <strong>{eng.franchisee ?? 'Unassigned'}</strong></div>
                <div>Mobile: <strong className="text-text-primary">{eng.mobile}</strong></div>
                <div>Active Tickets: <strong className="text-primary-container font-bold">{eng.activeCount}</strong></div>
              </div>

              <div>
                <h4 className="text-xs font-bold text-text-secondary uppercase mb-2">Assigned Tickets</h4>
                {eng.tickets.length === 0 ? (
                  <p className="text-xs text-slate-400 italic">No tickets assigned.</p>
                ) : (
                  <div className="space-y-2">
                    {eng.tickets.map((t) => (
                      <div key={t.id} className="text-xs bg-slate-50 p-2 rounded border border-border-subtle flex flex-wrap gap-1 justify-between items-center">
                        <span className="font-mono font-bold text-primary-container">{t.ticketNumber}</span>
                        <span className="text-slate-600 truncate max-w-[120px]">{t.companyName}</span>
                        <span className="px-1.5 py-0.5 rounded text-[10px] bg-slate-200">{t.status}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              {session.id === 'admin' && <ResetAccess id={eng.id} name={eng.name} />}
            </div>
          );
        })}
      </div>
      <Pager page={currentPage} total={total} />
    </div>
  );
}
