import { pageNumber, pageSize } from '@/lib/paging';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireSession, requireTicketAccess } from '@/lib/auth-guard';
import { ticketIdentifierSchema } from '@/lib/validations';
import { serializeTicketByRole } from '@/lib/ticket-dto';
import { handleApiError, HttpError } from '@/lib/api-error';

export async function GET(request: Request, { params: pendingParams }: { params: Promise<{ id: string }> }) {
  const params = await pendingParams;
  try {
    const session = await requireSession(request);

    // Validate ID param format
    const idParse = ticketIdentifierSchema.safeParse(params.id);
    if (!idParse.success) {
      throw new HttpError(400, 'Invalid ticket identifier.');
    }
    const id = idParse.data;

    const historyPage = pageNumber(new URL(request.url).searchParams.get('historyPage'));
    const skip = (historyPage - 1) * pageSize;
    const ticket = await prisma.ticket.findFirst({
      where: {
        OR: [
          { id },
          { ticketNumber: id },
        ],
      },
      include: {
        customer: true,
        engineer: true,
        resolutions: { skip, take: pageSize, orderBy: [{ submittedAt: 'desc' }, { id: 'desc' }] },
        confirmations: { skip, take: pageSize, orderBy: [{ confirmedAt: 'desc' }, { id: 'desc' }] },
        auditLogs: { skip, take: pageSize, orderBy: [{ timestamp: 'desc' }, { id: 'desc' }] },
      },
    });

    if (!ticket) {
      throw new HttpError(404, 'Ticket not found.');
    }

    // Cross-Tenant Authorization Guard
    requireTicketAccess(ticket, session);

    // Minimize customer data with explicit DTO
    const serializedTicket = serializeTicketByRole(ticket, session.role);

    return NextResponse.json({ success: true, ticket: serializedTicket });
  } catch (error: any) {
    return handleApiError(error, 'Ticket Detail GET');
  }
}
