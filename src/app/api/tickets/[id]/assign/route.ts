import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { requireSession, requireRole, verifyAllowedTransition, verifyRequestOrigin } from '@/lib/auth-guard';
import { handleApiError, HttpError } from '@/lib/api-error';
import { parseJsonWithLimit } from '@/lib/payload-guard';
import { ticketIdentifierSchema } from '@/lib/validations';
import { recordAuditLog } from '@/lib/audit-service';
import { getClientIp } from '@/lib/security-audit';

const assignment = z.object({
  engineerId: z.string().trim().min(1).max(100),
  expectedEngineerId: z.string().max(100).nullable(),
}).strict();

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    verifyRequestOrigin(request);
    const session = await requireSession(request);
    requireRole('company', session);
    if (session.id !== 'admin') throw new HttpError(403, 'Administrator access required.');
    const key = ticketIdentifierSchema.safeParse((await params).id);
    const body = assignment.safeParse(await parseJsonWithLimit(request));
    if (!key.success || !body.success) throw new HttpError(400, 'Invalid assignment.');
    const { engineerId, expectedEngineerId } = body.data;
    const result = await prisma.$transaction(async tx => {
      const ticket = await tx.ticket.findFirst({
        where: { OR: [{ id: key.data }, { ticketNumber: key.data }] },
        select: { id: true, status: true, engineerId: true, updatedAt: true },
      });
      if (!ticket) throw new HttpError(404, 'Ticket not found.');
      if (ticket.status === 'CLOSED') throw new HttpError(409, 'Closed tickets cannot be reassigned.');
      if (expectedEngineerId !== ticket.engineerId || engineerId === ticket.engineerId) {
        throw new HttpError(409, 'Check the current assignment and refresh the ticket.');
      }
      const engineer = await tx.engineer.findUnique({ where: { id: engineerId }, select: { id: true } });
      if (!engineer) throw new HttpError(404, 'Engineer not found.');
      const status = ticket.status === 'NEW' ? 'ASSIGNED' : ticket.status;
      if (status !== ticket.status) verifyAllowedTransition(ticket.status, status, session.role);
      const changed = await tx.ticket.updateMany({ where: ticket, data: { engineerId, status } });
      if (!changed.count) throw new HttpError(409, 'Ticket changed. Refresh and try again.');
      await recordAuditLog({
        ticketId: ticket.id, actor: session.id, resource: 'Ticket:' + ticket.id,
        action: ticket.engineerId ? 'TICKET_REASSIGNED' : 'TICKET_ASSIGNED',
        beforeState: JSON.stringify({ engineerId: ticket.engineerId, status: ticket.status }),
        afterState: JSON.stringify({ engineerId, status }), ip: getClientIp(request),
      }, tx);
      return { status, engineerId };
    });
    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    return handleApiError(error, 'Ticket assignment');
  }
}
