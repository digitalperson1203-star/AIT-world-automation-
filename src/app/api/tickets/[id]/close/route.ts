import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { verifyOtp } from '@/lib/otp-service';
import { generateConfirmationId } from '@/lib/id-generator';
import { syncTicketToGoogleSheets } from '@/lib/sheets-service';

export async function POST(request: Request, { params }: { params: { id: string } }) {
  try {
    const { id } = params;
    const body = await request.json();
    const { otp, customerName } = body;

    if (!otp || typeof otp !== 'string' || !otp.trim()) {
      return NextResponse.json({ success: false, message: 'OTP verification is mandatory. Ticket cannot be closed without valid customer OTP.' }, { status: 400 });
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

    if (ticket.status === 'CLOSED') {
      return NextResponse.json({ success: false, message: 'Ticket is already closed.' }, { status: 400 });
    }

    // Mandatory OTP Verification (Check target: customer email or customer code)
    const otpVerify = await verifyOtp(ticket.customer.customerCode, otp);
    if (!otpVerify.success) {
      // Try customer email target fallback
      const emailVerify = await verifyOtp(ticket.customer.email, otp);
      if (!emailVerify.success) {
        return NextResponse.json({ success: false, message: 'Invalid or expired OTP code. Customer verification failed.' }, { status: 401 });
      }
    }

    const confirmationCode = generateConfirmationId(ticket.ticketNumber);

    // Create Customer Confirmation Record
    const confirmation = await prisma.customerConfirmation.create({
      data: {
        ticketId: ticket.id,
        confirmationCode,
        closedBy: customerName ? `Customer (${customerName})` : `Customer (${ticket.customer.name})`,
        verificationMethod: 'OTP',
        actionType: 'CLOSED',
      },
    });

    // Update Ticket Status to CLOSED
    const updatedTicket = await prisma.ticket.update({
      where: { id: ticket.id },
      data: {
        status: 'CLOSED',
      },
    });

    // Audit log
    await prisma.auditLog.create({
      data: {
        ticketId: ticket.id,
        action: 'Customer Closed Ticket',
        actor: `Customer (${ticket.customer.name})`,
        details: `Confirmed service completion via OTP. Confirmation ID: ${confirmationCode}`,
      },
    });

    // Sync to Google Sheets
    syncTicketToGoogleSheets(ticket.id).catch((err) => console.error('Sheets sync error:', err));

    return NextResponse.json({
      success: true,
      message: 'Ticket confirmed and closed successfully!',
      confirmation,
      ticket: updatedTicket,
    });
  } catch (error: any) {
    console.error('Ticket Close API Error:', error);
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}
