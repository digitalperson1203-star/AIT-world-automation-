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

  // Legacy Email Provider variables
  EMAIL_PROVIDER_API_KEY: z.string().optional(),
  EMAIL_FROM_ADDRESS: z.string().default('no-reply@aitworld.co.in'),

  // Google Sheets Service Account
  GOOGLE_SHEET_ID: z.string().optional(),
  GOOGLE_CLIENT_EMAIL: z.string().optional(),
  GOOGLE_SERVICE_ACCOUNT_EMAIL: z.string().optional(),
  GOOGLE_PRIVATE_KEY: z.string().optional(),

  // Explicit Development Demo Flag (Fails closed in production)
  ENABLE_DEV_DEMO_BYPASS: z.enum(['true', 'false']).default('false'),
}).superRefine((data, ctx) => {
  if (data.NODE_ENV === 'production') {
    if (!data.EMAIL_PROVIDER_API_KEY?.trim()) {
      ctx.addIssue({ code: 'custom', path: ['EMAIL_PROVIDER_API_KEY'], message: 'Resend API key required for OTP delivery.' });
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
      console.error(`  - ${issue.path.join('.')}: ${issue.message}`);
    }
    throw new Error(`Invalid environment configuration. Check logs for details.`);
  }

  return result.data;
}

