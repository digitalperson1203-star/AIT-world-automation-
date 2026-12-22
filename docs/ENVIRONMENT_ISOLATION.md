# Environment Isolation: Development, Staging, and Production

This document formalizes the strict boundaries across our three environment tiers: **Development**, **Staging**, and **Production**.

---

## 1. Environment Topology & Isolation Matrix

| Resource Tier | Development (`development`) | Staging (`staging`) | Production (`production`) |
| :--- | :--- | :--- | :--- |
| **Database** | Local / Neon branch sandbox | Isolated Staging RDS / Neon branch | High-Availability Primary RDS / Neon Cluster |
| **Credentials** | Dev keys / test secrets | Dedicated Staging service accounts | Production IAM roles & KMS-encrypted secrets |
| **Google Sheet** | Dev Sandbox Sheet | Staging QA Verification Sheet | Production Master Service Sheet |
| **Email Delivery** | Local mock logger / Mailtrap | Staging Sandbox (e.g. Mailtrap) | Production SendGrid / SMTP (`@aitworld.co.in`) |
| **File Storage** | `./uploads` (local filesystem) | Staging bucket (`uploads_staging`) | Production encrypted S3 bucket (`uploads_prod`) |
| **Seed Fixtures** | Demo tickets & customers | Realistic test datasets (`seed-demo.ts`) | Strictly zero demo data (`seed-prod.ts`) |

---

## 2. Operational Invariants

> [!CAUTION]
> **Cardinal Rule**: Never test production ticket-closing, OTP generation, or engineer dispatch flows using the real production database or production Google Sheet.
> 
> Testing in production risks customer miscommunication, automated SMS/email delivery to real clients, and corrupted financial/audit histories.

### 2.1 Database Separation
- Staging and Production reside in completely separate databases (or completely separate database clusters).
- Staging application connection strings use credentials that have zero network reachability or grants to the production database.

### 2.2 Email Sender Separation
- The production email sender identity (`notifications@aitworld.co.in`) must only be authorized from the production network CIDR blocks via SPF/DKIM.
- Staging must use a sandbox provider (such as Mailtrap) or a distinct sub-domain (`staging-notifications@aitworld.co.in`) with safe recipient whitelisting.

### 2.3 Google Sheet Separation
- Staging must sync to a designated test spreadsheet.
- Production synchronizes strictly to the production operations spreadsheet ID.
- Service accounts between Staging and Production must be independently provisioned IAM identities.

---

## 3. Deployment Safety Safeguards

1. The runtime environment checks `NODE_ENV`. If set to `'production'`:
   - `prisma/seed-demo.ts` will immediately abort execution.
   - Any attempt to use localhost or sandbox Google Sheets credentials will log a fatal startup error.
2. All migrations are first deployed and verified against the Staging database before promotion to Production.
