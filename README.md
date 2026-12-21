# AIT World Automation - ServiceFlow Portal

See [Release instructions](docs/RELEASE.md) before migrating an existing database or deploying.

An enterprise-grade, full-stack service management and ticket automation portal built for **AIT (Advanced Information Technology)**. Designed for real-time ticket tracking, engineer workload distribution, diagnostic logging, spare parts accounting, OTP-authenticated customer feedback and closure, tamper-evident audit trails, dynamic QR code verification, and automated service closure reporting.

---

## 📑 Table of Contents

- [Overview](#-overview)
- [Tech Stack](#-tech-stack)
- [Key Features & Role Portals](#-key-features--role-portals)
- [Prerequisites](#-prerequisites)
- [Quick Start Guide](#-quick-start-guide)
  - [1. Clone and Install](#1-clone-and-install)
  - [2. Configure Environment Variables](#2-configure-environment-variables)
  - [3. Database Setup & Seeding](#3-database-setup--seeding)
  - [4. Start Development Server](#4-start-development-server)
- [Demo Test Accounts & Credentials](#-demo-test-accounts--credentials)
- [Available Scripts](#-available-scripts)
- [Project Architecture & Directory Layout](#-project-architecture--directory-layout)
- [Ticket Lifecycle & State Machine](#-ticket-lifecycle--state-machine)
- [Security & Architecture Highlights](#-security--architecture-highlights)
- [Testing & Quality Assurance](#-testing--quality-assurance)
- [Production Deployment](#-production-deployment)
- [License](#-license)

---

## 💡 Overview

The **AIT ServiceFlow Portal** streamlines the entire post-sales equipment servicing workflow:
1. **Customer registers a service issue** or company admin logs a ticket on their behalf.
2. **Company Admin dispatches a qualified Field Engineer** based on specialization and availability.
3. **Field Engineer arrives on-site**, performs diagnostics, logs replaced spare parts, and submits a service resolution.
4. **Customer verifies the work** and completes the closure using an OTP (One-Time Password) confirmation code.
5. **Tamper-evident audit records and digital service closure reports** with cryptographic QR codes are automatically generated.

---

## 🛠️ Tech Stack

### Core Framework & Runtime
- **Framework**: [Next.js 16](https://nextjs.org/) (App Router, Server Components & Server Actions)
- **Runtime**: [Node.js](https://nodejs.org/) (v22.13+)
- **Language**: [TypeScript](https://www.typescriptlang.org/) (Strict mode, full type-safety)

### Frontend & UI
- **Styling**: [Tailwind CSS](https://tailwindcss.com/)
- **Icons**: [Lucide React](https://lucide.dev/) & Google Material Symbols
- **Design System**: Fully responsive mobile-first UI for on-site engineers, dense telemetry dashboards for administrators

### Database & ORM
- **Database**: [PostgreSQL](https://www.postgresql.org/) (Compatible with Neon, AWS RDS, Supabase, Docker, or self-hosted Postgres)
- **ORM**: [Prisma ORM v5](https://www.prisma.io/) (Migrations, type-safe query builder, relation management)

### Security & Authentication
- **Session Management**: Cryptographically signed HTTP-only cookies (`ait_session`) using HMAC-SHA256
- **Credential Storage**: PBKDF2 cryptographic hashing with salt and iteration counts
- **Audit Logging**: Tamper-evident blockchain-style hash chaining (`prevHash` -> `hash`) using SHA-256
- **OTP Verification**: SHA-256 hashed OTPs with expiry timers, attempt counters, and rate limiting
- **Origin & CSRF Guard**: Strict Origin / Host matching and configurable CORS policies

### Integrations & Utilities
- **QR Code Engine**: `qrcode` for high-entropy dynamic service verification tokens
- **Schema Validation**: [Zod v4](https://zod.dev/) for environment validation and API payload guarding
- **Email / Notifications**: Resend API (for OTP dispatch & customer notifications)
- **External Sync**: Asynchronous synchronization engine for Google Sheets API v4

---

## 🚀 Key Features & Role Portals

| Portal / Module | Primary Audience | Key Functionality |
| :--- | :--- | :--- |
| **Unified Login** (`/login`) | All Users | Role-switching tabs for Customers (OTP), Field Engineers (PIN), and Admins (Passkey). |
| **Company Admin Portal** (`/company`) | Dispatchers & Service Managers | Comprehensive dashboard, ticket assignment, engineer directory, customer directory, audit logs, and Google Sheets sync triggers. |
| **Field Engineer Portal** (`/engineer`) | Field Technicians | Mobile-friendly assigned ticket list, status transitions (`IN_PROGRESS`), diagnostic log input, spare parts list, and resolution submission. |
| **Customer Portal** (`/customer`) | Equipment Owners / Clients | Self-service ticket creation, real-time ticket progress tracker, past service history, OTP-based ticket closure confirmation, and reopen requests. |
| **Digital Closure & QR Verification** (`/verify`, `/service-closure-report`) | Public / Auditors / Clients | Cryptographically secured 256-bit token QR codes printed on physical service reports for instant authenticity checks. |

---

## 📋 Prerequisites

Before setting up the project, make sure you have:
- **Node.js**: Node 22.13 or newer
- **Package Manager**: `npm` (comes with Node.js) or `pnpm` / `yarn`
- **PostgreSQL Database**: A running PostgreSQL instance (Local, Docker container, or managed service such as [Neon](https://neon.tech), Supabase, or AWS RDS).

---

## 🏁 Quick Start Guide

### 1. Clone and Install

Clone the repository and install all dependencies:

```bash
git clone https://github.com/digitalperson1203-star/AIT-world-automation-.git
cd "AIT service portal"
npm install
```

### 2. Configure Environment Variables

Create your local `.env` file by copying `.env.example`:

```bash
# On Linux / macOS / Git Bash:
cp .env.example .env

# On Windows PowerShell:
Copy-Item .env.example .env
```

Open `.env` in your editor and update the required values:

```env
# 1. RUNTIME CONFIGURATION
NODE_ENV="development"
NEXT_PUBLIC_APP_URL="http://localhost:3000"

# 2. DATABASE (PostgreSQL)
# Replace with your PostgreSQL connection URL
DATABASE_URL="postgresql://username:password@localhost:5432/ait_servicedb?sslmode=prefer"

# 3. AUTHENTICATION & SECURITY (At least 32 characters)
AUTH_SECRET="ait-super-secure-secret-key-at-least-32-characters-long"

# 4. COMPANY ADMIN CREDENTIAL
COMPANY_ADMIN_PASSWORD="aitadmin2026_SecureKey#9!"

# 5. DEMO HELPER MODE (Displays sample credentials on login screen)
NEXT_PUBLIC_ENABLE_DEMO_MODE="true"
```

> [!TIP]
> In development mode (`NODE_ENV=development`), if Resend is not configured, generated OTPs will be displayed directly in the browser UI banner and logged to the terminal so you can test without an active mail server.

### 3. Database Setup & Seeding

Push the Prisma schema to your PostgreSQL database and seed sample data:

```bash
# Generate Prisma Client and apply schema to your database
npm run db:push

# Seed demo fixtures (sample engineers, customers, and pre-configured tickets)
npm run db:seed:demo
```

### 4. Start Development Server

Start the Next.js development server:

```bash
npm run dev
```

Open your browser and navigate to:
👉 **[http://localhost:3000](http://localhost:3000)**

You will be redirected to `/login`.

---

## 🔑 Demo Test Accounts & Credentials

When the database is seeded using `npm run db:seed:demo`, the following pre-configured accounts are available:

### 1. Customer Account
- **Customer Code**: `CUS-000124` (or email: `service@abcindustries.com`)
- **Company**: ABC Industries Pvt Ltd
- **Authentication**: OTP-based. Enter the Customer Code, click **Continue with OTP**, and enter the 6-digit code shown in the amber demo banner or terminal.

### 2. Field Engineers
| Engineer Name | Login Email | Assigned PIN | Specialization |
| :--- | :--- | :--- | :--- |
| **Raj Kumar** | `raj.kumar@aitworld.co.in` | `749201` | Industrial Automation & Motor Systems |
| **Suresh Patel** | `suresh.patel@aitworld.co.in` | `813524` | Hydraulics & Mechanical Drives |
| **Amit Verma** | `amit.verma@aitworld.co.in` | `624195` | Electrical & Controller Systems |

### 3. Company Administrator
- **Role**: Company Admin (`/company`)
- **Passkey**: Value configured in `.env` under `COMPANY_ADMIN_PASSWORD` (default: `aitadmin2026_SecureKey#9!`)

---

## 📜 Available Scripts

Run these commands using `npm run <command>`:

| Command | Description |
| :--- | :--- |
| `npm run dev` | Starts the Next.js local development server with hot-reloading at `localhost:3000`. |
| `npm run build` | Generates the Prisma client and creates an optimized production build. |
| `npm run start` | Runs the compiled production server. |
| `npm run lint` | Runs ESLint to inspect code for syntax and style issues. |
| `npm run type-check` | Executes `tsc --noEmit` to verify 100% TypeScript compilation without errors. |
| `npm test` | Runs the full automated test suite using `tsx --test tests/**/*.test.ts`. |
| `npm run db:push` | Syncs the Prisma schema state directly to your target PostgreSQL database. |
| `npm run db:migrate:dev` | Creates and applies migrations in development. |
| `npm run db:migrate:deploy` | Applies pending migrations in staging/production environments. |
| `npm run db:migrate:status` | Checks migration status against the database. |
| `npm run db:seed` | Intelligent seed entry point (runs demo seed in dev, production bootstrap in prod). |
| `npm run db:seed:demo` | Seeds demo customers, engineers, sample tickets, and resolutions for testing. |
| `npm run db:seed:prod` | Safe production bootstrap (initializes sequence counters only, zero demo data). |
| `npm run deploy:verify` | Pings `/api/health` and `/api/ready` deployment probes to verify service readiness. |

---

## 📂 Project Architecture & Directory Layout

```
AIT service portal/
├── docs/                             # Architecture specs, security matrices & runbooks
│   ├── AUTHORIZATION_MATRIX.md       # Explicit server-side permission rules per role
│   ├── ENVIRONMENT_ISOLATION.md      # Rules preventing demo fixtures in production
│   ├── MONITORING_AND_ALERTING.md    # Health probe specs and log telemetry
│   ├── BACKUP_AND_RESTORE_PLAN.md    # Database backup and disaster recovery guide
│   └── PRODUCTION_DEPLOYMENT_AND_MIGRATIONS.md
├── prisma/
│   ├── schema.prisma                 # Core Prisma schema (Customer, Engineer, Ticket, AuditLog, etc.)
│   ├── seed.ts                       # Environment-aware seeding dispatcher
│   ├── seed-demo.ts                  # Fixtures for staging & local development
│   └── seed-prod.ts                  # Production zero-fixture bootstrap
├── scripts/
│   ├── verify-deployment.ts          # Post-deployment health & readiness validator
│   ├── backup-db.sh                  # Automated PostgreSQL backup script
│   └── restore-db.sh                 # Disaster recovery database restoration script
├── src/
│   ├── app/                          # Next.js App Router
│   │   ├── api/                      # REST API endpoints (auth, tickets, audit, sheets, health)
│   │   ├── company/                  # Company / Admin portal dashboard and management
│   │   ├── engineer/                 # Field Engineer ticket resolution portal
│   │   ├── customer/                 # Customer self-service and ticket closure portal
│   │   ├── login/                    # Multi-role authentication page
│   │   ├── verify/                   # QR code service verification endpoint
│   │   ├── service-closure-report/   # Printable & downloadable service closure reports
│   │   ├── layout.tsx                # Root HTML and metadata layout
│   │   └── page.tsx                  # Root router with session-based redirection
│   ├── components/                   # Reusable UI components (Navbar, Modal, Badges, etc.)
│   ├── context/                      # React Context providers (e.g., RoleContext)
│   ├── lib/                          # Core business logic & services
│   │   ├── auth-guard.ts             # Server-side role and ticket ownership enforcement
│   │   ├── auth-session.ts           # HMAC-SHA256 cookie signing & verification
│   │   ├── audit-service.ts          # Tamper-evident cryptographic audit log chaining
│   │   ├── env.ts                    # Zod environment variable validation
│   │   ├── otp-service.ts            # Secure OTP generation, hashing, and rate limiting
│   │   ├── ticket-state-machine.ts   # Formal ticket lifecycle validation graph
│   │   ├── ticket-dto.ts             # Data minimization serializers for client responses
│   │   ├── sheets-service.ts         # Google Sheets v4 background sync service
│   │   └── password-utils.ts         # PBKDF2 hashing utilities
│   └── middleware.ts                 # Next.js Edge Middleware for route protection & CSRF guards
├── tests/                            # Automated test suites
│   ├── authorization-matrix.test.ts  # Role authorization boundary tests
│   ├── api-auth-integration.test.ts  # End-to-end authentication API tests
│   ├── state-machine.test.ts         # Ticket lifecycle transition matrix tests
│   ├── production-hardening.test.ts  # Secret masking, error sanitization & QR tests
│   ├── normalization-and-audit.test.ts # Tamper-evident audit chain validation
│   └── concurrency.test.ts           # Race condition & state transition conflict tests
├── .env.example                      # Template for environment configuration
├── package.json                      # Dependencies and scripts
├── tailwind.config.ts                # Tailwind CSS custom theme & styling rules
└── tsconfig.json                     # TypeScript compiler configuration
```

---

## 🔄 Ticket Lifecycle & State Machine

Every ticket strictly transitions through an enforced state machine defined in `src/lib/ticket-state-machine.ts`:

```mermaid
stateDiagram-v2
    [*] --> NEW: Customer or Admin Creates Ticket
    NEW --> ASSIGNED: Admin Assigns Field Engineer
    ASSIGNED --> IN_PROGRESS: Engineer Begins On-Site Work
    IN_PROGRESS --> AWAITING_CUSTOMER: Engineer Submits Resolution
    AWAITING_CUSTOMER --> CLOSED: Customer Confirms with OTP
    CLOSED --> REOPENED: Customer or Admin Reopens
    REOPENED --> IN_PROGRESS: Engineer Resumes Work
```

### Invariant Rules:
- **No Direct Closure**: Engineers **cannot** close tickets directly. Closure strictly requires customer OTP confirmation.
- **Sequential Progression**: Tickets cannot jump stages (e.g., a `NEW` ticket cannot jump directly to `CLOSED` or `AWAITING_CUSTOMER`).
- **Audit Logging**: Every status transition triggers a cryptographically hashed, immutable entry in the `AuditLog` table.

---

## 🛡️ Security & Architecture Highlights

1. **Strict Multi-Tenant Authorization**:
   - Customers can strictly only view and interact with their own company's tickets.
   - Field Engineers can strictly only access tickets assigned to them.
   - Verification is enforced server-side on every request in `src/lib/auth-guard.ts`.
2. **Tamper-Evident Audit Trails**:
   - Each audit log entry computes a SHA-256 hash incorporating the previous entry's hash (`prevHash`). Any modification to past logs breaks the verification chain.
3. **Data Minimization (DTOs)**:
   - Client responses pass through `toCustomerTicketDto` or `toEngineerTicketDto`, stripping internal database identifiers, engineer private notes, and internal sync metadata from customer views.
4. **Environment Isolation**:
   - Production mode (`NODE_ENV=production`) automatically blocks demo seed scripts and development bypasses, ensuring test data never enters production databases.

---

## 🧪 Testing & Quality Assurance

The repository includes a comprehensive, automated test suite covering authorization, state transitions, concurrency, and security hardening.

### Run TypeScript Validation
```bash
npm run type-check
```

### Run All Automated Tests
```bash
npm test
```

### Run Deployment Verification Probe
```bash
npm run deploy:verify
```

---

## 🚀 Production Deployment

1. **Set Production Environment Variables**:
   - Ensure `NODE_ENV=production`.
   - Set a high-entropy `AUTH_SECRET` (at least 32 characters).
   - Provide a valid PostgreSQL connection string with SSL in `DATABASE_URL`.
   - Set `COMPANY_ADMIN_PASSWORD_HASH` using a PBKDF2 hash or a secure `COMPANY_ADMIN_PASSWORD`.
   - Set EMAIL_PROVIDER_API_KEY and a verified EMAIL_FROM_ADDRESS for Resend.

2. **Apply Database Migrations**:
   ```bash
   npm run db:migrate:deploy
   ```

3. **Bootstrap Production Sequence Counters**:
   ```bash
   npm run db:seed:prod
   ```

4. **Build and Launch**:
   ```bash
   npm run build
   npm run start
   ```

5. **Verify Deployment**:
   ```bash
   npm run deploy:verify
   ```

---

## 📜 License

Private and Confidential — Copyright © **AIT (Advanced Information Technology)**. All Rights Reserved.
