import { checkRateLimit, recordFailedAttempt } from '@/lib/rate-limit';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireSession, requireTicketAccess, verifyRequestOrigin } from '@/lib/auth-guard';
import { parseJsonWithLimit } from '@/lib/payload-guard';
import { ticketIdentifierSchema } from '@/lib/validations';
import { sendTicketCreatedNotification } from '@/lib/email-service';
import { handleApiError, HttpError } from '@/lib/api-error';

export async function POST(request: Request) {
  try {
    verifyRequestOrigin(request);
    const session = await requireSession(request);

    const body = await parseJsonWithLimit(request);
    const { ticketId } = body;

    const parseResult = ticketIdentifierSchema.safeParse(ticketId);
    if (!parseResult.success) {
      throw new HttpError(400, 'Valid ticketId is required.');
    }

    const ticket = await prisma.ticket.findFirst({
      where: {
        OR: [{ id: parseResult.data }, { ticketNumber: parseResult.data }],
      },
    });

    if (!ticket) {
      throw new HttpError(404, 'Ticket not found.');
    }

    // Verify session has access to this ticket before dispatching notification
    requireTicketAccess(ticket, session);

    const key = 'ticket-email:' + ticket.id;
    const options = { maxAttempts: 3, lockoutMinutes: 10 };
    if (!(await checkRateLimit(key, options)).allowed || (await recordFailedAttempt(key, options)).overBudget) {
      throw new HttpError(429, 'Too many notifications. Please retry later.');
    }
    const result = await sendTicketCreatedNotification(ticket.id);
    return NextResponse.json(result);
  } catch (err: any) {
    return handleApiError(err, 'Ticket Created Notification');
  }
}
