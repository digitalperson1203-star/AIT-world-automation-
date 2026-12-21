import { NextResponse } from 'next/server';
import { sendCustomerOtpEmail } from '@/lib/email-service';
import { verifyOtp } from '@/lib/otp-service';
import { prisma } from '@/lib/prisma';
import { signSession, SESSION_COOKIE_NAME, getSessionCookieOptions } from '@/lib/auth-session';
import { checkRateLimit, recordFailedAttempt } from '@/lib/rate-limit';
import { recordSecurityAudit, getClientIp } from '@/lib/security-audit';
import { parseJsonWithLimit } from '@/lib/payload-guard';
import { normalizePhoneNumber } from '@/lib/validations';
import { logger } from '@/lib/logger';
import { handleApiError } from '@/lib/api-error';

const GENERIC_OTP_SENT_MESSAGE =
  'If a matching customer account exists, a verification code has been sent to the registered contact.';

async function findCustomerByTarget(cleanTarget: string) {
  const normalizedEmail = cleanTarget.toLowerCase();
  const normalizedPhone = normalizePhoneNumber(cleanTarget);

  return await prisma.customer.findFirst({
    where: {
      OR: [
        { customerCode: cleanTarget },
        { customerCode: cleanTarget.toUpperCase() },
        { email: normalizedEmail },
        { mobile: normalizedPhone },
        { mobile: cleanTarget },
      ],
    },
  });
}

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const userAgent = request.headers.get('user-agent') || undefined;

  try {
    const body = await parseJsonWithLimit(request);
    const { action, target, otp } = body;

    if (!target || typeof target !== 'string' || !target.trim()) {
      return NextResponse.json({ success: false, message: 'Customer ID or Email is required.' }, { status: 400 });
    }

    const cleanTarget = target.trim();

    if (action === 'send') {
      const ipKey = `otp-send-ip:${ip}`;
      const ipCheck = await checkRateLimit(ipKey, { maxAttempts: 10, lockoutMinutes: 10 });
      if (!ipCheck.allowed) {
        return NextResponse.json(
          { success: false, message: 'Too many OTP requests. Please wait 10 minutes before requesting a new code.' },
          { status: 429 }
        );
      }

      const customer = await findCustomerByTarget(cleanTarget);

      // Canonicalize OTP key to customerCode when customer exists; never send emails to unknown targets
      if (!customer) {
        const unknownKey = `otp-send:${cleanTarget.toLowerCase()}`;
        const unknownCheck = await checkRateLimit(unknownKey, { maxAttempts: 3, lockoutMinutes: 10 });
        if (!unknownCheck.allowed) {
          return NextResponse.json(
            { success: false, message: 'Too many OTP requests. Please wait 10 minutes before requesting a new code.' },
            { status: 429 }
          );
        }
        await Promise.all([
          recordFailedAttempt(ipKey, { maxAttempts: 10, lockoutMinutes: 10 }),
          recordFailedAttempt(unknownKey, { maxAttempts: 3, lockoutMinutes: 10 }),
        ]);

        logger.event('otp_requested', { target: cleanTarget, matchedCustomer: false, ip });
        await recordSecurityAudit({
          event: 'OTP_REQUESTED',
          actor: cleanTarget,
          role: 'customer',
          ip,
          userAgent,
          resource: '/api/auth/otp',
          details: 'OTP requested for unregistered target (no email dispatched)',
        });

        return NextResponse.json({
          success: true,
          message: GENERIC_OTP_SENT_MESSAGE,
        });
      }

      await recordFailedAttempt(ipKey, { maxAttempts: 10, lockoutMinutes: 10 });

      const result = await sendCustomerOtpEmail(customer.customerCode, customer.email);

      logger.event('otp_requested', {
        target: customer.customerCode,
        matchedCustomer: true,
        ip,
      });

      await recordSecurityAudit({
        event: 'OTP_REQUESTED',
        actor: customer.customerCode,
        role: 'customer',
        ip,
        userAgent,
        resource: '/api/auth/otp',
        details: `OTP requested for ${customer.customerCode}`,
      });

      if (!result.success) {
        return NextResponse.json(
          { success: false, message: result.message },
          { status: 429 }
        );
      }

      return NextResponse.json({
        success: true,
        message: GENERIC_OTP_SENT_MESSAGE,
        ...(result.devOtp ? { devOtp: result.devOtp } : {}),
      });
    }

    if (action === 'verify') {
      if (!otp || typeof otp !== 'string') {
        return NextResponse.json({ success: false, message: 'OTP code is required.' }, { status: 400 });
      }

      // Resolve customer first so any alias (email/phone/code) maps to canonical customerCode OTP key
      const customer = await findCustomerByTarget(cleanTarget);
      const otpTargetKey = customer ? customer.customerCode : cleanTarget;

      const result = await verifyOtp(otpTargetKey, otp);
      if (!result.success) {
        logger.event('otp_failed', {
          target: otpTargetKey,
          ip,
          reason: result.message,
        });

        await recordSecurityAudit({
          event: 'OTP_FAILURE',
          actor: otpTargetKey,
          role: 'customer',
          ip,
          userAgent,
          resource: '/api/auth/otp',
          details: `Failed OTP verification: ${result.message}`,
        });

        return NextResponse.json(result, { status: 401 });
      }

      logger.event('otp_verified', {
        target: otpTargetKey,
        customerCode: customer?.customerCode,
        ip,
      });

      await recordSecurityAudit({
        event: 'OTP_SUCCESS',
        actor: customer ? customer.customerCode : otpTargetKey,
        role: 'customer',
        ip,
        userAgent,
        resource: '/api/auth/otp',
        details: 'Customer OTP verification succeeded.',
      });

      const response = NextResponse.json({
        success: true,
        message: 'OTP verified successfully.',
        customer: customer
          ? {
              id: customer.id,
              customerCode: customer.customerCode,
              name: customer.name,
              companyName: customer.companyName,
            }
          : null,
      });

      // Issue signed HTTP-only cookie for customer session
      if (customer) {
        const token = await signSession({
          role: 'customer',
          id: customer.id,
          code: customer.customerCode,
          name: customer.name,
          email: customer.email,
        });

        response.cookies.set(SESSION_COOKIE_NAME, token, getSessionCookieOptions());
      }

      return response;
    }

    return NextResponse.json({ success: false, message: 'Invalid action.' }, { status: 400 });
  } catch (error: any) {
    return handleApiError(error, 'OTP API');
  }
}
