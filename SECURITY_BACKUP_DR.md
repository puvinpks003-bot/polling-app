# SG ONE — Database Hardening, Encrypted Backup & Disaster Recovery Guide

## 1. PostgreSQL Transport & Credential Security

1. **Enforce TLS/SSL in Production**
   - Set `DB_SSL_MODE=verify-full` (or `require` on managed providers whose root cert is handled by the platform) and configure `DATABASE_URL` with `?sslmode=verify-full`.
   - In Django (`backend/config/settings.py`), when `DEBUG=False`, `dj_database_url.config(...)` enforces `ssl_require=True` and connection pooling (`conn_max_age=600`, `conn_health_checks=True`).

2. **Least-Privilege Database Roles**
   - Never run the Django web process with the `postgres` superuser account.
   - Apply [backend/scripts/postgres_hardening.sql](backend/scripts/postgres_hardening.sql) during database bootstrap to separate:
     - `sgone_app`: `SELECT, INSERT, UPDATE, DELETE` only (15s `statement_timeout`, 5s `lock_timeout`, connection cap 50).
     - `sgone_migrator`: `CREATE/ALTER` privileges used strictly during release migrations.

3. **Private Networking & Encryption at Rest**
   - Restrict PostgreSQL port `5432` to the application subnet / Docker internal bridge (`127.0.0.1` locally or private VPC security group in cloud deployments).
   - Enable disk-level volume encryption (AWS RDS KMS / Azure Disk Encryption / LUKS) alongside application-level **AES-256-GCM** encryption of PII columns.

---

## 2. Automated Encrypted Backups & Integrity Verification

1. **Automated Daily Backup Run**
   - Execute [backend/scripts/encrypted_backup.sh](backend/scripts/encrypted_backup.sh) via cron or CI/platform scheduler with secrets injected at runtime:
     ```bash
     DATABASE_URL="postgresql://..." \
     BACKUP_ENCRYPTION_PASSPHRASE="<high-entropy-passphrase-from-vault>" \
     ./backend/scripts/encrypted_backup.sh
     ```
   - The script automatically:
     1. Captures a consistent `--format=custom` `pg_dump`.
     2. Encrypts with `AES-256-CBC` (`PBKDF2-HMAC-SHA256`, 600,000 iterations) before deleting the raw dump.
     3. Writes a `.sha256` manifest and performs an automated **stream decryption + `pg_restore --list`** verification check.
     4. Prunes expired backups beyond `BACKUP_RETENTION_DAYS` (default: 30 days).

2. **Offsite Replication**
   - Sync the encrypted `*.dump.enc` and `.sha256` files to a separate region/object store with versioning & Object Lock enabled.
   - Never store backup passphrases in the same repository or object bucket as the encrypted backups.

---

## 3. Restore & Key Recovery Procedures

### A. Restoring an Encrypted Database Backup
```bash
sha256sum -c sgone_pg_YYYYMMDDTHHMMSSZ.dump.enc.sha256
openssl enc -d -aes-256-cbc -pbkdf2 -iter 600000 -md sha256 \
  -in sgone_pg_YYYYMMDDTHHMMSSZ.dump.enc \
  -pass env:BACKUP_ENCRYPTION_PASSPHRASE | \
  pg_restore --clean --if-exists --no-owner --dbname="${TARGET_DATABASE_URL}"
```

### B. Application Encryption Key Rotation Runbook
1. Generate a new 256-bit key (`base64` 32 bytes) and append it as the next integer key version in `SECURITY_ENCRYPTION_KEYS`:
   `SECURITY_ENCRYPTION_KEYS="1:<old_b64>,2:<new_b64>"` and `SECURITY_ACTIVE_KEY_VERSION="2"`.
2. Deploy with BOTH versions present so existing ciphertext continues decrypting seamlessly while all new writes encrypt under version `2`.
3. Run controlled re-encryption migration:
   ```bash
   python manage.py protect_pii --reencrypt --batch-size 100
   ```
4. Verify zero records fail integrity (`python manage.py protect_pii --verify`) before retiring key version `1` in accordance with backup retention policy (keep `1` in Vault/KMS as long as backups encrypted with `1` exist).

### C. Expired Operational Data Cleanup
Run periodically via scheduler:
```bash
python manage.py purge_expired_data --otp-hours 24 --session-days 30 --notification-days 90
```
