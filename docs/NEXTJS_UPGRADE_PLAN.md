# Next.js LTS Upgrade Roadmap

## 1. Executive Summary & Rationale
The project is currently running **Next.js 14.2.x** with **React 18.3.x** and **Prisma 5.22.x**. To ensure long-term security patches, performance benefits, and framework support, migration to a currently supported Next.js LTS branch (Next.js 15 LTS) is planned.

Because framework major version bumps introduce API deprecations, this document specifies the migration plan, impact analysis, and testing matrix to be executed in a dedicated branch (`chore/nextjs-15-migration`).

---

## 2. Technical Impact Analysis

### A. Asynchronous Request APIs (`cookies()`, `headers()`, `params`, `searchParams`)
- **Next.js 14**: `cookies()` and `headers()` from `next/headers` were synchronous or async-compatible. Route handler and page `params` were plain objects.
- **Next.js 15**:
  - `cookies()` and `headers()` are asynchronous and return `Promise<ReadonlyRequestCookies>`.
  - Dynamic route parameters (`{ params }: { params: Promise<{ id: string }> }`) must be awaited before accessing properties like `(await params).id`.
- **Files Requiring Updates**:
  - `src/app/service-closure-report/[ticketId]/page.tsx`
  - `src/app/verify/[confirmationId]/page.tsx`
  - `src/app/company/tickets/[id]/page.tsx`
  - `src/app/customer/tickets/[id]/page.tsx`
  - `src/app/engineer/tickets/[id]/page.tsx`
  - `src/app/api/uploads/[filename]/route.ts`
  - `src/app/api/tickets/[id]/*` route handlers
  - `src/lib/auth-session.ts` (`getSession`)

### B. Middleware and Edge Runtime
- `src/lib/auth-session.ts` has already been migrated to 100% standard **Web Crypto** (`crypto.subtle`), ensuring full forward-compatibility with Next.js 15 Edge Runtime and Node.js environments without `node:crypto` warnings.
- Server-side database revocation checks are safely isolated with `process.env.NEXT_RUNTIME !== 'edge'`.

### C. React 19 Upgrade
- Next.js 15 uses React 19 as peer dependency.
- Need to verify third-party libraries (e.g. `qrcode`, form handlers) for React 19 compatibility.

### D. Fetch Caching Defaults
- Next.js 15 changes `fetch` requests from cached by default (`force-cache`) to uncached by default (`no-store`).
- This change is beneficial for AIT Service Portal because transactional ticket state and auth operations require fresh data.

---

## 3. Dedicated Branch Migration Workflow

```bash
# 1. Create dedicated feature branch
git checkout -b chore/nextjs-15-migration

# 2. Upgrade Next.js, React, and type definitions
npm install next@latest react@latest react-dom@latest eslint-config-next@latest
npm install --save-dev @types/react@latest @types/react-dom@latest

# 3. Run automated codemod for asynchronous request APIs
npx @next/codemod@canary next-async-request-api .

# 4. Prisma client regeneration and schema validation
npx prisma generate

# 5. TypeScript verification gate
npm run type-check

# 6. ESLint verification gate
npm run lint

# 7. Production build validation
npm run build

# 8. Full end-to-end regression testing
npm run test:e2e
```

---

## 4. Rollback and Verification Criteria
- [ ] TypeScript static compilation passes with 0 errors (`npm run type-check`).
- [ ] ESLint runs deterministically with 0 errors (`npm run lint`).
- [ ] Production build generates all static and dynamic bundles cleanly (`npm run build`).
- [ ] Authentication, session cookies, database revocation, and OTP flows work seamlessly.
- [ ] File uploads and ticket ownership authorization gates verify correctly.
