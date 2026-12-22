import { generateAndSendOtp as generateOtpInDb } from './otp-service';
import { prisma } from './prisma';
import { logger } from './logger';

import { canDeliver, getEmailConfig } from './email-config';
export { getEmailConfig };
export type EmailProviderConfig = ReturnType<typeof getEmailConfig>;

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function stripHeaderNewlines(value: string): string {
  return value.replace(/[\r\n]+/g, ' ').trim();
}


/**
 * Sends a real 6-digit OTP email to the registered customer contact address
 */
export async function sendCustomerOtpEmail(
  target: string,
  recipientEmail: string
): Promise<{ success: boolean; message: string; rateLimited?: boolean }> {
  const config = getEmailConfig();
  const failure = { success: false, message: 'Unable to send verification email.' };
  if (!canDeliver(config, recipientEmail)) return failure;
  const otpResult = await generateOtpInDb(target);
  if (!otpResult.success || !otpResult.rawOtp || !otpResult.recordId) {
    return {
      success: false,
      rateLimited: true,
      message: otpResult.message || 'Failed to generate verification code.',
    };
  }

  const rawOtp = otpResult.rawOtp;
  try {
    const res = await fetch('https://api.resend.com/emails', {
      signal: AbortSignal.timeout(10000),
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify({
        from: `AIT WORLD AUTOMATION <${config.fromAddress}>`,
        to: [stripHeaderNewlines(recipientEmail)],
        subject: 'AIT WORLD AUTOMATION - One-Time Verification Code (OTP)',
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #DEE2E6; border-radius: 8px;">
            <div style="background-color: #830006; color: #ffffff; padding: 15px; text-align: center;">
              <div style="font-weight: 800; font-size: 20px; letter-spacing: 0.5px;">AIT WORLD AUTOMATION</div>
              <div style="font-size: 12px; font-weight: normal; margin-top: 2px; color: #ffbab1;">customer service portal</div>
            </div>
            <div style="padding: 20px; color: #191C1D;">
              <h2>Service Ticket Verification Code</h2>
              <p>You have requested access to review or confirm your service ticket.</p>
              <div style="background-color: #F8F9FA; border: 1px solid #DEE2E6; padding: 15px; text-align: center; margin: 20px 0;">
                <span style="font-size: 32px; font-weight: bold; letter-spacing: 5px; color: #A61F1A;">${escapeHtml(rawOtp)}</span>
              </div>
              <p style="font-size: 13px; color: #5B5F63;">This code is valid for 5 minutes. Do not share this code with anyone.</p>
            </div>
            <div style="border-top: 1px solid #DEE2E6; padding-top: 10px; font-size: 11px; color: #5B5F63; text-align: center;">
              AIT WORLD AUTOMATION • Customer Service Portal • Website: https://aitworld.co.in/
            </div>
          </div>
        `,
      }),
    });

    if (res.ok) {
      return { success: true, message: 'Verification email accepted by provider.' };
    }
    logger.warn('Verification email rejected', { status: res.status });
  } catch {
    logger.warn('Verification email request failed');
  }
  // A slower failure must never invalidate a newer request.
  await prisma.otpStore.deleteMany({ where: { id: otpResult.recordId } });
  return failure;
}

/**
 * Dispatches ticket creation notification to registered customer email.
 * If notification provider is not configured, returns explicit isConfigured: false.
 */
export async function sendTicketCreatedNotification(ticketId: string): Promise<{
  success: boolean;
  message: string;
  isConfigured: boolean;
}> {
  const config = getEmailConfig();
  const ticket = await prisma.ticket.findUnique({
    where: { id: ticketId },
    include: { customer: true, engineer: true },
  });

  if (!ticket) {
    return { success: false, message: 'Ticket not found.', isConfigured: Boolean(config.apiKey) };
  }

  if (!canDeliver(config, ticket.customer.email)) {
    return {
      success: false,
      message: 'Email delivery is not configured for this recipient.',
      isConfigured: false,
    };
  }

  try {
    const res = await fetch('https://api.resend.com/emails', {
      signal: AbortSignal.timeout(10000),
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify({
        from: `AIT WORLD AUTOMATION <${config.fromAddress}>`,
        to: [stripHeaderNewlines(ticket.customer.email)],
        subject: stripHeaderNewlines(`[AIT WORLD AUTOMATION] Ticket Created: ${ticket.ticketNumber} - ${ticket.productName}`),
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #DEE2E6; border-radius: 8px;">
            <div style="background-color: #830006; color: #ffffff; padding: 15px; text-align: center;">
              <div style="font-weight: 800; font-size: 20px; letter-spacing: 0.5px;">AIT WORLD AUTOMATION</div>
              <div style="font-size: 12px; font-weight: normal; margin-top: 2px; color: #ffbab1;">customer service portal</div>
            </div>
            <div style="padding: 20px; color: #191C1D;">
              <h2>Service Ticket Created</h2>
              <p>Dear ${escapeHtml(ticket.customer.name)},</p>
              <p>A new service ticket has been created for your equipment:</p>
              <ul>
                <li><strong>Ticket ID:</strong> ${escapeHtml(ticket.ticketNumber)}</li>
                <li><strong>Product:</strong> ${escapeHtml(ticket.productName)}</li>
                <li><strong>Serial Number:</strong> ${escapeHtml(ticket.serialNumber)}</li>
                <li><strong>Priority:</strong> ${escapeHtml(ticket.priority)}</li>
              </ul>
              <p>You can track this ticket in real-time on your customer portal.</p>
            </div>
          </div>
        `,
      }),
    });

    if (res.ok) {
      return {
        success: true,
        message: `Notification email successfully dispatched to ${ticket.customer.email}`,
        isConfigured: true,
      };
    }
    logger.warn('Ticket email rejected', { status: res.status });
  } catch {
    logger.warn('Ticket email request failed');
  }
  return { success: false, message: 'Ticket email could not be sent.', isConfigured: true };
}
