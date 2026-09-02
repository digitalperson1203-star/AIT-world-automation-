import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { generateConfirmationId } from '@/lib/id-generator';
import { syncTicketToGoogleSheets } from '@/lib/sheets-service';

export async function POST(request: Request, { params }: { params: { id: string } }) {
  try {
    const { id } = params;
    const body = await request.json();
    const { reopenReason, reopenComments, customerName } = body;

    if (!reopenReason) {
      return NextResponse.json({ success: false, message: 'Reopen reason is required' }, { status: 400 });
    }

    const ticket = await prisma.ticket.findFirst({
      where: {
        OR: [{ id }, { ticketNumber: id }],
      },
      include: { customer: true },
    });

    if (!ticket) {
      return NextResponse.json({ success: false, message: 'Ticket not found' }, { status: 404 });
    }

    const confirmationCode = `${generateConfirmationId(ticket.ticketNumber)}-REOPEN`;

    // Create Confirmation Record for Reopen Action
    const confirmation = await prisma.customerConfirmation.create({
      data: {
        ticketId: ticket.id,
        confirmationCode,
        closedBy: customerName ? `Customer (${customerName})` : `Customer (${ticket.customer.name})`,
        verificationMethod: 'OTP',
        actionType: 'REOPENED',
        reopenReason,
        reopenComments: reopenComments || '',
      },
    });

    // Update Ticket Status to REOPENED
    const updatedTicket = await prisma.ticket.update({
      where: { id: ticket.id },
      data: {
        status: 'REOPENED',
      },
    });

    // Audit Log
    await prisma.auditLog.create({
      data: {
        ticketId: ticket.id,
        action: 'Customer Reopened Ticket',
        actor: `Customer (${ticket.customer.name})`,
        details: `Reopened ticket. Reason: ${reopenReason}. Comments: ${reopenComments || 'None'}`,
      },
    });

    // Sync to Google Sheets
    syncTicketToGoogleSheets(ticket.id).catch((err) => console.error('Sheets sync error:', err));

    return NextResponse.json({
      success: true,
      message: 'Ticket has been reopened and company support team notified.',
      confirmation,
      ticket: updatedTicket,
    });
  } catch (error: any) {
    console.error('Ticket Reopen API Error:', error);
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}
