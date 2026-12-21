import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSheetsSyncStatus, syncTicketToGoogleSheets } from '@/lib/sheets-service';
import { requireSession, requireRole, verifyRequestOrigin } from '@/lib/auth-guard';
import { parseJsonWithLimit } from '@/lib/payload-guard';
import { ticketIdentifierSchema } from '@/lib/validations';
import { handleApiError, HttpError } from '@/lib/api-error';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const session = await requireSession(request);
    requireRole('company', session);

    const status = await getSheetsSyncStatus();
    return NextResponse.json({ success: true, ...status });
  } catch (error: any) {
    return handleApiError(error, 'Sheets Sync GET');
  }
}

export async function POST(request: Request) {
  try {
    verifyRequestOrigin(request);
    const session = await requireSession(request);
    requireRole('company', session);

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
      select: { id: true, ticketNumber: true },
    });

    if (!ticket) {
      throw new HttpError(404, 'Ticket not found.');
    }

    await syncTicketToGoogleSheets(ticket.id);

    return NextResponse.json({
      success: true,
      message: 'Ticket synchronization to Google Sheets queued asynchronously.',
      ticketId: ticket.id,
    });
  } catch (error: any) {
    return handleApiError(error, 'Sheets Sync POST');
  }
}
