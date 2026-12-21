import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { prisma } from '@/lib/prisma';
import { verifyOtp } from '@/lib/otp-service';
import { generateConfirmationId } from '@/lib/id-generator';
import { syncTicketToGoogleSheets } from '@/lib/sheets-service';
import {
  requireSession,
  requireRole,
  requireTicketOwner,
  transitionTicketStatusCas,
  verifyAllowedTransition,
  verifyRequestOrigin,
} from '@/lib/auth-guard';
import { closeTicketSchema, ticketIdentifierSchema } from '@/lib/validations';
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

    // Only customer or company roles can close tickets
    requireRole(['customer', 'company'], session);

    const idParse = ticketIdentifierSchema.safeParse(params.id);
    if (!idParse.success) {
      throw new HttpError(400, 'Invalid ticket identifier.');
    }
    const id = idParse.data;

    const body = await parseJsonWithLimit(request);

    const parseResult = closeTicketSchema.safeParse(body);
    if (!parseResult.success) {
      throw new HttpError(400, parseResult.error.issues[0]?.message || 'Invalid close ticket request.');
    }

    const { otp, customerName } = parseResult.data;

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

    // Enforce State Machine: Can only close if ticket is in valid state (e.g. AWAITING_CUSTOMER)
    verifyAllowedTransition(ticket.status, 'CLOSED', session.role);

    // Mandatory OTP Verification using canonical customerCode key
    const otpVerify = await verifyOtp(ticket.customer.customerCode, otp);
    if (!otpVerify.success) {
      throw new HttpError(
        401,
        otpVerify.message || 'Invalid or expired OTP code. Customer verification failed.'
      );
    }

    const confirmationCode = generateConfirmationId();
    // High-Entropy Verification Token (256-bit cryptographically random hex, Item 75)
    const verificationToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(verificationToken).digest('hex');

    const closedBy = session.role === 'company'
      ? (session.name ? `Company Admin (${session.name})` : 'Company Administrator')
      : `Customer (${customerName || ticket.customer.name})`;

    const verificationMethod = session.role === 'company' ? 'ADMIN_OTP' : 'OTP';
    const auditAction = session.role === 'company' ? 'Company Admin Closed Ticket' : 'Customer Closed Ticket';

    // Atomic transaction: CAS Ticket Status Update + Customer Confirmation + Tamper-Aware Audit Log
    const result = await prisma.$transaction(async (tx) => {
      const updatedTicket = await transitionTicketStatusCas(tx, {
        ticketId: ticket.id,
        expectedStatus: ticket.status,
        targetStatus: 'CLOSED',
        role: session.role,
      });

      const confirmation = await tx.customerConfirmation.create({
        data: {
          ticketId: ticket.id,
          confirmationCode,
          verificationToken,
          tokenHash,
          closedBy,
          verificationMethod,
          actionType: 'CLOSED',
        },
      });

      await recordAuditLog(
        {
          ticketId: ticket.id,
          action: auditAction,
          actor: closedBy,
          details: `Confirmed service completion via OTP. Confirmation ID: ${confirmationCode}`,
          resource: `Ticket:${ticket.ticketNumber}`,
          beforeState: ticket.status,
          afterState: 'CLOSED',
          reason: 'Customer verified service resolution with one-time password',
          ip,
        },
        tx
      );

      return { confirmation, updatedTicket };
    });

    // Structured server log for business event
    logger.event('ticket_closed', {
      ticketId: ticket.id,
      ticketNumber: ticket.ticketNumber,
      actorId: session.id,
      role: session.role,
      confirmationCode,
    });

    // Background sync to Google Sheets
    syncTicketToGoogleSheets(ticket.id).catch((err) => logger.error('Sheets sync error in ticket close', { error: err }));

    return NextResponse.json({
      success: true,
      message: 'Ticket confirmed and closed successfully.',
      confirmation: result.confirmation,
      ticket: serializeTicketByRole(result.updatedTicket, session.role),
    });
  } catch (error: any) {
    return handleApiError(error, 'Ticket Close API');
  }
}
