import React from 'react';
import { prisma } from '@/lib/prisma';
import { requirePageSession } from '@/lib/auth-guard';

export const revalidate = 0;

export default async function EngineersPage() {
  await requirePageSession('company');
  const engineers = await prisma.engineer.findMany({
    include: {
      tickets: {
        include: { customer: true },
        orderBy: { createdAt: 'desc' },
      },
    },
    orderBy: { name: 'asc' },
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex justify-between items-center border-b border-border-subtle pb-4">
        <div>
          <h1 className="text-2xl font-bold text-text-primary tracking-tight">Service Engineers</h1>
          <p className="text-sm text-text-secondary">Field engineering team and active ticket assignments</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {engineers.map((eng) => {
          const activeTickets = eng.tickets.filter((t) => t.status !== 'CLOSED');
          return (
            <div key={eng.id} className="card-container bg-white space-y-4">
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
                <div>Mobile: <strong className="text-text-primary">{eng.mobile}</strong></div>
                <div>Active Tickets: <strong className="text-primary-container font-bold">{activeTickets.length}</strong></div>
              </div>

              <div>
                <h4 className="text-xs font-bold text-text-secondary uppercase mb-2">Assigned Tickets</h4>
                {eng.tickets.length === 0 ? (
                  <p className="text-xs text-slate-400 italic">No tickets assigned.</p>
                ) : (
                  <div className="space-y-2">
                    {eng.tickets.slice(0, 3).map((t) => (
                      <div key={t.id} className="text-xs bg-slate-50 p-2 rounded border border-border-subtle flex justify-between items-center">
                        <span className="font-mono font-bold text-primary-container">{t.ticketNumber}</span>
                        <span className="text-slate-600 truncate max-w-[120px]">{t.customer.companyName}</span>
                        <span className="px-1.5 py-0.5 rounded text-[10px] bg-slate-200">{t.status}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
