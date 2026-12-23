import { requireSession, requireTicketOwner, requireRole, verifyRequestOrigin } from '@/lib/auth-guard';
import { canDeliver, getEmailConfig } from '@/lib/email-config';
import { NextResponse } from 'next/server';
import { sendCustomerOtpEmail } from '@/lib/email-service';
import { closureTarget, verifyOtp } from '@/lib/otp-service';
import { prisma } from '@/lib/prisma';
import { signSession, SESSION_COOKIE_NAME, getSessionCookieOptions } from '@/lib/auth-session';
import { checkRateLimit, recordFailedAttempt } from '@/lib/rate-limit';
import { recordSecurityAudit, getClientIp } from '@/lib/security-audit';
import { parseJsonWithLimit } from '@/lib/payload-guard';
import { customerByMobile } from '@/lib/customer-mobile';
import { normalizePhoneNumber } from '@/lib/validations';
import { logger } from '@/lib/logger';
import { HttpError, handleApiError } from '@/lib/api-error';

const GENERIC_OTP_SENT_MESSAGE =
  'If eligible, check your registered inbox for a verification code.';

async function findCustomerByTarget(cleanTarget: string) {
  const normalizedEmail = cleanTarget.toLowerCase();
  const normalizedPhone = normalizePhoneNumber(cleanTarget);
  if (/^\+\d{10,15}$/.test(normalizedPhone)) return customerByMobile(normalizedPhone);

  return await prisma.customer.findFirst({
    where: {
      OR: [
        { customerCode: cleanTarget },
        { customerCode: cleanTarget.toUpperCase() },
        { email: { equals: normalizedEmail, mode: 'insensitive' } },
      ],
    },
  });
}

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const userAgent = request.headers.get('user-agent') || undefined;

  try {
    verifyRequestOrigin(request);
    const body = await parseJsonWithLimit(request);
    const { action, target, otp } = body;

    if (!target || typeof target !== 'string' || !target.trim() || target.length > 254 || /[\r\n\0]/.test(target)) {
      return NextResponse.json({ success: false, message: 'Customer ID or Email is required.' }, { status: 400 });
    }

    const cleanTarget = target.trim();

    if (action === 'send') {
      const config = getEmailConfig();
      if (!config.apiKey || !config.fromAddress || (config.testOnly && !config.testRecipient)) {
        return NextResponse.json({ success: false, message: 'Email service unavailable.' }, { status: 503 });
      }
      const ipKey = `otp-send-ip:${ip}`;
      const ipCheck = await checkRateLimit(ipKey, { maxAttempts: 10, lockoutMinutes: 10 });
      if (!ipCheck.allowed) {
        return NextResponse.json(
          { success: false, message: 'Too many OTP requests. Please wait 10 minutes before requesting a new code.' },
          { status: 429 }
        );
      }

      const quota = await recordFailedAttempt(ipKey, { maxAttempts: 10, lockoutMinutes: 10 });
      if (quota.overBudget) {
        return NextResponse.json({ success: false, message: 'Too many requests.' }, { status: 429 });
      }
      let challenge: string | undefined;
      let owner: string | undefined;
      if (body.ticketId !== undefined) {
        const session = await requireSession(request);
        requireRole(['customer', 'company'], session);
        if (typeof body.ticketId !== 'string' || !body.ticketId || body.ticketId.length > 100) {
          throw new HttpError(400, 'Invalid ticket.');
        }
        const ticket = await prisma.ticket.findFirst({
          where: { OR: [{ id: body.ticketId }, { ticketNumber: body.ticketId }] },
          select: { id: true, customerId: true, updatedAt: true, status: true },
        });
        if (!ticket) throw new HttpError(404, 'Service ticket not found.');
        requireTicketOwner(ticket, session);
        if (ticket.status !== 'AWAITING_CUSTOMER') throw new HttpError(409, 'Ticket is not awaiting confirmation.');
        challenge = closureTarget(ticket);
        owner = ticket.customerId;
      }
      const customer = owner
        ? await prisma.customer.findUnique({ where: { id: owner } })
        : await findCustomerByTarget(cleanTarget);

      // Login and closure use separate server-selected challenges.
      if (!customer || !canDeliver(config, customer.email)) {
        const unknownKey = `otp-send:${cleanTarget.toLowerCase()}`;
        const unknownCheck = await checkRateLimit(unknownKey, { maxAttempts: 3, lockoutMinutes: 10 });
        if (!unknownCheck.allowed) {
          return NextResponse.json(
            { success: false, message: 'Too many OTP requests. Please wait 10 minutes before requesting a new code.' },
            { status: 429 }
          );
        }
        await recordFailedAttempt(unknownKey, { maxAttempts: 3, lockoutMinutes: 10 });

        logger.event('otp_requested', { matchedCustomer: false, reason: customer ? 'recipient_ineligible' : 'unknown_customer', ip });
        await recordSecurityAudit({
          event: 'OTP_REQUESTED',
          actor: 'ANONYMOUS',
          role: 'customer',
          ip,
          userAgent,
          resource: '/api/auth/otp',
          details: 'OTP requested for ineligible target (no email dispatched)',
        });

        return NextResponse.json({
          success: true,
          testOnly: config.testOnly,
          message: GENERIC_OTP_SENT_MESSAGE,
        });
      }

      const result = await sendCustomerOtpEmail(challenge ?? customer.customerCode, customer.email);

      logger.event('otp_requested', {
        target: customer.customerCode,
        matchedCustomer: true,
        accepted: result.success,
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

      if (result.rateLimited) {
        return NextResponse.json(
          { success: false, message: result.message },
          { status: 429 }
        );
      }

      // A provider failure must not disclose whether an account exists.
      if (!result.success) logger.warn('OTP dispatch unavailable');
      return NextResponse.json({
        success: true,
        testOnly: config.testOnly,
        message: GENERIC_OTP_SENT_MESSAGE,
      });
    }

    if (action === 'verify') {
      if (typeof otp !== 'string' || !/^\d{6}$/.test(otp)) {
        return NextResponse.json({ success: false, message: 'OTP code is required.' }, { status: 400 });
      }

      // Resolve customer first so any alias (email/phone/code) maps to canonical customerCode OTP key
      const customer = await findCustomerByTarget(cleanTarget);
      if (!customer) {
        return NextResponse.json({ success: false, message: 'Incorrect or expired verification code.' }, { status: 401 });
      }
      const otpTargetKey = customer.customerCode;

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

        return NextResponse.json({ success: false, message: 'Incorrect or expired verification code.' }, { status: 401 });
      }

      logger.event('otp_verified', {
        target: otpTargetKey,
        customerCode: customer.customerCode,
        ip,
      });

      await recordSecurityAudit({
        event: 'OTP_SUCCESS',
        actor: customer.customerCode,
        role: 'customer',
        ip,
        userAgent,
        resource: '/api/auth/otp',
        details: 'Customer OTP verification succeeded.',
      });

      const response = NextResponse.json({
        success: true,
        message: 'OTP verified successfully.',
        customer: {
          id: customer.id,
          customerCode: customer.customerCode,
          name: customer.name,
          companyName: customer.companyName,
        },
      });

      const token = await signSession({
        role: 'customer',
        id: customer.id,
        code: customer.customerCode,
        name: customer.name,
        email: customer.email,
      });
      response.cookies.set(SESSION_COOKIE_NAME, token, getSessionCookieOptions());
      return response;
    }

    return NextResponse.json({ success: false, message: 'Invalid action.' }, { status: 400 });
  } catch (error: any) {
    return handleApiError(error, 'OTP API');
  }
}
