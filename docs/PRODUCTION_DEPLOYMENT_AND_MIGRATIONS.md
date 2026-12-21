# Production Deployment, Database Migrations & Rollback Strategy

This guide establishes the production continuous delivery pipeline, database migration lifecycle, and automated rollback strategies for the AIT Service Portal.

---

## 1. Conceptual Production Pipeline

Every release must strictly flow through the linear validation pipeline:

```text
CI
 ↓
tests (unit, table-driven, concurrency, authorization matrix)
 ↓
lint (ESLint code quality)
 ↓
typecheck (strict TypeScript static analysis)
 ↓
build (Next.js production artifact compilation)
 ↓
migration (automated prisma migrate deploy on isolated target database)
 ↓
deploy (container/server rollout - Blue/Green or Rolling)
 ↓
health check (GET /api/health and GET /api/ready validation)
```

> [!CAUTION]
> **Strict Rule**: Never make schema changes manually from the production server or directly execute `ALTER TABLE` in production console sessions. All database schema evolutions must be tracked in version-controlled migration files.

---

## 2. Database Migration Rules & Strategy

### 2.1 Non-Destructive Migrations (Expand and Contract Pattern)
Relational schema modifications must preserve zero downtime:
1. **Expand (Release N):**
   - Add new nullable columns or tables.
   - Deploy code that reads and writes both old and new columns.
2. **Backfill (Post-Release N):**
   - Run background backfill scripts to populate new columns.
3. **Contract (Release N+1):**
   - Deploy code that relies exclusively on the new structure.
   - Run migration to drop deprecated columns/tables.

### 2.2 Execution in Production
In production container startup or pre-deployment task runner:
```bash
# Apply all pending migrations safely without interactive prompts
npx prisma migrate deploy
```

---

## 3. Rollback Strategy

When a deployment or post-deployment verification fails:

### 3.1 Application Rollback
- In containerized environments (Kubernetes, AWS ECS, Docker Swarm), routing automatically remains on the previous stable image if the `/api/ready` endpoint fails.
- In Blue/Green deployments, traffic router immediately flips back to the Blue target group.

### 3.2 Database Rollback Strategy
1. **Pre-Deployment Point-In-Time Backup:**
   - Continuous WAL archiving or snapshot taken prior to migration execution (Neon PITR / AWS RDS Snapshot).
2. **Failed Migration Resolution:**
   - If a migration script fails mid-execution:
     ```bash
     # Inspect migration status
     npx prisma migrate status

     # If rolled back manually in DB:
     npx prisma migrate resolve --rolled-back <migration_name>

     # Or if resolved and applied:
     npx prisma migrate resolve --applied <migration_name>
     ```
3. **Down-Migration Scripts:**
   - Every complex migration must have an associated revert SQL script stored under `prisma/migrations/<timestamp>_<name>/down.sql`.

---

## 4. Post-Deployment Verification (`scripts/verify-deployment.ts`)

Post-deployment verification calls both liveness and readiness endpoints:
```bash
npm run deploy:verify
```

Verification verifies:
1. `GET /api/health` returns HTTP 200 with `{ status: "ok" }`.
2. `GET /api/ready` returns HTTP 200 with `{ status: "ready", database: "connected" }`.
3. Database connection latency is under threshold.
4. If checks fail within 30 seconds timeout, the orchestrator triggers an immediate rollback.
