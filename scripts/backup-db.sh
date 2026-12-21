#!/usr/bin/env bash
# ==============================================================================
# AIT Service Portal - PostgreSQL Automated Backup Script
# Creates a compressed, timestamped logical dump of the PostgreSQL database.
# ==============================================================================

set -euo pipefail

# Ensure DATABASE_URL is set
if [ -z "${DATABASE_URL:-}" ]; then
  echo "[ERROR] DATABASE_URL environment variable is not defined." >&2
  exit 1
fi

TIMESTAMP=$(date -u +"%Y%m%d_%H%M%SZ")
BACKUP_DIR="${BACKUP_DIR:-./backups}"
BACKUP_FILE="${BACKUP_DIR}/ait_portal_db_${TIMESTAMP}.dump.gz"

mkdir -p "${BACKUP_DIR}"

echo "[INFO] Starting database backup at $(date -u)..."

# Run pg_dump with custom format and gzip compression
pg_dump "${DATABASE_URL}" \
  --format=custom \
  --no-owner \
  --no-privileges \
  --verbose | gzip > "${BACKUP_FILE}"

BACKUP_SIZE=$(ls -lh "${BACKUP_FILE}" | awk '{print $5}')
echo "[SUCCESS] Backup completed: ${BACKUP_FILE} (Size: ${BACKUP_SIZE})"

# Optional S3 Upload if BACKUP_S3_BUCKET is provided
if [ -n "${BACKUP_S3_BUCKET:-}" ]; then
  echo "[INFO] Uploading backup to ${BACKUP_S3_BUCKET}..."
  aws s3 cp "${BACKUP_FILE}" "${BACKUP_S3_BUCKET}/backups/daily/$(basename "${BACKUP_FILE}")" --sse aws:kms
  aws s3 cp "${BACKUP_FILE}" "${BACKUP_S3_BUCKET}/backups/latest.dump.gz" --sse aws:kms
  echo "[SUCCESS] Uploaded to S3."
fi
