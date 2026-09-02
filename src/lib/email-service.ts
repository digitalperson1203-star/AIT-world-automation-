import { generateAndSendOtp as generateOtpInDb } from './otp-service';

export interface EmailProviderConfig {
  apiKey?: string;
  fromAddress: string;
  isProduction: boolean;
}

export function getEmailConfig(): EmailProviderConfig {
  return {
    apiKey: process.env.EMAIL_PROVIDER_API_KEY,
    fromAddress: process.env.EMAIL_FROM_ADDRESS || 'support@aitworld.co.in',
    isProduction: process.env.NODE_ENV === 'production' && process.env.NEXT_PUBLIC_ENABLE_DEMO_MODE !== 'true',
  };
}

/**
 * Sends a real 6-digit OTP email to the registered customer contact address
 */
export async function sendCustomerOtpEmail(
  target: string,
  recipientEmail: string
): Promise<{ success: boolean; message: string; devOtp?: string }> {
  // 1. Generate & Store SHA-256 Hashed OTP in Database
  const otpResult = await generateOtpInDb(target);
  if (!otpResult.success) {
    return otpResult;
  }

  const config = getEmailConfig();

  // If Email Provider API Key is configured (e.g., Resend, SendGrid, SMTP REST API)
  if (config.apiKey) {
    try {
      // Send HTTP REST email request to provider (e.g. Resend API)
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${config.apiKey}`,
        },
        body: JSON.stringify({
          from: `AIT Service Portal <${config.fromAddress}>`,
          to: [recipientEmail],
          subject: 'AIT Service Portal - One-Time Verification Code (OTP)',
          html: `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #DEE2E6; rounded: 8px;">
              <div style="background-color: #830006; color: #ffffff; padding: 15px; text-align: center; font-weight: bold; font-size: 20px;">
                AIT SERVICE PORTAL
              </div>
              <div style="padding: 20px; color: #191C1D;">
                <h2>Service Ticket Verification Code</h2>
                <p>You have requested access to review or confirm your service ticket.</p>
                <div style="background-color: #F8F9FA; border: 1px border-subtle #DEE2E6; padding: 15px; text-align: center; margin: 20px 0;">
                  <span style="font-size: 32px; font-weight: bold; letter-spacing: 5px; color: #A61F1A;">${otpResult.devOtp}</span>
                </div>
                <p style="font-size: 13px; color: #5B5F63;">This code is valid for 5 minutes. Do not share this code with anyone.</p>
              </div>
              <div style="border-top: 1px solid #DEE2E6; padding-top: 10px; font-size: 11px; color: #5B5F63; text-align: center;">
                AIT World / AIT Smart Automation • Website: https://aitworld.co.in/
              </div>
            </div>
          `,
        }),
      });

      if (res.ok) {
        console.log(`[EMAIL OTP PROVIDER] Real OTP email delivered to ${recipientEmail}`);
        return {
          success: true,
          message: `Verification code sent to registered email ${recipientEmail}`,
        };
      } else {
        const errText = await res.text();
        console.error('[EMAIL OTP PROVIDER ERROR]', errText);
      }
    } catch (err: any) {
      console.error('[EMAIL OTP EXCEPTION]', err.message);
    }
  }

  // Fallback if provider credentials not connected
  return {
    success: true,
    message: `Verification code generated for ${recipientEmail}`,
    devOtp: config.isProduction ? undefined : otpResult.devOtp,
  };
}
