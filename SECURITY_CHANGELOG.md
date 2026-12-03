# Security Changelog — SG ONE Polling Platform (`puvin_security_research`)

> **Branch Notice:** Experimental multi-layer security engineering branch (`puvin_security_research`). Not merged to `dev` or `main`.

## Phase 1: Full Codebase Security Audit & Threat Modeling
- Created [SECURITY_AUDIT.md](file:///c:/Project/Polling%20app/SECURITY_AUDIT.md) documenting 16 verified findings (Critical, High, Medium, Low), affected files/line ranges, and a prioritized 10-phase implementation plan.
- Created [SECURITY_ARCHITECTURE.md](file:///c:/Project/Polling%20app/SECURITY_ARCHITECTURE.md) defining the 5-layer defense-in-depth blueprint, AES-256-GCM envelope specification, key-separation strategy, and anonymous voting trust boundaries.
- Created [SECURITY_THREAT_MODEL.md](file:///c:/Project/Polling%20app/SECURITY_THREAT_MODEL.md) mapping STRIDE threats across spoofing, tampering, repudiation, information disclosure, DoS, and privilege escalation.

## Phase 2: Centralized AES-256-GCM Encryption, Key Management & Backward-Compatible Schema Migration
- Added cryptographic dependencies (`cryptography`, `argon2-cffi`) to `backend/requirements.txt` and `api/requirements.txt`.
- Created reusable `backend/security/` cryptography modules (`key_management.py`, `encryption.py`, `decryption.py`, `field_protection.py`).
- Added backward-compatible encrypted & HMAC columns (`0004_adminuser_encryption_key_version_and_more.py`) to `AdminUser` and `Employee`, redacted plaintext mobile numbers in `__str__`, and added `python manage.py protect_pii [--batch-size N] [--reencrypt] [--verify]`.
- Added Phase 2 unit tests (`backend/core/test_security_phase2.py`).

## Phase 3–8: Authentication, MFA, RBAC, API Hardening, Tamper-Evident Auditing, Upload/Export Defense & React Security
- **Cryptographic Auth, Sessions & MFA (`security/mfa.py`, `core/auth.py`, `core/models.py`, migration `0005*`)**:
  - Enabled `Argon2PasswordHasher` as the primary Django password hasher (`backend/config/settings.py`).
  - Removed hardcoded admin credential bypass (`hr` / `9384813589`), removed `DEFAULT_PROD_DATABASE_URL` and fallback secret keys in production, and locked down `AdminSignupView` behind `IsSuperAdminRole` or server-side `ADMIN_SIGNUP_SECRET`.
  - Replaced plain SHA-256 OTP hashes with keyed HMAC-SHA-256 (`OTP_PEPPER`) and constant-time comparison; suppressed OTP logging from stdout; enforced temporary account/IP lockouts and DRF endpoint throttling (`security/rate_limit.py`).
  - Added server-side tracked `UserSession` (`sid` embedded in JWTs), `HttpOnly` auth cookies (`sgone_access`, `sgone_refresh`), `/auth/logout/`, `/auth/logout-all/`, and `/auth/sessions/` management.
  - Added optional RFC 6238 TOTP Multi-Factor Authentication for admins (`/auth/admin/mfa/setup/`, `/verify/`, `/disable/`, replay step protection).
- **RBAC, PII Masking & Input/Output Protection (`core/serializers.py`, `core/views.py`, `core/urls.py`, `security/upload_export.py`, `security/middleware.py`)**:
  - Distinguished `super_admin` vs `poll_admin` roles (`IsSuperAdminRole` required for admin provisioning, raw voter `?reveal_pii=true`, audit chain verification, and alert resolution).
  - Masked voter phone numbers by default across `EmployeeSerializer` and `PollViewSet.results`.
  - Removed deprecated `?token=` query-parameter JWT authentication from `ExportReportView` and frontend export links (`AdminDashboard.tsx`, `EmployeeManagement.tsx`).
  - Added OOXML ZIP/size/row-limit validation (`validate_uploaded_excel`) on employee bulk import and spreadsheet formula-injection neutralization (`sanitize_spreadsheet_cell`) on Excel exports.
  - Hardened `PollCommentViewSet` (blocked `PUT`/`PATCH`, enforced owner-or-admin delete checks) and applied security response headers + `Cache-Control: no-store` on API routes (`SecurityHeadersAndRequestGuardMiddleware`).
- **Tamper-Evident Audit Logging, Alerts & Data Retention (`security/audit.py`, `purge_expired_data.py`)**:
  - Scrubbed sensitive fields via `sanitize_audit_details`, chained `AuditLog` entries with HMAC-SHA-256 (`previous_hash`, `record_hash`), added `SecurityAlert` anomaly generation/triage, and implemented `python manage.py purge_expired_data`.
- **Frontend Security (`frontend/src/`)**:
  - Eliminated JWT/credential persistence in `localStorage` (switched `api.ts` and `AuthContext.tsx` to in-memory tokens + `HttpOnly` cookie session hydration + CSRF headers + 30-minute UI inactivity auto-logout).
  - Updated `LoginPage.tsx` (optional Administrator Password & MFA login mode), `AdminSignupPage.tsx` (password + invitation secret fields), and `SettingsPage.tsx` (TOTP MFA setup/disable, active session revocation & Logout All Devices, Security Alerts panel, and Audit Log chain integrity verification).

## Phase 9–10: Infrastructure Hardening, Encrypted Backups & Comprehensive Security Verification
- Created PostgreSQL least-privilege hardening SQL (`backend/scripts/postgres_hardening.sql`), encrypted AES-256-CBC/PBKDF2 PostgreSQL backup & verification script (`backend/scripts/encrypted_backup.sh`), and disaster/key recovery guide (`SECURITY_BACKUP_DR.md`).
- Hardened `docker-compose.yml` (removed insecure credential defaults, bound DB/Redis to localhost, isolated `sgone_internal` network), `backend/Dockerfile` (non-root `appuser`, removed automatic startup `seed_data`), `frontend/nginx.conf` (`server_tokens off`, `6m` body cap, CSP & security headers, API `no-store`), `vercel.json` security headers, and `.env.example`.
- Added 15-scenario enterprise security test suite (`backend/core/test_security_suite.py`) including Super Admin lifecycle (`create_super_admin` CLI, `/api/v1/admin-accounts/` API, Settings UI & role backfill migration `0006_backfill_super_admin_role.py`) and verified **47/47 Django tests OK**, **0 Django deploy/system check issues**, **`protect_pii --verify` OK**, **0 Vite/TypeScript build errors**, **0 `oxlint` errors**, and **0 `npm audit` vulnerabilities**. Documented results in [SECURITY_TEST_REPORT.md](file:///c:/Project/Polling%20app/SECURITY_TEST_REPORT.md).
