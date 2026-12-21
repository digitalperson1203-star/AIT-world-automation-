import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { generateTicketId } from '@/lib/id-generator';
import { syncTicketToGoogleSheets } from '@/lib/sheets-service';
import {
  createTicketSchema,
  customerIdentifierSchema,
  engineerIdentifierSchema,
  paginationQuerySchema,
  ticketStatusSchema,
} from '@/lib/validations';
import { requireSession, requireRole, verifyRequestOrigin } from '@/lib/auth-guard';
import { parseJsonWithLimit } from '@/lib/payload-guard';
import { serializeTicketByRole } from '@/lib/ticket-dto';
import { recordAuditLog } from '@/lib/audit-service';
import { getClientIp } from '@/lib/security-audit';
import { logger } from '@/lib/logger';
import { handleApiError, HttpError } from '@/lib/api-error';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const session = await requireSession(request);

    const { searchParams } = new URL(request.url);
    const customerId = searchParams.get('customerId');
    const engineerId = searchParams.get('engineerId');
    const status = searchParams.get('status');
    const query = searchParams.get('query')?.trim();

    const where: any = {};

    // Cross-Tenant Data Isolation enforced server-side
    if (session.role === 'customer') {
      where.customerId = session.id; // Customer strictly restricted to their own tickets
    } else if (session.role === 'engineer') {
      where.engineerId = session.id; // Engineer strictly restricted to their assigned tickets
    } else if (session.role === 'company') {
      if (customerId) {
        const cParse = customerIdentifierSchema.safeParse(customerId);
        if (!cParse.success) throw new HttpError(400, 'Invalid customerId filter.');
        where.customerId = cParse.data;
      }
      if (engineerId) {
        const eParse = engineerIdentifierSchema.safeParse(engineerId);
        if (!eParse.success) throw new HttpError(400, 'Invalid engineerId filter.');
        where.engineerId = eParse.data;
      }
    }

    if (status) {
      const sParse = ticketStatusSchema.safeParse(status);
      if (!sParse.success) throw new HttpError(400, 'Invalid ticket status filter.');
      where.status = sParse.data;
    }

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

    const paginationResult = paginationQuerySchema.safeParse({
      page: searchParams.get('page') ?? undefined,
      pageSize: searchParams.get('pageSize') ?? undefined,
    });
    if (!paginationResult.success) {
      throw new HttpError(400, 'Invalid pagination parameters.');
    }
    const { page, pageSize } = paginationResult.data;

    const [total, tickets] = await prisma.$transaction([
      prisma.ticket.count({ where }),
      prisma.ticket.findMany({
        where,
        select: {
          id: true,
          ticketNumber: true,
          productName: true,
          serialNumber: true,
          problemDescription: true,
          priority: true,
          visitDate: true,
          status: true,
          createdAt: true,
          updatedAt: true,
          customer: {
            select: {
              id: true,
              customerCode: true,
              name: true,
              companyName: true,
            },
          },
          engineer: {
            select: {
              id: true,
              name: true,
              specialization: true,
            },
          },
          resolutions: {
            orderBy: { submittedAt: 'desc' },
            take: 1,
            select: {
              id: true,
              diagnosis: true,
              workPerformed: true,
              partsUsed: true,
              engineerNotes: true,
              submittedAt: true,
            },
          },
          confirmations: {
            orderBy: { confirmedAt: 'desc' },
            take: 1,
            select: {
              id: true,
              confirmationCode: true,
              closedBy: true,
              actionType: true,
              confirmedAt: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ], { isolationLevel: 'RepeatableRead' });

    // Minimize customer data with explicit DTO serialization
    const sanitizedTickets = tickets.map((t) => serializeTicketByRole(t, session.role));

    return NextResponse.json({
      success: true,
      tickets: sanitizedTickets,
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.ceil(total / pageSize),
      },
    });
  } catch (error: any) {
    return handleApiError(error, 'Tickets GET');
  }
}

export async function POST(request: Request) {
  try {
    verifyRequestOrigin(request);
    const session = await requireSession(request);
    const ip = getClientIp(request);

    // Only company and customer accounts may create tickets
    requireRole(['company', 'customer'], session);

    const body = await parseJsonWithLimit(request);

    // Prevent customer assignment manipulation
    if (session.role === 'customer') {
      if (body.engineerId) {
        throw new HttpError(403, 'Forbidden: Customers are not permitted to assign engineers.');
      }
      if (body.customerId && body.customerId !== session.id) {
        throw new HttpError(403, 'Forbidden: Customers cannot create tickets for other accounts.');
      }
    }

    const parseResult = createTicketSchema.safeParse(body);
    if (!parseResult.success) {
      throw new HttpError(400, parseResult.error.issues[0]?.message || 'Invalid ticket data.');
    }

    const { customerId, productName, serialNumber, problemDescription, priority, engineerId, visitDate } =
      parseResult.data;

    // If caller is a customer, enforce that customerId is their own
    const effectiveCustomerId = session.role === 'customer' ? session.id : customerId;

    // Customers cannot choose engineers; only company/admin can assign engineers (convert empty string to null)
    const effectiveEngineerId = session.role === 'company' && engineerId ? engineerId : null;
    const effectiveVisitDate = session.role === 'company' && visitDate ? visitDate : null;

    // Verify customer exists
    const customer = await prisma.customer.findUnique({
      where: { id: effectiveCustomerId },
    });

    if (!customer) {
      throw new HttpError(404, 'Specified customer does not exist.');
    }

    if (effectiveEngineerId) {
      const engineer = await prisma.engineer.findUnique({
        where: { id: effectiveEngineerId },
      });
      if (!engineer) {
        throw new HttpError(404, 'Specified engineer does not exist.');
      }
    }

    const initialStatus = effectiveEngineerId ? 'ASSIGNED' : 'NEW';

    // Atomic transaction: Sequence allocation + Ticket Creation + Tamper-Aware Audit Log(s)
    const ticket = await prisma.$transaction(async (tx) => {
      const ticketNumber = await generateTicketId(tx);

      const created = await tx.ticket.create({
        data: {
          ticketNumber,
          customerId: effectiveCustomerId,
          productName,
          serialNumber: serialNumber || 'N/A',
          problemDescription,
          priority: priority || 'Medium',
          engineerId: effectiveEngineerId,
          visitDate: effectiveVisitDate,
          status: initialStatus,
        },
        include: {
          customer: true,
          engineer: true,
        },
      });

      await recordAuditLog(
        {
          ticketId: created.id,
          action: 'Ticket Created',
          actor: `${session.role.toUpperCase()} (${session.name || session.id})`,
          details: `Created ticket ${created.ticketNumber} for ${created.customer.companyName}`,
          resource: `Ticket:${created.ticketNumber}`,
          beforeState: null,
          afterState: initialStatus,
          reason: 'Initial ticket filing',
          ip,
        },
        tx
      );

      if (effectiveEngineerId) {
        await recordAuditLog(
          {
            ticketId: created.id,
            action: 'Engineer Assigned',
            actor: `${session.role.toUpperCase()} (${session.name || session.id})`,
            details: `Assigned engineer ${created.engineer?.name || effectiveEngineerId}`,
            resource: `Ticket:${created.ticketNumber}`,
            beforeState: 'NEW',
            afterState: 'ASSIGNED',
            reason: 'Company dispatcher assigned field engineer',
            ip,
          },
          tx
        );
      }

      return created;
    });

    // Structured server log for business event
    logger.event('ticket_created', {
      ticketId: ticket.id,
      ticketNumber: ticket.ticketNumber,
      customerId: effectiveCustomerId,
      actorId: session.id,
      role: session.role,
    });

    // Background sync to Google Sheets
    syncTicketToGoogleSheets(ticket.id).catch((err) => logger.error('Auto sheets sync error', { error: err }));

    return NextResponse.json({
      success: true,
      ticket: serializeTicketByRole(ticket, session.role),
    });
  } catch (error: any) {
    return handleApiError(error, 'Ticket POST');
  }
}
