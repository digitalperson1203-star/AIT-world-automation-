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
import { submitResolutionSchema, ticketIdentifierSchema } from '@/lib/validations';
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

    // Only engineers and company admin may submit resolutions
    requireRole(['engineer', 'company'], session);

    const idParse = ticketIdentifierSchema.safeParse(params.id);
    if (!idParse.success) {
      throw new HttpError(400, 'Invalid ticket identifier.');
    }
    const id = idParse.data;

    const body = await parseJsonWithLimit(request);

    const parseResult = submitResolutionSchema.safeParse(body);
    if (!parseResult.success) {
      throw new HttpError(400, parseResult.error.issues[0]?.message || 'Invalid resolution payload');
    }

    const { diagnosis, workPerformed, partsUsed, engineerNotes, attachments } = parseResult.data;

    const ticket = await prisma.ticket.findFirst({
      where: {
        OR: [{ id }, { ticketNumber: id }],
      },
      include: { engineer: true },
    });

    if (!ticket) {
      throw new HttpError(404, 'Ticket not found.');
    }

    // Role-based authorization: verify assigned engineer
    requireAssignedEngineer(ticket, session);

    // Require ticket status to be IN_PROGRESS
    if (ticket.status !== 'IN_PROGRESS') {
      throw new HttpError(409, 'Ticket must be in progress to submit resolution.');
    }

    // Enforce State Machine: Submitting resolution moves ticket from IN_PROGRESS to AWAITING_CUSTOMER
    verifyAllowedTransition(ticket.status, 'AWAITING_CUSTOMER', session.role);

    // Atomic transaction: CAS Ticket Update + Resolution + Tamper-Aware Audit Log
    const result = await prisma.$transaction(async (tx) => {
      const updatedTicket = await transitionTicketStatusCas(tx, {
        ticketId: ticket.id,
        expectedStatus: ticket.status,
        targetStatus: 'AWAITING_CUSTOMER',
        role: session.role,
      });

      if (attachments?.length) {
        const filenames = [...new Set(attachments.map(file => file.split('/').pop()!))];
        const linked = await tx.attachment.updateMany({
          where: {
            filename: { in: filenames },
            OR: [
              { ticketId: ticket.id },
              { ticketId: null, uploadedByRole: session.role, uploadedById: session.id },
            ],
          },
          data: { ticketId: ticket.id },
        });
        if (linked.count !== filenames.length) throw new HttpError(403, 'Invalid attachment for this ticket.');
      }

      const resolution = await tx.serviceResolution.create({
        data: {
          ticketId: ticket.id,
          diagnosis,
          workPerformed,
          partsUsed: partsUsed || '',
          engineerNotes: engineerNotes || '',
          attachmentsJson: attachments ? JSON.stringify(attachments) : null,
        },
      });

      await recordAuditLog(
        {
          ticketId: ticket.id,
          action: 'Resolution Submitted',
          actor: `${session.role.toUpperCase()} (${session.name || session.id})`,
          details: 'Submitted service diagnosis and work performed. Status changed to AWAITING_CUSTOMER.',
          resource: `Ticket:${ticket.ticketNumber}`,
          beforeState: 'IN_PROGRESS',
          afterState: 'AWAITING_CUSTOMER',
          reason: 'Service completed. Pending customer OTP verification.',
          ip,
        },
        tx
      );

      return { resolution, updatedTicket };
    });

    // Structured server log for business event
    logger.event('ticket_resolution_submitted', {
      ticketId: ticket.id,
      ticketNumber: ticket.ticketNumber,
      actorId: session.id,
      role: session.role,
    });

    // Background sync to Google Sheets
    syncTicketToGoogleSheets(ticket.id).catch((err) => logger.error('Sheets sync error in resolution', { error: err }));

    return NextResponse.json({
      success: true,
      message: 'Resolution submitted successfully. Waiting for customer confirmation.',
      resolution: result.resolution,
      ticket: serializeTicketByRole(result.updatedTicket, session.role),
    });
  } catch (error: any) {
    return handleApiError(error, 'Resolution API');
  }
}
