import { canDeliver, getEmailConfig } from '@/lib/email-config';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { mobileMatches } from '@/lib/customer-mobile';
import { generateCustomerId } from '@/lib/id-generator';
import { createCustomerSchema, paginationQuerySchema } from '@/lib/validations';
import { requireSession, requireRole, verifyRequestOrigin } from '@/lib/auth-guard';
import { parseJsonWithLimit } from '@/lib/payload-guard';
import { recordAuditLog } from '@/lib/audit-service';
import { getClientIp } from '@/lib/security-audit';
import { handleApiError, HttpError } from '@/lib/api-error';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const session = await requireSession(request);
    // Customer directory is strictly restricted to company administrators
    requireRole('company', session);

    const { searchParams } = new URL(request.url);
    const query = searchParams.get('query')?.trim() || '';

    const paginationResult = paginationQuerySchema.safeParse({
      page: searchParams.get('page') ?? undefined,
      pageSize: searchParams.get('pageSize') ?? undefined,
    });
    if (!paginationResult.success) {
      throw new HttpError(400, 'Invalid pagination parameters.');
    }
    const { page, pageSize } = paginationResult.data;

    const where = query
      ? {
          OR: [
            { customerCode: { contains: query.toUpperCase() } },
            { name: { contains: query, mode: 'insensitive' as const } },
            { companyName: { contains: query, mode: 'insensitive' as const } },
            { tickets: { some: { ticketNumber: { contains: query.toUpperCase() } } } },
            { email: { contains: query.toLowerCase() } },
            { mobile: { contains: query } },
          ],
        }
      : {};

    const [total, customers] = await Promise.all([
      prisma.customer.count({ where }),
      prisma.customer.findMany({
        where,
        select: searchParams.get('options') === '1' ? {
          id: true, customerCode: true, companyName: true, name: true,
        } : {
          id: true,
          customerCode: true,
          name: true,
          companyName: true,
          franchiseeCode: true,
          email: true,
          mobile: true,
          address: true,
          createdAt: true,
          tickets: {
            take: 5,
            orderBy: { createdAt: 'desc' },
            select: {
              id: true,
              ticketNumber: true,
              productName: true,
              status: true,
            },
          },
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);

    const config = getEmailConfig();
    return NextResponse.json({
      success: true,
      customers: customers.map(customer => {
        if (!('email' in customer)) return customer;
        const ready = config.apiKey && config.fromAddress && (!config.testOnly || config.testRecipient);
        const otpEligible = typeof customer.email === 'string' && canDeliver(config, customer.email);
        return { ...customer, otpEligible, otpSetupMissing: !ready, otpTestMode: config.testOnly };
      }),
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.ceil(total / pageSize),
      },
    });
  } catch (error: any) {
    return handleApiError(error, 'Customers GET');
  }
}

export async function POST(request: Request) {
  try {
    verifyRequestOrigin(request);
    const session = await requireSession(request);
    const ip = getClientIp(request);

    // Customer creation is strictly restricted to company administrators
    requireRole('company', session);

    const body = await parseJsonWithLimit(request);

    const parseResult = createCustomerSchema.safeParse(body);
    if (!parseResult.success) {
      throw new HttpError(400, parseResult.error.issues[0]?.message || 'Invalid customer data.');
    }

    const { name, franchiseeCode, mobile, email, address } = parseResult.data;

    // Check duplicate email (normalized)
    const existing = await prisma.customer.findUnique({
      where: { email },
    });
    if (existing) {
      throw new HttpError(409, `A customer with email '${email}' already exists (${existing.customerCode}).`);
    }

    // Atomic transaction: Sequence allocation + Customer Creation + Tamper-Aware Audit Log
    const customer = await prisma.$transaction(async (tx) => {
      const franchisee = await tx.franchisee.findUnique({
        where: { code: franchiseeCode }, select: { name: true, city: true },
      });
      if (!franchisee) throw new HttpError(400, 'Select an existing franchisee.');
      // Serialize competing registrations for this canonical phone only.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${mobile}))`;
      if ((await mobileMatches(tx, mobile)).length) {
        throw new HttpError(409, 'This mobile number is already registered.');
      }
      const customerCode = await generateCustomerId(tx);

      const created = await tx.customer.create({
        data: {
          customerCode,
          name,
          franchiseeCode,
          companyName: franchisee.name ?? franchisee.city,
          mobile,
          email,
          address: address || '',
        },
      });

      await recordAuditLog(
        {
          action: 'Customer Created',
          actor: `${session.role.toUpperCase()} (${session.name || session.id})`,
          details: `Created customer ${created.companyName} (${created.customerCode})`,
          resource: `Customer:${created.customerCode}`,
          beforeState: null,
          afterState: JSON.stringify({ franchiseeCode, name: created.name, email: created.email, mobile: created.mobile }),
          reason: 'Company administrator registered new customer account',
          ip,
        },
        tx
      );

      return created;
    });

    return NextResponse.json({ success: true, customer });
  } catch (error: any) {
    if (error?.code === 'P2002' && error.meta?.target?.includes('email')) {
      return NextResponse.json({ success: false, message: 'This email is already registered.' }, { status: 409 });
    }
    if (error?.code === 'P2002') {
      return NextResponse.json({ success: false, message: 'Customer contact details already registered.' }, { status: 409 });
    }
    return handleApiError(error, 'Customer POST');
  }
}
