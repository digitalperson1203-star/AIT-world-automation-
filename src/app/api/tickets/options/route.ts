import { NextResponse } from 'next/server';
import { requireRole, requireSession } from '@/lib/auth-guard';
import { handleApiError } from '@/lib/api-error';
import { prisma } from '@/lib/prisma';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    requireRole('company', await requireSession(request));
    const params = new URL(request.url).searchParams;
    const customerId = params.get('customerId');
    const text = (key: string) => ({ contains: params.get(key)?.trim().slice(0, 100) || '', mode: 'insensitive' as const });
    const customer = text('customer');
    const engineer = text('engineer');
    const engineerOnly = params.get('only') === 'engineer';
    const [rows, engineers] = await Promise.all([
      engineerOnly ? [] : prisma.customer.findMany({
        take: 30,
        where: { OR: [{ name: customer }, { companyName: customer }, { customerCode: customer }] },
        select: { id: true, companyName: true, customerCode: true, name: true },
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      }),
      prisma.engineer.findMany({
        take: 30,
        where: { OR: [{ name: engineer }, { specialization: engineer }, { franchiseeCode: engineer }] },
        select: { id: true, name: true, specialization: true, ...(engineerOnly ? { franchiseeCode: true } : {}) },
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
      }),
    ]);
    const customers = [...rows];
    if (!engineerOnly && customerId && !customers.some(c => c.id === customerId)) {
      const selected = await prisma.customer.findUnique({
        where: { id: customerId }, select: { id: true, companyName: true, customerCode: true, name: true },
      });
      if (selected) customers.unshift(selected);
    }
    return NextResponse.json({ success: true, customers, engineers }, {
      headers: { 'Cache-Control': 'private, no-store' },
    });
  } catch (error) {
    return handleApiError(error, 'Ticket options');
  }
}
