import { getEmailConfig } from './email-config';
import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'staging', 'production', 'test']).default('development'),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  AUTH_SECRET: z.string().min(32, 'AUTH_SECRET must be at least 32 characters for HMAC-SHA256 security'),

  // Company Admin Credential
  COMPANY_ADMIN_PASSWORD: z.string().optional(),
  COMPANY_ADMIN_PASSWORD_HASH: z.string().optional(),

  // SMTP Email Configuration
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.string().optional(),
  SMTP_USER: z.string().optional(),
  SMTP_PASSWORD: z.string().optional(),
  SMTP_FROM: z.string().optional(),

  // Email Provider (Resend) variables
  RESEND_DOMAIN_VERIFIED: z.enum(['true', 'false']).optional(),
  RESEND_TEST_RECIPIENT: z.string().optional(),
  RESEND_API_KEY: z.string().optional(),
  RESEND_FROM_EMAIL: z.string().optional(),
  EMAIL_PROVIDER_API_KEY: z.string().optional(),
  EMAIL_FROM_ADDRESS: z.string().default('onboarding@resend.dev'),

  // Google Sheets Service Account
  GOOGLE_SHEET_ID: z.string().optional(),
  GOOGLE_CLIENT_EMAIL: z.string().optional(),
  GOOGLE_SERVICE_ACCOUNT_EMAIL: z.string().optional(),
  GOOGLE_PRIVATE_KEY: z.string().optional(),

  // Explicit Development Demo Flag (Fails closed in production)
  ENABLE_DEV_DEMO_BYPASS: z.enum(['true', 'false']).default('false'),
}).superRefine((data, ctx) => {
  if (data.NODE_ENV === 'production') {
    if (!data.RESEND_API_KEY?.trim() && !data.EMAIL_PROVIDER_API_KEY?.trim()) {
      ctx.addIssue({ code: 'custom', path: ['RESEND_API_KEY'], message: 'Resend API key (RESEND_API_KEY or EMAIL_PROVIDER_API_KEY) required for OTP delivery.' });
    }
    const config = getEmailConfig();
    if (config.testOnly && !config.testRecipient) {
      ctx.addIssue({ code: 'custom', path: ['RESEND_TEST_RECIPIENT'], message: 'Set the registered Resend inbox in test mode.' });
    }
    if (!config.fromAddress) {
      ctx.addIssue({ code: 'custom', path: ['RESEND_FROM_EMAIL'], message: 'Set a valid verified sender.' });
    }
    if (!data.COMPANY_ADMIN_PASSWORD && !data.COMPANY_ADMIN_PASSWORD_HASH) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['COMPANY_ADMIN_PASSWORD_HASH'],
        message: 'Production requires COMPANY_ADMIN_PASSWORD_HASH or COMPANY_ADMIN_PASSWORD to be configured.',
      });
    }

    if (data.ENABLE_DEV_DEMO_BYPASS === 'true') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['ENABLE_DEV_DEMO_BYPASS'],
        message: 'ENABLE_DEV_DEMO_BYPASS cannot be enabled in production environments.',
      });
    }
  }
});

export type ValidatedEnv = z.infer<typeof envSchema>;

export function validateEnv(): ValidatedEnv {
  const result = envSchema.safeParse(process.env);

  if (!result.success) {
    console.error('❌ FATAL: Environment Variable Startup Validation Failed:');
    for (const issue of result.error.issues) {
      console.error(`  - Invalid or missing ${issue.path.join('.')}`);
    }
    throw new Error(`Invalid environment configuration. Check logs for details.`);
  }

  return result.data;
}

