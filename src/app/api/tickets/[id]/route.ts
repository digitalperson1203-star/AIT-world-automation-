import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export async function GET(request: Request, { params }: { params: { id: string } }) {
  try {
    const { id } = params;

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
        resolutions: { orderBy: { submittedAt: 'desc' } },
        confirmations: { orderBy: { confirmedAt: 'desc' } },
        auditLogs: { orderBy: { timestamp: 'desc' } },
      },
    });

    if (!ticket) {
      return NextResponse.json({ success: false, message: 'Ticket not found' }, { status: 404 });
    }

    return NextResponse.json({ success: true, ticket });
  } catch (error: any) {
    console.error('Ticket Detail GET Error:', error);
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}
