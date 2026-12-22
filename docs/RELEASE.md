# Production release

Use Node.js 22.13 or later, npm, PostgreSQL and a PostgreSQL backup plan. Keep the original uploads directory for pre-migration files. Serve through HTTPS and preserve the incoming Host header.

1. Run `npm ci` with dev dependencies in a clean checkout. Set NEXT_PUBLIC_APP_URL before building. Supply runtime secrets through the host using .env.production.example as the variable list. Set a unique AUTH_SECRET of at least 32 characters and COMPANY_ADMIN_PASSWORD_HASH or COMPANY_ADMIN_PASSWORD using the host secret manager. See the Resend steps below.
2. Run `npm run lint` and `npm run build`. Run `npm test` only against a disposable migrated test database with test credentials. The suite writes and deletes records.
3. Back up PostgreSQL and uploads before a release. For a fresh database run `npm run db:migrate:deploy`. For a database previously created with db push and no migration history, compare it first with `npx prisma migrate diff --from-schema-datasource prisma/schema.prisma --to-schema-datamodel prisma/schema.prisma --exit-code`. Only if the schemas match and there is no existing migration history, run `npx prisma migrate resolve --applied 0001_initial` once. Review any drift separately. Never reset production. Then run `npm run db:migrate:deploy` and `npm run db:migrate:status`.
4. Start with `npm start`. Set DEPLOY_TARGET_URL to the deployed origin and run `npm run deploy:verify`. Route traffic only when /api/ready returns 200. Confirm administrator access, OTP delivery to a controlled account, and attachment persistence before opening access. Probes do not send mail.
5. If verification fails, hold traffic and restore the previous application release. Check schema compatibility before rollback and restore backups only through the approved recovery procedure.

New uploads are stored in PostgreSQL. Retain uploads/ for legacy files. Google Sheets synchronization is not implemented.

## Render preview

1. Publish the reviewed files, including new untracked source files, to codex/render. Review the render.yaml diff against the existing Blueprint before syncing. Auto-deploy is off. Use the existing service and database. Never recreate them to apply an app update.
2. In the web service Environment panel, keep DATABASE_URL, AUTH_SECRET and admin credentials private. Set RESEND_API_KEY to a current sending key. EMAIL_PROVIDER_API_KEY is a fallback only. Set RESEND_TEST_RECIPIENT to the exact registered Resend inbox and leave RESEND_DOMAIN_VERIFIED=false. This forces onboarding@resend.dev and blocks other recipients, even if an old sender address is present. Create a test customer with that inbox. A generic OTP response protects account privacy and does not confirm delivery.
3. Check the health path /api/ready and deploy the reviewed commit. Start runs migrations and the production bootstrap. The readiness check validates settings and database access, not the provider key. Verify login, ticket creation, notifications, OTP, closure, and logout using the test customer. Never share OTPs or API keys in screenshots or logs. Export preview data before the free database expires.
4. Only after Resend confirms the sender domain, set RESEND_FROM_EMAIL to an address on that domain and RESEND_DOMAIN_VERIFIED=true together. Redeploy and verify delivery with a controlled address. DNS and domain ownership are managed separately.
5. TRUST_PROXY defaults to off. IP quotas then share a fallback bucket. Only enable it after confirming that the trusted ingress replaces client-supplied IP headers. Keep demo flags disabled.
