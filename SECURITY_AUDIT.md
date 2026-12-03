# Security Audit Report — SG ONE Polling Application

**Branch:** `puvin_security_research`  
**Audit Scope:** Full-stack inspection of Django/DRF backend (`backend/`, `api/`), React + Vite frontend (`frontend/`), PostgreSQL/SQLite persistence, Docker/Nginx/Vercel deployment configuration, and authentication/voting workflows.  
**Audit Date:** 2026-12-03

---

## 1. Executive Architecture Summary

| Layer | Technology & Entry Points | Current Security Notes |
| --- | --- | --- |
| **Backend API** | Django 5.2.19 + DRF 3.18.3 + SimpleJWT (`backend/config/`, `backend/core/`, `api/index.py`) | Custom JWT auth (`CompanyPulseJWTAuthentication`), role classes (`IsAdminRole`, `IsEmployeeRole`), DRF pagination default (`PAGE_SIZE=50`), no throttling configured |
| **Database** | PostgreSQL (`dj-database-url` / `psycopg2-binary`) in production; SQLite (`backend/db.sqlite3`) locally | Neon DB connection string hardcoded in `backend/config/settings.py`; PII fields (`mobile_number`, `email`, `full_name`) stored in plaintext |
| **Frontend** | React 19 + Vite 8 + TypeScript + TailwindCSS (`frontend/src/`) | Tokens and profile JSON stored in `localStorage`; route guards in `App.tsx`; report download supports query-string token |
| **Auth / OTP** | Unified Login Portal (`EmployeeRequestOTPView`, `EmployeeVerifyOTPView`), Admin Login (`AdminLoginView`), Admin Signup (`AdminSignupView`) | `ENABLE_OTP_VERIFICATION` defaults to `False`; `OTP_DEV_MODE` defaults to `True`; open self-signup grants `is_superuser=True` |
| **Voting Integrity** | `PollViewSet.vote` atomic transactions, `UniqueConstraint` on `Vote` & `AnonymousParticipation` | Separate `AnonymousParticipation` and `VoteSelection(vote=None)` tables decouple voter identity from secret choices |
| **Audit & Monitoring** | `AuditLog` model (`core/models.py`), exposed read-only to admins (`AuditLogViewSet`) | Lacks failed-login logs, security alert triggers, export/view PII logging, or tamper-evident hash chaining |

---

## 2. Identified Vulnerabilities & Findings

### CRITICAL Severity

| ID | Vulnerability | Affected Files & Components | Technical Impact & Risk | Recommended Remediation | Priority |
| --- | --- | --- | --- | --- | --- |
| **SEC-01** | **Unauthenticated Public Super-Admin Registration** | `backend/core/views.py` (`AdminSignupView`, lines 84–197), `frontend/src/pages/auth/AdminSignupPage.tsx`, `frontend/src/App.tsx` (`/login/admin_user_signup`) | `AdminSignupView` uses `permission_classes = [permissions.AllowAny]` and creates or overwrites an `AdminUser` with `is_staff=True`, `is_superuser=True`, and `is_super_admin=True`, returning a live Admin JWT without verification or invite control. Anyone can create a superuser account. | Restrict admin signup behind an authenticated Super Admin action or one-time signed/server-verified registration secret; enforce strong password + MFA setup before activation. | P0 |
| **SEC-02** | **Passwordless Admin Login & Hardcoded Fallback Superuser** | `backend/core/views.py` (`EmployeeRequestOTPView`, lines 215–268; `EmployeeVerifyOTPView`, lines 435–452), `backend/core/management/commands/setup_admin.py` (line 12), `docker-compose.yml` (line 46) | When `ENABLE_OTP_VERIFICATION=False` (default), supplying admin identifiers and phone (`9384813589` or registered `AdminUser` details) issues a full Admin JWT without a password or OTP. A hardcoded admin username/password fallback (`'hr'` / `'Admin@123456'`) also exists in `EmployeeRequestOTPView`. | Remove hardcoded credential fallbacks (`'hr'` / `'Admin@123456'`); require password + MFA for admin login instead of issuing admin JWTs from the employee identification endpoint. | P0 |
| **SEC-03** | **Hardcoded Production Database URL & Signing Key Fallbacks** | `backend/config/settings.py` (`SECRET_KEY` line 14; `DEFAULT_PROD_DATABASE_URL` lines 74–76; `DEBUG` line 15; `ALLOWED_HOSTS` line 17), `docker-compose.yml` (lines 9, 34, 39, 66, 70) | Live Neon PostgreSQL credentials (`postgresql://neondb_owner:...@ep-little-butterfly-...neon.tech/neondb`) and a predictable default `SECRET_KEY` are committed directly into Git history. Anyone with repository read access can access the DB string or forge JWTs if `SECRET_KEY` env var is omitted. `DEBUG` also defaults to `'True'` and `ALLOWED_HOSTS` to `'*'`. | Remove hardcoded production DB URL and secret fallbacks; fail fast in production if `SECRET_KEY` or `DATABASE_URL` is missing; rotate Neon DB password & Django `SECRET_KEY` in production immediately. | P0 |

---

### HIGH Severity

| ID | Vulnerability | Affected Files & Components | Technical Impact & Risk | Recommended Remediation | Priority |
| --- | --- | --- | --- | --- | --- |
| **SEC-04** | **Passwordless Employee Authentication & `dev_otp` Leakage Defaults** | `backend/config/settings.py` (lines 200–204), `backend/core/views.py` (`EmployeeRequestOTPView`, lines 269–335 & 373–375) | `ENABLE_OTP_VERIFICATION` defaults to `False` and `OTP_DEV_MODE` defaults to `True`. Knowing a colleague's name/ID (with 2-character transposition tolerance) and mobile number grants an authenticated Employee JWT with zero second factor; even with OTP on, `dev_otp` is returned in JSON whenever `OTP_DEV_MODE=True`. | Enforce strict environment separation (`OTP_DEV_MODE` forced `False` when `not DEBUG`), require explicit policy opt-in for direct ID login, add brute-force rate limiting and exact normalized matching. | P1 |
| **SEC-05** | **Plaintext Sensitive Employee PII in Database** | `backend/core/models.py` (`Employee.mobile_number`, `Employee.email`, `AdminUser.phone_number`, lines 14, 53–54) | All employee mobile numbers, email addresses, and admin phone numbers are stored in plaintext. Database dumps, backups, or read-only SQL compromise expose full employee contact PII. | Implement centralized **AES-256-GCM** authenticated field encryption with HKDF/versioned keys and **HMAC-SHA-256** blind lookup indexes (`mobile_hmac`, `email_hmac`) plus KMS-ready key provider abstraction. | P1 |
| **SEC-06** | **Bearer JWT Accepted & Exposed in URL Query String** | `backend/core/views.py` (`ExportReportView`, lines 1500–1518), `frontend/src/lib/api.ts` (`getReportExportUrl`, lines 215–222) | `ExportReportView` accepts `?token=<JWT>`, and `getReportExportUrl` appends `localStorage`'s live `cp_access_token` to query strings—leaking admin Bearer tokens into server access logs, proxies, Referer headers, and browser history. | Remove `?token=` query authentication; use `Authorization` header / `HttpOnly` cookie blob downloads (`downloadReport`) or short-lived single-use export download tokens. | P1 |
| **SEC-07** | **Permissive CORS & Missing Security Headers / Proxy Config** | `backend/config/settings.py` (lines 180–190), `frontend/nginx.conf` | `CORS_ALLOW_ALL_ORIGINS = True` permits any external domain to make credentialed cross-origin API requests. Missing `SECURE_HSTS_SECONDS`, `SECURE_SSL_REDIRECT`, `X_CONTENT_TYPE_OPTIONS`, `Referrer-Policy`, `CSP`, and `SECURE_PROXY_SSL_HEADER`. | Restrict `CORS_ALLOWED_ORIGINS` strictly to trusted frontend origins; enable HTTPS/HSTS/CSP/frame/cookie security headers in production. | P1 |
| **SEC-08** | **Comment Edit/Delete IDOR Risk (`PollCommentViewSet`)** | `backend/core/views.py` (`PollCommentViewSet`, lines 1375–1402) | `PollCommentViewSet` extends full `ModelViewSet` with `[permissions.IsAuthenticated]`. While `get_queryset` requires `?poll=`, passing `?poll=<id>` on `PATCH`/`DELETE /api/v1/comments/<comment_id>/?poll=<id>` lets any eligible employee modify or delete another user's comment (or even forge `author_name`). | Restrict `PollCommentViewSet` to `list`/`create`/`retrieve` (or enforce `comment.employee == request.user` / `IsAdminRole` for `destroy`), and mark `poll`/`is_anonymous` validated properly. | P1 |
| **SEC-09** | **No API Rate Limiting / Brute-Force Protection & Token Revocation** | `backend/config/settings.py` (`REST_FRAMEWORK`, `SIMPLE_JWT` lines 155–178), `backend/core/views.py` (auth views), `frontend/src/lib/api.ts` | No DRF throttling on login/OTP/export/API endpoints; `BLACKLIST_AFTER_ROTATION = False`; no server-side session table or logout revocation endpoint (`logout` is client-only in `AuthContext.tsx`). Compromised JWT remains valid up to 120 minutes even after logout. | Implement Argon2id password hashing, DRF/Redis rate limiting + progressive account lockout, active session tracking & server-side token revocation / logout-all-devices, and shorter token TTL or HttpOnly cookie sessions. | P1 |

---

### MEDIUM Severity

| ID | Vulnerability | Affected Files & Components | Technical Impact & Risk | Recommended Remediation | Priority |
| --- | --- | --- | --- | --- | --- |
| **SEC-10** | **XSS-Accessible `localStorage` Tokens & Missing Client Inactivity Timeout** | `frontend/src/context/AuthContext.tsx` (lines 22–144), `frontend/src/lib/api.ts` (lines 20–40) | Access and refresh JWTs (`cp_access_token`, `cp_refresh_token`) are stored in `localStorage`, readable by any injected JS, and have no inactivity logout timer. | Migrate token transport to `HttpOnly; Secure; SameSite=Lax` cookies with CSRF double-submit/standard Django CSRF and add configurable idle session timeout + revocation handling. | P2 |
| **SEC-11** | **Excel Formula Injection & Unvalidated `.xlsx` Bulk Upload** | `backend/core/views.py` (`EmployeeViewSet.bulk_import`, `export_excel`, lines 590–703; `ExportReportView`, lines 1646–1694) | Cell values starting with `=`, `+`, `-`, `@` exported to Excel can execute formulas when opened in spreadsheet clients. `bulk_import` reads arbitrary uploaded files via `openpyxl.load_workbook` without checking file size limit, `.xlsx` extension/magic bytes (`PK\x03\x04`), or max row limits. | Prefix dangerous formula-trigger characters (`'` escape) on Excel exports; enforce strict `.xlsx` extension, ZIP/OOXML signature check, max file size (e.g. 5 MB), and row cap on import. | P2 |
| **SEC-12** | **Weak Password Hashing & Legacy Fast SHA-256 OTP Check Without Rate Scope** | `backend/config/settings.py` (default `PASSWORD_HASHERS`), `backend/core/auth.py` (`hash_otp`, lines 32–36) | `AdminUser` uses Django's default PBKDF2 instead of Argon2id (`argon2-cffi` missing from `requirements.txt`). `hash_otp` uses raw SHA-256 instead of HMAC-SHA-256 (`hmac.compare_digest` also missing), leaving timing side-channel exposure in equality checks. | Configure `Argon2PasswordHasher` as primary password hasher; upgrade `hash_otp` to HMAC-SHA-256 using `hmac.compare_digest` for constant-time OTP comparison. | P2 |
| **SEC-13** | **Unmasked PII Across Admin Views & Missing Failed-Login Audit Events** | `backend/core/serializers.py` (`EmployeeSerializer`), `backend/core/views.py` (`PollViewSet.results`, `AuditLog`, auth views) | Full mobile numbers and emails are returned unmasked across rosters, poll results, and exports. Failed logins (`AdminLoginView`, `EmployeeRequestOTPView`, `EmployeeVerifyOTPView`) are not logged to `AuditLog`, nor are exports or suspicious failures alerted. | Add configurable PII masking in responses/dashboards (`******7890`, `pu****@example.com`), expand `AuditLog` with device/user-agent, success/failure status, export/PII reveal events, and tamper-evident HMAC/chain integrity. | P2 |
| **SEC-14** | **Anonymous Poll Timestamp & Metadata Correlation Risk** | `backend/core/models.py` (`AnonymousParticipation.voted_at`, `VoteSelection.created_at`), `backend/core/views.py` (`PollViewSet.vote`) | While `Vote` and `AnonymousParticipation` are properly separated (`vote=None` on anonymous selections), both `AnonymousParticipation.voted_at` and `VoteSelection.created_at` store exact second-level `auto_now_add` timestamps inside the same transaction, allowing SQL/DB timestamp correlation by privileged DB readers. | Coarse-grain/truncate anonymous timestamps (e.g. date/hour bucket or omit selection timestamp ordering by inserting shuffled batches) and document cryptographic/DB trust boundary in `SECURITY_ARCHITECTURE.md`. | P2 |

---

### LOW Severity

| ID | Vulnerability | Affected Files & Components | Technical Impact & Risk | Recommended Remediation | Priority |
| --- | --- | --- | --- | --- | --- |
| **SEC-15** | **Duplicate Requirements & Missing Dependency Vulnerability Pinning** | `requirements.txt`, `backend/requirements.txt`, `backend/requirement.txt`, `api/requirements.txt` | Four separate dependency files (`api/requirements.txt` lacks `cryptography`, `argon2-cffi`, Celery/Redis parity). | Consolidate or synchronize dependency pins across requirements files and integrate `pip-audit` / `bandit` / `npm audit` into verification. | P3 |
| **SEC-16** | **Proxy `REMOTE_ADDR` IP Capture Without Trusted Proxy Handling** | `backend/core/views.py` (`ADMIN_LOGIN`, `EMPLOYEE_LOGIN`, `Vote.ip_address`) | Behind Vercel / Nginx reverse proxies, `request.META.get('REMOTE_ADDR')` may record internal proxy hop IPs rather than true client IPs (or trust unvalidated `X-Forwarded-For` if naively added). | Implement explicit trusted proxy count / header extraction helper so client IP tracking for rate limits and `AuditLog` is reliable without enabling `X-Forwarded-For` spoofing. | P3 |

---

## 3. Prioritized 10-Phase Implementation Plan

| Phase | Scope & Key Deliverables | Target Files | Breaking / Env Impact |
| --- | --- | --- | --- |
| **Phase 1** | **Complete Security Audit, Architecture & Threat Model** | `SECURITY_AUDIT.md`, `SECURITY_ARCHITECTURE.md`, `SECURITY_THREAT_MODEL.md` | Non-breaking (Docs only) |
| **Phase 2** | **AES-256-GCM Encryption, Key Management, Key Rotation & HMAC Blind Indexes** | `backend/security/` (`encryption.py`, `decryption.py`, `key_management.py`, `field_protection.py`, KMS interface), `Employee` / `AdminUser` backward-compatible encrypted fields + migration & tests | Non-breaking additive columns first; requires `APP_MASTER_KEY` / `HMAC_LOOKUP_KEY` env vars in prod (`dev` auto-generates isolated ephemeral/env dev key) |
| **Phase 3** | **Authentication & Session Security** | Argon2id password hasher, constant-time HMAC OTP verification, active `UserSession` tracking, token revocation / logout-all-devices, Admin MFA (TOTP), brute-force throttling + lockouts | Careful rollout flag / confirm with owner before disabling `AdminSignupView` or forcing Admin MFA / Cookie-only transport |
| **Phase 4** | **Strict Server-Side RBAC & Object-Level Authorization** | Separate `is_super_admin` vs `poll_admin` vs `employee` permissions, close `AdminSignupView` public hole, fix `PollCommentViewSet` ownership IDOR | Confirm Super Admin invite/signup UX before disabling public route |
| **Phase 5** | **PostgreSQL & API Security Layer** | Explicit `PGSSLMODE=require`, least-privilege DB role SQL/docs, request size/content-type guards, export `?token=` removal, DRF throttling, serializer redaction | Remove hardcoded Neon URL fallback from Git (needs `DATABASE_URL` env var in deployment) |
| **Phase 6** | **React Frontend Security** | HttpOnly/CSRF-safe auth flow (or memory access + HttpOnly refresh), inactivity session timer, masked UI rendering + reveal controls, XSS & safe error audit | Must sync with Phase 3/5 cookie or header strategy |
| **Phase 7** | **Activity Monitoring, Alerting & Tamper-Evident Audit Logging** | Append-only HMAC-chained `AuditLog`, device/UA tracking, failed logins, PII reveal logs, security alerts | Additive DB migration (`0004+`) |
| **Phase 8** | **Additional Defense Layers** | PII masking service, `.xlsx` formula injection guard & upload magic-byte scanner, retention policy management command, step-up verification for high-risk admin actions | Non-breaking / additive |
| **Phase 9** | **Comprehensive Security Test Suite & Report** | 20 automated adversarial & regression tests, Bandit / dependency scan, `SECURITY_TEST_REPORT.md` | Non-breaking |
| **Phase 10** | **Production Hardening, Backup/DR & Security Headers** | CSP/HSTS/Nginx/Docker non-root hardening, encrypted `pg_dump` backup & verify scripts, `SECURITY_CHANGELOG.md` | Infra / deployment config |
