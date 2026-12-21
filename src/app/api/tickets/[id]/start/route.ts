import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { syncTicketToGoogleSheets } from '@/lib/sheets-service';
import {
  requireSession,
  requireRole,
  requireAssignedEngineer,
  transitionTicketStatusCas,
  verifyAllowedTransition,
  verifyRequestOrigin,
} from '@/lib/auth-guard';
import { ticketIdentifierSchema } from '@/lib/validations';
import { recordAuditLog } from '@/lib/audit-service';
import { getClientIp } from '@/lib/security-audit';
import { serializeTicketByRole } from '@/lib/ticket-dto';
import { logger } from '@/lib/logger';
import { handleApiError, HttpError } from '@/lib/api-error';

export async function POST(request: Request, { params: pendingParams }: { params: Promise<{ id: string }> }) {
  const params = await pendingParams;
  try {
    verifyRequestOrigin(request);
    const session = await requireSession(request);
    const ip = getClientIp(request);

    // Only engineers and company admin may start work
    requireRole(['engineer', 'company'], session);

    const idParse = ticketIdentifierSchema.safeParse(params.id);
    if (!idParse.success) {
      throw new HttpError(400, 'Invalid ticket identifier.');
    }
    const id = idParse.data;

    const ticket = await prisma.ticket.findFirst({
      where: {
        OR: [{ id }, { ticketNumber: id }],
      },
      include: { customer: true, engineer: true },
    });

    if (!ticket) {
      throw new HttpError(404, 'Ticket not found.');
    }

    // Role-based authorization: verify assigned engineer
    requireAssignedEngineer(ticket, session);

    // Validate current status permits starting work (ASSIGNED or REOPENED)
    const allowed = ['ASSIGNED', 'REOPENED'];
    if (!allowed.includes(ticket.status)) {
      throw new HttpError(
        409,
        `Invalid status transition. Cannot start work on ticket with status '${ticket.status}'. Ticket must be ASSIGNED or REOPENED.`
      );
    }

    // Validate transition through state machine
    verifyAllowedTransition(ticket.status, 'IN_PROGRESS', session.role);

    // Atomic transaction: CAS Status update + Tamper-Aware TICKET_STARTED audit log
    const updatedTicket = await prisma.$transaction(async (tx) => {
      const updated = await transitionTicketStatusCas(tx, {
        ticketId: ticket.id,
        expectedStatus: ticket.status,
        targetStatus: 'IN_PROGRESS',
        role: session.role,
      });

      const actorName = session.role === 'company'
        ? (session.name ? `Company Admin (${session.name})` : 'Company Administrator')
        : `Engineer (${ticket.engineer?.name || session.name || session.id})`;

      await recordAuditLog(
        {
          ticketId: ticket.id,
          action: 'TICKET_STARTED',
          actor: actorName,
          details: `Started work on ticket ${ticket.ticketNumber}. Transitioned status from ${ticket.status} to IN_PROGRESS.`,
          resource: `Ticket:${ticket.ticketNumber}`,
          beforeState: ticket.status,
          afterState: 'IN_PROGRESS',
          reason: 'Field engineer commenced diagnostic and repair service',
          ip,
        },
        tx
      );

      return updated;
    });

    // Structured server log for business event
    logger.event('ticket_started', {
      ticketId: ticket.id,
      ticketNumber: ticket.ticketNumber,
      engineerId: updatedTicket.engineerId || session.id,
      actorId: session.id,
      role: session.role,
    });

    // Background sync to Google Sheets
    syncTicketToGoogleSheets(ticket.id).catch((err) => logger.error('Sheets sync error in start ticket', { error: err }));

    return NextResponse.json({
      success: true,
      message: 'Ticket transitioned to IN_PROGRESS. Service work started.',
      ticket: serializeTicketByRole(updatedTicket, session.role),
    });
  } catch (error: any) {
    return handleApiError(error, 'Ticket Start API');
  }
}
