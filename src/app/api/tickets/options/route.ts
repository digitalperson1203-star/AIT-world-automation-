import { NextResponse } from 'next/server';
import { requireRole, requireSession } from '@/lib/auth-guard';
import { handleApiError } from '@/lib/api-error';
import { prisma } from '@/lib/prisma';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    requireRole('company', await requireSession(request));
    const params = new URL(request.url).searchParams;
    const page = Math.max(0, Math.min(100000, parseInt(params.get('page') || '0', 10) || 0));
    const text = (key: string) => ({ contains: params.get(key)?.trim().slice(0, 100) || '', mode: 'insensitive' as const });
    const customer = text('customer');
    const engineer = text('engineer');
    const engineerOnly = params.get('only') === 'engineer';
    const limit = engineerOnly ? 30 : 250;
    const batch = { take: limit + 1, skip: page * limit };
    const [rows, engineers] = await Promise.all([
      engineerOnly ? [] : prisma.customer.findMany({
        ...batch,
        where: { OR: [{ name: customer }, { companyName: customer }, { customerCode: customer }] },
        select: { id: true, companyName: true, franchiseeCode: true, customerCode: true, name: true },
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
      }),
      prisma.engineer.findMany({
        ...batch,
        where: { OR: [{ name: engineer }, { specialization: engineer }, { franchiseeCode: engineer }] },
        select: { id: true, name: true, specialization: true, franchiseeCode: true },
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
      }),
    ]);
    return NextResponse.json({
      success: true, customers: rows.slice(0, limit), engineers: engineers.slice(0, limit),
      hasMore: rows.length > limit || engineers.length > limit,
    }, {
      headers: { 'Cache-Control': 'private, no-store' },
    });
  } catch (error) {
    return handleApiError(error, 'Ticket options');
  }
}
