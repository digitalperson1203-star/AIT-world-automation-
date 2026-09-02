import { NextResponse } from 'next/server';
import { sendCustomerOtpEmail } from '@/lib/email-service';
import { verifyOtp } from '@/lib/otp-service';
import { prisma } from '@/lib/prisma';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { action, target, otp } = body;

    if (!target) {
      return NextResponse.json({ success: false, message: 'Customer ID or Email is required' }, { status: 400 });
    }

    if (action === 'send') {
      // Find customer by customerCode or email
      const customer = await prisma.customer.findFirst({
        where: {
          OR: [
            { customerCode: target },
            { email: target },
          ],
        },
      });

      const recipientEmail = customer ? customer.email : target;
      const result = await sendCustomerOtpEmail(target, recipientEmail);
      return NextResponse.json(result);
    }

    if (action === 'verify') {
      if (!otp) {
        return NextResponse.json({ success: false, message: 'OTP code is required' }, { status: 400 });
      }
      const result = await verifyOtp(target, otp);
      return NextResponse.json(result);
    }

    return NextResponse.json({ success: false, message: 'Invalid action' }, { status: 400 });
  } catch (error: any) {
    console.error('OTP API Error:', error);
    return NextResponse.json({ success: false, message: 'Authentication request failed' }, { status: 500 });
  }
}
