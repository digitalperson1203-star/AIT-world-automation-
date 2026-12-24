import { prisma } from './prisma';
import { reportResolution } from './report-resolution';
import type { SessionData } from './auth-session';

export function closureReport(ticketId: string, session: SessionData) {
  return prisma.ticket.findFirst({
    where: {
      OR: [{ id: ticketId }, { ticketNumber: ticketId }],
      ...(session.role === 'customer' ? { customerId: session.id } :
        session.role === 'engineer' ? { engineerId: session.id } : {}),
    },
    select: {
      id: true, customerId: true, engineerId: true, ticketNumber: true, status: true,
      productName: true, serialNumber: true, problemDescription: true, visitDate: true, createdAt: true,
      customer: { select: { companyName: true, name: true, customerCode: true } },
      engineer: { select: { name: true } },
      resolutions: reportResolution(session.role),
      confirmations: {
        take: 1, orderBy: [{ confirmedAt: 'desc' }, { id: 'desc' }],
        select: { confirmationCode: true, closedBy: true, verificationMethod: true, confirmedAt: true,
          actionType: true, reopenReason: true, reopenComments: true },
      },
    },
  });
}

export function confirmationTime(value: Date) {
  return value.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) + ' IST';
}
