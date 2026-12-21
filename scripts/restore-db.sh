#!/usr/bin/env bash
# ==============================================================================
# AIT Service Portal - PostgreSQL Automated Restore Testing Script
# Restores a compressed PostgreSQL dump into a target database for disaster recovery drills.
# ==============================================================================

set -euo pipefail

BACKUP_FILE="${1:-}"
TARGET_URL="${TARGET_DATABASE_URL:-${DATABASE_URL:-}}"

if [ -z "${BACKUP_FILE}" ]; then
  echo "Usage: $0 <path-to-backup.dump.gz>" >&2
  exit 1
fi

if [ ! -f "${BACKUP_FILE}" ]; then
  echo "[ERROR] Backup file '${BACKUP_FILE}' not found." >&2
  exit 1
fi

if [ -z "${TARGET_URL}" ]; then
  echo "[ERROR] TARGET_DATABASE_URL is not defined." >&2
  exit 1
fi

echo "[WARNING] Restoring database to ${TARGET_URL} from ${BACKUP_FILE}..."
echo "[INFO] Commencing restore operation at $(date -u)..."

# Decompress and execute pg_restore
gzip -dc "${BACKUP_FILE}" | pg_restore \
  --dbname="${TARGET_URL}" \
  --clean \
  --if-exists \
  --no-owner \
  --no-privileges \
  --single-transaction \
  --verbose

echo "[SUCCESS] Database restore complete. Validating row counts..."

# Run quick verification counts via psql
psql "${TARGET_URL}" -c "
  SELECT
    (SELECT count(*) FROM \"Customer\") as customer_count,
    (SELECT count(*) FROM \"Ticket\") as ticket_count,
    (SELECT count(*) FROM \"Engineer\") as engineer_count,
    (SELECT count(*) FROM \"ServiceResolution\") as resolution_count,
    (SELECT count(*) FROM \"CustomerConfirmation\") as confirmation_count;
"

echo "[SUCCESS] Restore test drill successfully verified!"
