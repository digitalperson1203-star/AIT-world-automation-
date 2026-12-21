import { generateAndSendOtp as generateOtpInDb } from './otp-service';
import { prisma } from './prisma';
import { logger } from './logger';

export interface EmailProviderConfig {
  apiKey?: string;
  fromAddress: string;
  isProduction: boolean;
}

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

export function getEmailConfig(): EmailProviderConfig {
  return {
    apiKey: process.env.EMAIL_PROVIDER_API_KEY,
    fromAddress: stripHeaderNewlines(
      process.env.SMTP_FROM || process.env.EMAIL_FROM_ADDRESS || 'support@aitworld.co.in'
    ),
    isProduction: process.env.NODE_ENV === 'production',
  };
}

/**
 * Sends a real 6-digit OTP email to the registered customer contact address
 */
export async function sendCustomerOtpEmail(
  target: string,
  recipientEmail: string
): Promise<{ success: boolean; message: string; devOtp?: string }> {
  const otpResult = await generateOtpInDb(target);
  if (!otpResult.success || !otpResult.rawOtp) {
    return {
      success: false,
      message: otpResult.message || 'Failed to generate verification code.',
    };
  }

  const rawOtp = otpResult.rawOtp;
  const config = getEmailConfig();

  // If Email Provider API Key is configured (e.g., Resend, SendGrid, SMTP REST API)
  if (config.apiKey) {
    try {
      // Send HTTP REST email request to provider (e.g. Resend API)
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
        logger.info(`[EMAIL OTP PROVIDER] Real OTP email delivered`);
        return {
          success: true,
          message: 'Verification code sent to registered contact.',
        };
      } else {
        const errText = await res.text();
        logger.error('[EMAIL OTP PROVIDER ERROR]', { details: errText });
      }
    } catch (err: any) {
      logger.error('[EMAIL OTP EXCEPTION]', { error: err });
    }
  }

  // Fallback if provider credentials not connected
  return {
    success: true,
    message: 'Verification code generated.',
    devOtp: config.isProduction ? undefined : otpResult.devOtp,
  };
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

  if (!config.apiKey) {
    return {
      success: false,
      message: 'Notification service not configured. Please set EMAIL_PROVIDER_API_KEY in environment variables.',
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
    } else {
      const errText = await res.text();
      return { success: false, message: `Email delivery failed: ${errText}`, isConfigured: true };
    }
  } catch (err: any) {
    return { success: false, message: `Email delivery exception: ${err.message}`, isConfigured: true };
  }
}

