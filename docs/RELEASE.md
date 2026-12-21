# Production release

Use Node.js 22.13 or later, npm, PostgreSQL and a PostgreSQL backup plan. Keep the original uploads directory for pre-migration files. Serve through HTTPS and preserve the incoming Host header.

1. Run `npm ci` with dev dependencies in a clean checkout. Set NEXT_PUBLIC_APP_URL before building. Supply runtime secrets through the host using .env.production.example as the variable list. Generate a unique AUTH_SECRET with `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`. Use the hashPassword function in src/lib/password-utils.ts for COMPANY_ADMIN_PASSWORD_HASH. Set EMAIL_PROVIDER_API_KEY to a Resend key and EMAIL_FROM_ADDRESS to a verified sender. Leave SMTP_FROM unset because it overrides the sender.
2. Run `npm run lint` and `npm run build`. Run `npm test` only against a disposable migrated test database with test credentials. The suite writes and deletes records.
3. Back up PostgreSQL and uploads before a release. For a fresh database run `npm run db:migrate:deploy`. For a database previously created with db push and no migration history, compare it first with `npx prisma migrate diff --from-schema-datasource prisma/schema.prisma --to-schema-datamodel prisma/schema.prisma --exit-code`. Only if the schemas match and there is no existing migration history, run `npx prisma migrate resolve --applied 0001_initial` once. Review any drift separately. Never reset production. Then run `npm run db:migrate:deploy` and `npm run db:migrate:status`.
4. Start with `npm start`. Set DEPLOY_TARGET_URL to the deployed origin and run `npm run deploy:verify`. Route traffic only when /api/ready returns 200. Confirm administrator access, OTP delivery to a controlled account, and attachment persistence before opening access. Probes do not send mail.
5. If verification fails, hold traffic and restore the previous application release. Check schema compatibility before rollback and restore backups only through the approved recovery procedure.

New uploads are stored in PostgreSQL. Retain uploads/ for legacy files. Google Sheets synchronization is not implemented.
