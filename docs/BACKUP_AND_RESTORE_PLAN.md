# PostgreSQL Backup, Retention, and Disaster Recovery Plan

> [!IMPORTANT]
> A backup that has never been restored and verified is not a backup—it is merely an assumption. This runbook establishes mandatory automated backup routines, strict retention policies, and weekly automated restore verification testing.

---

## 1. Objectives and SLAs

| Metric | Target | Description |
| :--- | :--- | :--- |
| **RPO (Recovery Point Objective)** | **< 5 minutes** | Maximum allowable data loss in the event of hardware or datacenter failure. Satisfied via Write-Ahead Log (WAL) archiving and Point-In-Time-Recovery (PITR). |
| **RTO (Recovery Time Objective)** | **< 1 hour** | Maximum elapsed time from disaster declaration to full service restoration. |
| **Backup Encryption** | **AES-256** | All backups encrypted in transit (TLS 1.3) and at rest (AWS KMS / S3 Server-Side Encryption). |
| **Storage Redundancy** | **Multi-Region** | Secondary copy replicated to an isolated cloud region with S3 Object Lock (WORM) to protect against ransomware. |

---

## 2. Backup Strategy

### Continuous Physical Backups (PITR)
- Handled via Neon / AWS RDS continuous WAL archiving.
- Allows rolling back the database to any millisecond within the retention window (e.g. to recover from accidental table drops or malicious updates).

### Scheduled Logical Backups (`pg_dump`)
- Daily logical backups taken via `scripts/backup-db.sh`.
- Dumps database schema and data in PostgreSQL custom compressed format (`.dump.gz`), encrypted with GPG/AES-256.

---

## 3. Retention Policy

```
┌────────────────────────────────────────────────────────┐
│               BACKUP RETENTION SCHEDULE                │
├───────────────────┬───────────────┬────────────────────┤
│ Cadence           │ Retention     │ Storage Tier       │
├───────────────────┼───────────────┼────────────────────┤
│ Continuous WAL    │ 7 Days        │ Hot Storage        │
│ Daily Logical     │ 30 Days       │ Standard S3        │
│ Weekly Snapshot   │ 12 Weeks      │ Infrequent Access  │
│ Monthly Archive   │ 1 Year        │ S3 Glacier WORM    │
│ Annual Compliance │ 7 Years       │ Glacier Deep WORM  │
└───────────────────┴───────────────┴────────────────────┘
```

---

## 4. Disaster Recovery & Restore Testing Procedure

Automated restore testing runs every **Sunday at 02:00 AM UTC** into an isolated staging database (`neondb_staging` or containerized PostgreSQL instance).

### 5-Step Verification Checklist:
1. **Archive Decryption**: Decrypt latest backup using the secure staging KMS key.
2. **Schema & Data Restoration**: Execute `scripts/restore-db.sh` against target staging database.
3. **Integrity Validation**:
   - Run row count comparison across all core tables (`Customer`, `Ticket`, `Engineer`, `ServiceResolution`, `CustomerConfirmation`).
   - Validate that Foreign Key references and sequences are aligned.
4. **Application Smoke Test**:
   - Run `npm run test` targeting the restored staging database to ensure state machine and integration tests pass.
5. **Teardown & Audit Log**:
   - Record test duration, restored size, and result in the Disaster Recovery Compliance log.
   - Clean up staging database.

---

## 5. Emergency Manual Restore Runbook

In the event of database corruption or primary loss:

1. **Obtain the latest verified backup from secure S3**:
   ```bash
   aws s3 cp s3://ait-production-backups/database/latest.dump.gz /tmp/latest.dump.gz
   ```

2. **Execute restore script**:
   ```bash
   export TARGET_DATABASE_URL="postgresql://user:password@host:5432/neondb"
   ./scripts/restore-db.sh /tmp/latest.dump.gz
   ```

3. **Verify application connectivity**:
   ```bash
   curl -I https://portal.aitworld.co.in/api/health
   ```
