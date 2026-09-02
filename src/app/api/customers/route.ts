import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { generateCustomerId } from '@/lib/id-generator';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const query = searchParams.get('query')?.trim() || '';

    let customers;
    if (query) {
      customers = await prisma.customer.findMany({
        where: {
          OR: [
            { customerCode: { contains: query } },
            { name: { contains: query } },
            { companyName: { contains: query } },
            { email: { contains: query } },
            { mobile: { contains: query } },
            {
              tickets: {
                some: {
                  ticketNumber: { contains: query },
                },
              },
            },
          ],
        },
        include: {
          tickets: {
            orderBy: { createdAt: 'desc' },
          },
        },
        orderBy: { createdAt: 'desc' },
      });
    } else {
      customers = await prisma.customer.findMany({
        include: {
          tickets: {
            orderBy: { createdAt: 'desc' },
          },
        },
        orderBy: { createdAt: 'desc' },
      });
    }

    return NextResponse.json({ success: true, customers });
  } catch (error: any) {
    console.error('Customers GET Error:', error);
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { name, companyName, mobile, email, address } = body;

    if (!name || !mobile || !email) {
      return NextResponse.json({ success: false, message: 'Name, Mobile, and Email are required.' }, { status: 400 });
    }

    const customerCode = await generateCustomerId();

    const customer = await prisma.customer.create({
      data: {
        customerCode,
        name,
        companyName: companyName || name,
        mobile,
        email,
        address: address || '',
      },
    });

    await prisma.auditLog.create({
      data: {
        action: 'Customer Created',
        actor: 'Admin',
        details: `Created customer ${customer.companyName} (${customer.customerCode})`,
      },
    });

    return NextResponse.json({ success: true, customer });
  } catch (error: any) {
    console.error('Customer POST Error:', error);
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}
