import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { syncTicketToGoogleSheets } from '@/lib/sheets-service';

export async function POST(request: Request, { params }: { params: { id: string } }) {
  try {
    const { id } = params;
    const body = await request.json();
    const { diagnosis, workPerformed, partsUsed, engineerNotes, attachments } = body;

    if (!diagnosis || !workPerformed) {
      return NextResponse.json({ success: false, message: 'Diagnosis and Work Performed are required fields.' }, { status: 400 });
    }

    const ticket = await prisma.ticket.findFirst({
      where: {
        OR: [{ id }, { ticketNumber: id }],
      },
      include: { engineer: true },
    });

    if (!ticket) {
      return NextResponse.json({ success: false, message: 'Ticket not found' }, { status: 404 });
    }

    // Create Service Resolution Record
    const resolution = await prisma.serviceResolution.create({
      data: {
        ticketId: ticket.id,
        diagnosis,
        workPerformed,
        partsUsed: partsUsed || '',
        engineerNotes: engineerNotes || '',
        attachmentsJson: attachments ? JSON.stringify(attachments) : null,
      },
    });

    // Update Ticket Status to AWAITING_CUSTOMER
    const updatedTicket = await prisma.ticket.update({
      where: { id: ticket.id },
      data: {
        status: 'AWAITING_CUSTOMER',
      },
    });

    // Create Audit Log
    await prisma.auditLog.create({
      data: {
        ticketId: ticket.id,
        action: 'Resolution Submitted',
        actor: ticket.engineer ? `Engineer (${ticket.engineer.name})` : 'Engineer',
        details: 'Submitted service diagnosis and work performed. Status changed to AWAITING_CUSTOMER',
      },
    });

    // Trigger Google Sheets sync
    syncTicketToGoogleSheets(ticket.id).catch((err) => console.error('Sheets sync error:', err));

    return NextResponse.json({
      success: true,
      message: 'Resolution submitted successfully. Waiting for customer confirmation.',
      resolution,
      ticket: updatedTicket,
    });
  } catch (error: any) {
    console.error('Resolution API Error:', error);
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}
