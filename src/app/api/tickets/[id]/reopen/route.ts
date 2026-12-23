import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { generateConfirmationId } from '@/lib/id-generator';
import {
  requireSession,
  requireRole,
  requireTicketOwner,
  transitionTicketStatusCas,
  verifyAllowedTransition,
  verifyRequestOrigin,
} from '@/lib/auth-guard';
import { reopenTicketSchema, ticketIdentifierSchema } from '@/lib/validations';
import { parseJsonWithLimit } from '@/lib/payload-guard';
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

    // Only customer or company roles are allowed to reopen tickets
    requireRole(['customer', 'company'], session);

    const idParse = ticketIdentifierSchema.safeParse(params.id);
    if (!idParse.success) {
      throw new HttpError(400, 'Invalid ticket identifier.');
    }
    const id = idParse.data;

    const body = await parseJsonWithLimit(request);

    const parseResult = reopenTicketSchema.safeParse(body);
    if (!parseResult.success) {
      throw new HttpError(400, parseResult.error.issues[0]?.message || 'Invalid reopen ticket request.');
    }

    const { reopenReason, reopenComments, customerName } = parseResult.data;

    const ticket = await prisma.ticket.findFirst({
      where: {
        OR: [{ id }, { ticketNumber: id }],
      },
      include: { customer: true },
    });

    if (!ticket) {
      throw new HttpError(404, 'Ticket not found.');
    }

    // Cross-Tenant Authorization: Enforce customer ownership
    requireTicketOwner(ticket, session);

    // Enforce State Machine: Can only reopen if ticket is in valid state (AWAITING_CUSTOMER or CLOSED)
    verifyAllowedTransition(ticket.status, 'REOPENED', session.role);

    const confirmationCode = generateConfirmationId();

    const closedBy = session.role === 'company'
      ? (session.name ? `Company Admin (${session.name})` : 'Company Administrator')
      : `Customer (${customerName || ticket.customer.name})`;

    const verificationMethod = session.role === 'company' ? 'ADMIN_PORTAL' : 'CUSTOMER_PORTAL';
    const auditAction = session.role === 'company' ? 'Admin Reopened Ticket' : 'Customer Reopened Ticket';

    // Atomic transaction: CAS Ticket Status Update + Customer Confirmation + Tamper-Aware Audit Log
    const result = await prisma.$transaction(async (tx) => {
      const updatedTicket = await transitionTicketStatusCas(tx, {
        ticketId: ticket.id,
        expectedStatus: ticket.status,
        targetStatus: 'REOPENED',
        role: session.role,
      });

      await tx.customerConfirmation.updateMany({
        where: { ticketId: ticket.id, actionType: 'CLOSED', tokenRevokedAt: null },
        data: { tokenRevokedAt: new Date(), tokenRevocationReason: 'Ticket reopened' },
      });

      const confirmation = await tx.customerConfirmation.create({
        data: {
          ticketId: ticket.id,
          confirmationCode,
          closedBy,
          verificationMethod,
          actionType: 'REOPENED',
          reopenReason,
          reopenComments: reopenComments || '',
        },
      });

      await recordAuditLog(
        {
          ticketId: ticket.id,
          action: auditAction,
          actor: closedBy,
          details: `Reopened ticket. Reason: ${reopenReason}. Comments: ${reopenComments || 'None'}`,
          resource: `Ticket:${ticket.ticketNumber}`,
          beforeState: ticket.status,
          afterState: 'REOPENED',
          reason: reopenReason,
          ip,
        },
        tx
      );

      return { confirmation, updatedTicket };
    });

    // Structured server log for business event
    logger.event('ticket_reopened', {
      ticketId: ticket.id,
      ticketNumber: ticket.ticketNumber,
      actorId: session.id,
      role: session.role,
      reopenReason,
    });

    return NextResponse.json({
      success: true,
      message: 'Ticket has been reopened and the support team has been notified.',
      confirmation: result.confirmation,
      ticket: serializeTicketByRole(result.updatedTicket, session.role),
    });
  } catch (error: any) {
    return handleApiError(error, 'Ticket Reopen API');
  }
}
