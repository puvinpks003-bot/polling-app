# Security Verification & Test Report — SG ONE (`puvin_security_research`)

**Branch:** `puvin_security_research` (isolated from `dev` and `main`)  
**Verification Date:** December 3, 2026  

---

## 1. Executed Test & Build Verification Summary

| Suite / Check | Command Executed | Scope | Result |
| :--- | :--- | :--- | :--- |
| Django Core + Security Test Suite | `.\venv\Scripts\python.exe backend/manage.py test core -v 2` | 27 workflow tests (`core.tests`), 5 Phase 2 KMS/AES-GCM tests (`core.test_security_phase2`), 15 enterprise security scenarios (`core.test_security_suite`) | **47 / 47 Passed (`OK` in 39.082s)** |
| Django System Check | `.\venv\Scripts\python.exe backend/manage.py check --fail-level WARNING` | Models, URLs, middleware, DRF, security configuration | **0 issues (`0 silenced`)** |
| Database PII Encryption Integrity | `.\venv\Scripts\python.exe backend/manage.py protect_pii --verify` | Decryption + AAD + HMAC fingerprint integrity across existing database rows | **Verified (3 employees, 3 admins)** |
| Frontend TypeScript + Vite Build | `npm.cmd --prefix frontend run build` | `tsc -b && vite build` across React SPA | **0 errors (built in 3.04s)** |
| Frontend Static Linter | `npm.cmd --prefix frontend run lint` | `oxlint` (116 rules across 33 files) | **0 errors (82 pre-existing warnings)** |
| Frontend Dependency Vulnerability Audit | `npm.cmd --prefix frontend audit --omit=dev` | Production npm dependency tree | **0 vulnerabilities found** |

*Note on Python static SAST / CVE scanners:* `bandit` and `pip-audit` were not installed inside the local virtualenv (`pip list` confirmed runtime + `pytest`/`cryptography`/`argon2-cffi` packages only); recommended for CI pipelines before production cutover.

---

## 2. Security Controls Verified by Automated Tests

1. **Argon2id Password Hashing (`test_01_argon2id_password_hashing`)** — Verified `AdminUser` password storage uses `argon2$` prefix (`Argon2PasswordHasher` primary).
2. **Role-Based Access Control Boundaries (`test_02`, `test_04`)** — Unauthenticated callers receive `401`; employees receive `403` on admin analytics, employee management, audit logs, security alerts, and report exports; `poll_admin` is blocked (`403`) from Super-Admin-only operations (`admin-signup`, `reveal_pii=true`, `audit-logs/verify-chain/`).
3. **Hardcoded Bypass & Open Signup Elimination (`test_03`)** — Confirmed removal of legacy hardcoded admin mobile/name bypass and confirmed `POST /api/v1/auth/admin/signup/` rejects unauthorized callers (`403`).
4. **Cross-Employee Poll & Comment IDOR Isolation (`test_05`)** — Confirmed ineligible employees cannot vote or view restricted poll comments, `PUT`/`PATCH` edits on comments return `405`, and non-owner employees cannot delete another employee's comment.
5. **Cryptographic OTP Hardening (`test_06`)** — Verified keyed HMAC-SHA-256 OTP storage, expiry rejection, max-attempt invalidation + temporary rate-limit lockout (`400`/`429`), and one-time replay rejection.
6. **Voting Integrity & Anonymous Ballot Decoupling (`test_07`)** — Verified closed-poll vote rejection, duplicate vote rejection, and `VoteSelection.vote = None` decoupling on anonymous polls.
7. **AES-256-GCM Ciphertext Tamper & AAD Validation (`test_08`, `test_aes_256_gcm_random_nonces_and_tamper_detection`)** — Verified unique 96-bit random nonces, `DecryptionError` on tampered ciphertext tags or mismatched model/field/record AAD, and domain-separated HMAC-SHA-256 blind indexes.
8. **Encryption Key Rotation Migration (`test_09`, `test_employee_model_encryption_key_rotation_and_reencryption`)** — Verified `SECURITY_ENCRYPTION_KEYS` rotation (`1` -> `2`) with `protect_pii --reencrypt`, backward decryption, and stable HMAC lookup digests.
9. **Export Token Removal, Formula Sanitization & Upload Validation (`test_10`)** — Rejected deprecated `?token=` URL parameter (`400`), neutralized spreadsheet formula cells (`=CMD|...` -> `'=CMD|...`), and blocked non-`.xlsx` / spoofed OOXML ZIP uploads (`400` + `SecurityAlert` creation).
10. **Brute-Force Account/IP Lockout & SQL Injection Safety (`test_11`)** — Confirmed `AdminLoginView` triggers `429 Too Many Requests` lockout on 5th failed password attempt and confirmed SQLi search payloads (`' OR '1'='1`) return safely via ORM parameterization.
11. **HttpOnly Auth Cookies, Session Revocation & Logout-All (`test_12`)** — Verified `HttpOnly` auth cookies (`sgone_access`), immediate rejection (`401`) of JWTs after `/auth/logout/`, and bulk revocation across active devices via `/auth/logout-all/`.
12. **Administrator TOTP MFA & Step Replay Protection (`test_13`)** — Verified `/auth/admin/mfa/setup/`, `/verify/`, login MFA challenge (`mfa_required: true`), rejection of replayed same-step TOTP codes, and verified `/disable/`.
13. **Tamper-Evident Audit Hash Chain, PII Scrubbing, Headers & Retention Purge (`test_14`)** — Confirmed `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Cache-Control: no-store` on `/api/`, automatic `[REDACTED]` scrubbing of sensitive keys, `verify_audit_log_chain()` detection of DB row mutation, and `purge_expired_data` expiry cleanup.
14. **Super Admin Creation, Lifecycle & Self-Lockout Safeguards (`test_15`)** — Verified CLI `create_super_admin`, `POST /api/v1/admin-accounts/` Super Admin provisioning with Argon2id and encrypted mobile, `403` isolation against Poll Admins and Employees, self-demotion/self-deactivation `400` safeguards, and immediate session revocation when deactivating an administrator account.
