import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { generateTicketId } from '@/lib/id-generator';
import { syncTicketToGoogleSheets } from '@/lib/sheets-service';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const customerId = searchParams.get('customerId');
    const engineerId = searchParams.get('engineerId');
    const status = searchParams.get('status');
    const query = searchParams.get('query')?.trim();

    const where: any = {};

    if (customerId) where.customerId = customerId;
    if (engineerId) where.engineerId = engineerId;
    if (status) where.status = status;

    if (query) {
      where.OR = [
        { ticketNumber: { contains: query } },
        { productName: { contains: query } },
        { serialNumber: { contains: query } },
        { problemDescription: { contains: query } },
        { customer: { name: { contains: query } } },
        { customer: { companyName: { contains: query } } },
        { customer: { customerCode: { contains: query } } },
      ];
    }

    const tickets = await prisma.ticket.findMany({
      where,
      include: {
        customer: true,
        engineer: true,
        resolutions: { orderBy: { submittedAt: 'desc' } },
        confirmations: { orderBy: { confirmedAt: 'desc' } },
      },
      orderBy: { createdAt: 'desc' },
    });

    return NextResponse.json({ success: true, tickets });
  } catch (error: any) {
    console.error('Tickets GET Error:', error);
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { customerId, productName, serialNumber, problemDescription, priority, engineerId, visitDate } = body;

    if (!customerId || !productName || !problemDescription) {
      return NextResponse.json({ success: false, message: 'Customer, Product Name, and Problem Description are required.' }, { status: 400 });
    }

    const ticketNumber = await generateTicketId();
    const initialStatus = engineerId ? 'ASSIGNED' : 'NEW';

    const ticket = await prisma.ticket.create({
      data: {
        ticketNumber,
        customerId,
        productName,
        serialNumber: serialNumber || 'N/A',
        problemDescription,
        priority: priority || 'Medium',
        engineerId: engineerId || null,
        visitDate: visitDate || null,
        status: initialStatus,
      },
      include: {
        customer: true,
        engineer: true,
      },
    });

    // Create Audit Log
    await prisma.auditLog.create({
      data: {
        ticketId: ticket.id,
        action: 'Ticket Created',
        actor: 'Company Admin',
        details: `Created ticket ${ticket.ticketNumber} for ${ticket.customer.companyName}`,
      },
    });

    if (engineerId) {
      await prisma.auditLog.create({
        data: {
          ticketId: ticket.id,
          action: 'Engineer Assigned',
          actor: 'Company Admin',
          details: `Assigned engineer ${ticket.engineer?.name}`,
        },
      });
    }

    // Trigger background sync to Google Sheets
    syncTicketToGoogleSheets(ticket.id).catch((err) => console.error('Auto sheets sync error:', err));

    return NextResponse.json({ success: true, ticket });
  } catch (error: any) {
    console.error('Ticket POST Error:', error);
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}
