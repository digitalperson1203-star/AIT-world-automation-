import { z } from 'zod';

const testSender = 'onboarding@resend.dev';
const address = z.string().trim().email();

export function getEmailConfig() {
  const verified = process.env.RESEND_DOMAIN_VERIFIED === 'true';
  const sender = verified
    ? (process.env.RESEND_FROM_EMAIL?.trim() || process.env.EMAIL_FROM_ADDRESS?.trim() || process.env.SMTP_FROM?.trim())
    : testSender;
  const from = address.safeParse(sender);
  const recipient = address.safeParse(process.env.RESEND_TEST_RECIPIENT);
  const apiKey = process.env.RESEND_API_KEY?.trim() || process.env.resend_api_key?.trim() || process.env.EMAIL_PROVIDER_API_KEY?.trim();
  const validSender = from.success && (!verified || !from.data.toLowerCase().endsWith('@resend.dev'));
  return {
    apiKey,
    fromAddress: validSender ? from.data : '',
    testOnly: !verified,
    testRecipient: recipient.success ? recipient.data.toLowerCase() : '',
    isProduction: process.env.NODE_ENV === 'production',
  };
}

// Never forward another customer's code or ticket to the test mailbox.
export function canDeliver(config: ReturnType<typeof getEmailConfig>, email: string) {
  return Boolean(config.apiKey && config.fromAddress && address.safeParse(email).success &&
    (!config.testOnly || config.testRecipient === email.trim().toLowerCase()));
}
