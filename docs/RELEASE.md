# Production release

Use Node.js 22.13 or later, npm, PostgreSQL and a PostgreSQL backup plan. Keep the original uploads directory for pre-migration files. Serve through HTTPS and preserve the incoming Host header.

1. Run `npm ci` with dev dependencies in a clean checkout. Set NEXT_PUBLIC_APP_URL before building. Supply runtime secrets through the host using .env.production.example as the variable list. Generate a unique AUTH_SECRET with `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`. Use the hashPassword function in src/lib/password-utils.ts for COMPANY_ADMIN_PASSWORD_HASH. Set EMAIL_PROVIDER_API_KEY to a Resend key and EMAIL_FROM_ADDRESS to a verified sender. Leave SMTP_FROM unset because it overrides the sender.
2. Run `npm run lint` and `npm run build`. Run `npm test` only against a disposable migrated test database with test credentials. The suite writes and deletes records.
3. Back up PostgreSQL and uploads before a release. For a fresh database run `npm run db:migrate:deploy`. For a database previously created with db push and no migration history, compare it first with `npx prisma migrate diff --from-schema-datasource prisma/schema.prisma --to-schema-datamodel prisma/schema.prisma --exit-code`. Only if the schemas match and there is no existing migration history, run `npx prisma migrate resolve --applied 0001_initial` once. Review any drift separately. Never reset production. Then run `npm run db:migrate:deploy` and `npm run db:migrate:status`.
4. Start with `npm start`. Set DEPLOY_TARGET_URL to the deployed origin and run `npm run deploy:verify`. Route traffic only when /api/ready returns 200. Confirm administrator access, OTP delivery to a controlled account, and attachment persistence before opening access. Probes do not send mail.
5. If verification fails, hold traffic and restore the previous application release. Check schema compatibility before rollback and restore backups only through the approved recovery procedure.

New uploads are stored in PostgreSQL. Retain uploads/ for legacy files. Google Sheets synchronization is not implemented.

## Client addresses and rate limits

Keep TRUST_PROXY=false on direct listeners. For a trusted single ingress set TRUST_PROXY=true in the service environment and restart only after restricting origin access to the proxy and confirming it overwrites X-Forwarded-For with the client IP or appends the observed client as the rightmost hop. It must overwrite or strip X-Real-IP too. For multiple proxies normalize the chain at the final trusted hop. Verify with two controlled clients that IP buckets differ and supplied headers cannot change the observed address. Without this setting clients share the loopback limit.

## Operations and recovery

- To recover an engineer account, verify the individual independently using the registered contact. Use Reset access key on the Engineers page and provide the new key through a private channel. This revokes engineer sessions and records the action.
- For admin recovery, an authorized host operator verifies the administrator through the company's established channel, rotates COMPANY_ADMIN_PASSWORD_HASH in the host secret store (or COMPANY_ADMIN_PASSWORD if no hash is configured), removes any obsolete fallback, and rolls out the change to all instances. Keep access restricted during rotation. From a trusted operator console with the correct database connection and RECOVERY_OPERATOR set to the operator account identifier, run `npx tsx scripts/finish-admin-recovery.ts --confirm-rotated` to revoke admin sessions and record the recovery. Never put a password on the command line.
- Upload storage defaults to 500 MiB and 5,000 files per role and account. Set UPLOAD_QUOTA_MB to a positive whole number to change the byte limit. Use `npx tsx scripts/upload-inventory.ts` for unlinked counts and sizes. An unlinked file can be in use. Retain it until an approved retention process permits removal.
- Ticket creation clients should reuse the same Idempotency-Key (16–100 URL-safe alphanumeric, hyphen or underscore characters) and payload for retries. A new submission requires a fresh key.
- For database enforcement, first run `npx tsx scripts/report-mobile-duplicates.ts` and review any duplicate groups. Only after a verified backup and operator approval, run scripts/customer-mobile-index.sql once outside a transaction. Check index validity before relying on it. Preserve existing rows and review any failed concurrent build separately.
