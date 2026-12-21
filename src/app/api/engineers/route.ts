import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireSession, requireRole } from '@/lib/auth-guard';
import { handleApiError } from '@/lib/api-error';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const session = await requireSession(request);

    // 1. Customer: Strictly forbidden from accessing engineer directory
    requireRole(['engineer', 'company'], session);

    // 2. Engineer: Least privilege - access ONLY self profile and self assigned workload
    if (session.role === 'engineer') {
      const self = await prisma.engineer.findUnique({
        where: { id: session.id },
        select: {
          id: true,
          name: true,
          email: true,
          mobile: true,
          specialization: true,
          tickets: {
            select: {
              id: true,
              ticketNumber: true,
              status: true,
            },
          },
        },
      });

      return NextResponse.json({
        success: true,
        engineers: self ? [self] : [],
      });
    }

    // 3. Company Administrator: Full access to all engineers + workload
    const engineers = await prisma.engineer.findMany({
      select: {
        id: true,
        name: true,
        email: true,
        mobile: true,
        specialization: true,
        tickets: {
          select: {
            id: true,
            ticketNumber: true,
            status: true,
          },
        },
      },
      orderBy: { name: 'asc' },
    });

    return NextResponse.json({ success: true, engineers });
  } catch (error: any) {
    return handleApiError(error, 'Engineers GET');
  }
}
