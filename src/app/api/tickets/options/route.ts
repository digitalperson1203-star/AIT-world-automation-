import { NextResponse } from 'next/server';
import { requireRole, requireSession } from '@/lib/auth-guard';
import { handleApiError } from '@/lib/api-error';
import { prisma } from '@/lib/prisma';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    requireRole('company', await requireSession(request));
    const [customers, engineers] = await Promise.all([
      prisma.customer.findMany({
        select: { id: true, companyName: true, customerCode: true, name: true },
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      }),
      prisma.engineer.findMany({
        select: { id: true, name: true, specialization: true },
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
      }),
    ]);
    return NextResponse.json({ success: true, customers, engineers }, {
      headers: { 'Cache-Control': 'private, no-store' },
    });
  } catch (error) {
    return handleApiError(error, 'Ticket options');
  }
}
