# AIT portal audit and release handoff

## Scope

The review started with the pending customer modal, SVG component, email configuration and test edits. It covered application source, role and session checks, creation and resolution flows, OTP handling, email dispatch, upload handling, test coverage and deployment configuration. Existing uncommitted work remains in the working tree. No live deployment, database update, DNS operation, domain claim or secret change was performed.

## Changes

- Retained the pending inline SVG conversion and removed the unused Material Symbols dependency. Every declared icon is checked for rendered geometry. The logo image and rendered sizing classes remain unchanged.
- Switched the customer modal to a native dialog for focus containment, background isolation and keyboard dismissal. Added responsive scrolling, success reset, failed-save feedback and duplicate-submit guards. The optional address stays optional.
- Added customer paging and a compact, paginated ticket selector. Added loading, retry and validation feedback. Corrected the customer's report URL to use a ticket number.
- Fixed login navigation after cookie changes and sign-out failure feedback. Blocked malformed requests and invalid dates. Filtered engineer credentials from administrator ticket responses. Bounded streamed upload reads and checked file ownership when linking resolutions.
- Restricted the onboarding sender to the configured test inbox. Failures discard the corresponding OTP and omit provider error bodies. Public send acknowledgements intentionally avoid account enumeration. Removed demo code display and the fixed-code login bypass. Serialized concurrent issuance and limited repeated ticket notifications.
- Updated the configuration examples, Render template and release guide. No migrations were added by this audit.

## Verification

- Workspace TypeScript and ESLint checks passed. Lint produced no errors or warnings.
- A clean npm install and a Next.js production build passed in a separate directory with the same application source. npm audit reported zero known production findings at check time.
- Both existing migrations applied on disposable local PostgreSQL. All 130 automated tests in 35 suites passed with no skips. These cover the authorization matrix, OTP delivery and consumption, concurrency, invalid inputs, SVG rendering, state transitions and audit behavior.
- Headless Edge against the isolated production server passed health and readiness, unauthenticated redirects and API denials, administrator sign-in, modal X/Escape/backdrop, 360 and 320 pixel layouts, internal scrolling, invalid and duplicate customer input, pending and success states, error retry, ticket customer preselection, invalid ticket input, ticket creation, details and logout. The browser used a temporary account and synthetic records.
- Email was intercepted in automated delivery tests. Real mailbox receipt, verified sender status, live Render configuration, external Google Sheets and existing customer data were not exercised. The email provider and infrastructure are outside the scope of local test results. A passing local build does not certify the hosted service.

## Deployment

Use [the release guide](RELEASE.md). Review the full working tree, including earlier icon substitutions and new untracked files. Publish changes on a review branch and merge the reviewed app changes into codex/render, preserving any branch-specific work. The existing deployment branch contains only a subset of the local project. Run tests with an isolated test database before promoting. Review the existing Render Blueprint diff, set the test mailbox and current sending key privately, and trigger deployment manually. Never paste credentials into source, logs or chat. Check /api/ready and conduct controlled inbox delivery and ticket closure tests. Do not rely on the expiring preview database for long-term storage.

## Files edited or added during this audit

- `src/app/api/auth/login/route.ts`
- `src/app/api/auth/logout/route.ts`
- `src/app/api/auth/otp/route.ts`
- `src/app/api/customers/route.ts`
- `src/app/api/notifications/ticket-created/route.ts`
- `src/app/api/tickets/[id]/resolution/route.ts`
- `src/app/api/uploads/route.ts`
- `src/app/company/customers/page.tsx`
- `src/app/company/tickets/create/page.tsx`
- `src/app/customer/login/page.tsx`
- `src/app/customer/tickets/[id]/page.tsx`
- `src/app/globals.css`
- `src/app/login/page.tsx`
- `src/app/service-closure-report/[ticketId]/page.tsx`
- `src/app/verify/[confirmationId]/page.tsx`
- `src/components/AppIcon.tsx`
- `src/components/Header.tsx`
- `src/lib/auth-guard.ts`
- `src/lib/auth-session.ts`
- `src/lib/email-config.ts`
- `src/lib/email-service.ts`
- `src/lib/env.ts`
- `src/lib/logger.ts`
- `src/lib/otp-service.ts`
- `src/lib/payload-guard.ts`
- `src/lib/prisma.ts`
- `src/lib/rate-limit.ts`
- `src/lib/ticket-dto.ts`
- `src/lib/validations.ts`
- `tests/api-auth-integration.test.ts`
- `tests/portal-audit.test.ts`
- `tests/security-regressions.test.ts`
- `.env.example`
- `.env.production.example`
- `.env.staging.example`
- `render.yaml`
- `README.md`
- `docs/RELEASE.md`
- `docs/PORTAL_AUDIT.md`

## Other pending files retained from before the audit

- `src/app/company/customers/[id]/page.tsx`
- `src/app/company/page.tsx`
- `src/app/company/tickets/[id]/page.tsx`
- `src/app/company/tickets/page.tsx`
- `src/app/customer/page.tsx`
- `src/app/engineer/page.tsx`
- `src/app/engineer/tickets/[id]/page.tsx`
- `src/app/service-closure-report/[ticketId]/PrintButton.tsx`
