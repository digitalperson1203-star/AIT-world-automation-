import { generateAndSendOtp as generateOtpInDb } from './otp-service';
import { defaults, emailHeaderBackground, otpWarning, substitute, type Kind } from './email-templates';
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


async function render(kind: Kind, values: Record<string, string> = {}, otp?: string) {
  const template = await prisma.emailTemplate.findUnique({ where: { kind } }) ?? defaults[kind];
  const body = escapeHtml(substitute(template.body, values)).replace(/\r?\n/g, '<br>');
  return {
    subject: stripHeaderNewlines(substitute(template.subject, values)),
    html: `<div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;border:1px solid #dee2e6">
      <div style="background-color:${emailHeaderBackground};color:white;padding:16px;font-weight:bold">AIT WORLD AUTOMATION</div>
      <div style="padding:20px;line-height:1.6;color:#191c1d">${body}
      ${otp ? '<p style="font-size:32px;font-weight:bold;letter-spacing:5px;color:#a61f1a">' + escapeHtml(otp) + '</p><p>' + otpWarning + '</p>' : ''}
      </div></div>`,
  };
}

type TicketMessage = {
  id: string; ticketNumber: string; productName: string; serialNumber: string; priority: string;
  customer: { name: string; customerCode: string; companyName: string };
  engineer?: { name: string } | null;
};

function ticketFields(ticket: TicketMessage) {
  return { ticketNumber: ticket.ticketNumber, product: ticket.productName, serialNumber: ticket.serialNumber,
    priority: ticket.priority, customerName: ticket.customer.name, customerCode: ticket.customer.customerCode,
    franchiseeName: ticket.customer.companyName, engineer: ticket.engineer?.name ?? 'Unassigned' };
}

export async function notifyFranchisee(ticket: TicketMessage, email: string | null) {
  if (!email) return 'No franchisee email on file.';
  const config = getEmailConfig();
  if (!canDeliver(config, email)) return 'Email delivery is not enabled for this franchisee.';
  try {
    const message = await render('franchisee', ticketFields(ticket));
    const res = await fetch('https://api.resend.com/emails', {
      signal: AbortSignal.timeout(10000), method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + config.apiKey,
        'Idempotency-Key': 'franchisee-ticket-' + ticket.id },
      body: JSON.stringify({ from: 'AIT WORLD AUTOMATION <' + config.fromAddress + '>',
        to: [stripHeaderNewlines(email)], ...message }),
    });
    if (res.ok) return 'Franchisee email accepted for delivery.';
    logger.warn('Franchisee email rejected', { status: res.status, ticketId: ticket.id });
  } catch {
    logger.warn('Franchisee notification failed', { ticketId: ticket.id });
  }
  return 'Franchisee email failed. The ticket was saved.';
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
        ...await render('otp', {}, rawOtp),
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
        ...await render('customer', ticketFields(ticket)),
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
