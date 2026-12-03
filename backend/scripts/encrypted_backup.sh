#!/usr/bin/env bash
# ============================================================================
# Encrypted Automated PostgreSQL Backup & Verification Script (SG ONE)
# Usage:
#   DATABASE_URL="postgresql://..." BACKUP_ENCRYPTION_PASSPHRASE="..." \
#     ./backend/scripts/encrypted_backup.sh
# ============================================================================
set -euo pipefail

if [[ -z "${DATABASE_URL:-}" ]]; then
  echo "ERROR: DATABASE_URL environment variable is required." >&2
  exit 1
fi

if [[ -z "${BACKUP_ENCRYPTION_PASSPHRASE:-}" ]]; then
  echo "ERROR: BACKUP_ENCRYPTION_PASSPHRASE environment variable is required." >&2
  exit 1
fi

BACKUP_DIR="${BACKUP_DIR:-./backups/postgres}"
RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-30}"
TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
BASE_NAME="sgone_pg_${TIMESTAMP}"
RAW_DUMP="${BACKUP_DIR}/${BASE_NAME}.dump"
ENC_DUMP="${RAW_DUMP}.enc"
CHECKSUM_FILE="${ENC_DUMP}.sha256"

mkdir -p "${BACKUP_DIR}"
chmod 700 "${BACKUP_DIR}"

cleanup_raw() {
  if [[ -f "${RAW_DUMP}" ]]; then
    if command -v shred >/dev/null 2>&1; then
      shred -u "${RAW_DUMP}"
    else
      rm -f "${RAW_DUMP}"
    fi
  fi
}
trap cleanup_raw EXIT

echo "[1/4] Creating consistent PostgreSQL custom-format dump..."
pg_dump "${DATABASE_URL}" \
  --format=custom \
  --no-owner \
  --no-privileges \
  --file="${RAW_DUMP}"

echo "[2/4] Encrypting backup archive with AES-256-CBC (PBKDF2 SHA-256)..."
openssl enc -aes-256-cbc -salt -pbkdf2 -iter 600000 -md sha256 \
  -in "${RAW_DUMP}" \
  -out "${ENC_DUMP}" \
  -pass env:BACKUP_ENCRYPTION_PASSPHRASE

chmod 600 "${ENC_DUMP}"
cleanup_raw

echo "[3/4] Generating SHA-256 integrity manifest & verifying decryption..."
if command -v sha256sum >/dev/null 2>&1; then
  sha256sum "${ENC_DUMP}" > "${CHECKSUM_FILE}"
else
  shasum -a 256 "${ENC_DUMP}" > "${CHECKSUM_FILE}"
fi

# Verify encrypted artifact can be decrypted cleanly in memory without writing plaintext
openssl enc -d -aes-256-cbc -pbkdf2 -iter 600000 -md sha256 \
  -in "${ENC_DUMP}" \
  -pass env:BACKUP_ENCRYPTION_PASSPHRASE | pg_restore --list >/dev/null

echo "[4/4] Pruning backups older than ${RETENTION_DAYS} days..."
find "${BACKUP_DIR}" -type f -name "sgone_pg_*.enc*" -mtime "+${RETENTION_DAYS}" -delete

echo "SUCCESS: Encrypted backup verified at ${ENC_DUMP}"
