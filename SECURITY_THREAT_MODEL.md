# Threat Model — SG ONE Polling Platform

**Branch:** `puvin_security_research`  
**Methodology:** STRIDE (Spoofing, Tampering, Repudiation, Information Disclosure, Denial of Service, Elevation of Privilege)

---

## 1. System Assets to Protect
1. **Admin Credentials & Privileges** (`AdminUser`, Admin JWTs, system settings, employee roster control).
2. **Employee PII** (Full name, mobile number, email address, employee ID, department, joining date).
3. **Ballot Integrity & Ballot Secrecy** (`Vote`, `VoteSelection`, `AnonymousParticipation`, deadline/eligibility rules).
4. **Poll Management & Exports** (`Poll`, `PollTarget` privacy audiences, `.xlsx`/`.pdf` reports, `.xlsx` bulk imports).
5. **Audit Trail & Cryptographic Keys** (`AuditLog`, AES-256-GCM keys, HMAC lookup keys, `SECRET_KEY`).

---

## 2. STRIDE Threat Matrix & Mitigations

| STRIDE Category | Concrete Threat Scenario | Current Exposure | Target Control |
| --- | --- | --- | --- |
| **Spoofing** | External attacker signs up as a superuser via `POST /api/v1/auth/admin/signup/` (`AllowAny`) or uses `hr`/`9384813589` passwordless path. | **Critical** (`AdminSignupView`, `EmployeeRequestOTPView`) | Lock down admin creation behind Super Admin / invitation secret; remove hardcoded credentials; require password + MFA for admins; enforce Argon2id + OTP/throttle controls for employees. |
| **Tampering** | Modifying ciphertext in DB (`mobile_number`), forging `PollTarget` / `PollComment` of another user, or injecting Excel formulas (`=CMD|...`) in employee fields exported to `.xlsx`. | **High** (Plaintext DB, `PollCommentViewSet` `ModelViewSet`, unescaped `.xlsx` exports) | AES-256-GCM with context AAD rejects modified ciphertext; enforce `PollComment` ownership; sanitize `.xlsx` cells prefixed with `=`, `+`, `-`, `@`; validate uploaded `.xlsx` size/magic bytes. |
| **Repudiation** | Brute-force login failures, OTP stuffing, PII reveals, or high-risk data exports go unrecorded, or `AuditLog` entries could be altered by application code. | **Medium** (`AuditLog` misses failed logins & exports; no chain hash) | Record all auth failures, exports, PII accesses, session revocations, and key rotations in `AuditLog` with client IP/device context and append-only HMAC chain verification. |
| **Information Disclosure** | Repository leak exposes `DEFAULT_PROD_DATABASE_URL` and fallback `SECRET_KEY`; XSS or logs capture `?token=` export JWTs or `localStorage` tokens; DB leak exposes all employee mobiles/emails. | **Critical / High** (`settings.py`, `ExportReportView`, plaintext DB) | Remove DB URL & secret fallbacks; remove URL `?token=` auth; encrypt sensitive PII at rest (`AES-256-GCM` + `HMAC-SHA-256` lookup); mask sensitive PII in default API/UI views; enable strict CORS & CSP/HSTS. |
| **Denial of Service** | Automated scripts spam `EmployeeRequestOTPView` / `AdminLoginView` / large `.xlsx` uploads / unthrottled PDF/Excel report exports. | **High** (No DRF throttle classes, no login lockout, unbounded Excel uploads) | Configure DRF/Redis rate limiting per IP & account, temporary lockouts after repeated failed logins/OTPs, file size/row limits on `.xlsx` uploads, and pagination bounds. |
| **Elevation of Privilege** | Employee accesses admin results/exports, modifies another user's comment, or uses stale JWT after account deactivation/logout. | **High / Medium** (`PollCommentViewSet`, unrevoked JWT up to 120m) | Enforce server-side RBAC + object-level ownership (`PollComment`, `Poll`), track revocable sessions with logout/logout-all-devices, and enforce Admin MFA + step-up checks on sensitive ops. |

---

## 3. Trust Boundaries

1. **Browser (Untrusted Execution Environment) <-> Django API Gateway:** All role checks, eligibility, deadline validation, and PII masking are authoritative ONLY on the Django backend. React guards are strictly UX.
2. **Django Application Process <-> Managed PostgreSQL:** Plaintext secrets must not reside in code or DB; encrypted columns store `AES-256-GCM` envelopes; lookup queries use domain-separated `HMAC-SHA-256` digests.
3. **PostgreSQL Storage <-> Key Store (KMS / Env Secrets):** Ciphertext resides in PostgreSQL; master keys reside strictly in KMS / environment secrets and are never written to PostgreSQL tables or Git.
