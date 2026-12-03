# Security Changelog — SG ONE Polling Platform (`puvin_security_research`)

> **Branch Notice:** Experimental multi-layer security engineering branch (`puvin_security_research`). Not merged to `dev` or `main`.

## Phase 1: Full Codebase Security Audit & Threat Modeling
- Created [SECURITY_AUDIT.md](file:///c:/Project/Polling%20app/SECURITY_AUDIT.md) documenting 16 verified findings (Critical, High, Medium, Low), affected files/line ranges, and a prioritized 10-phase implementation plan.
- Created [SECURITY_ARCHITECTURE.md](file:///c:/Project/Polling%20app/SECURITY_ARCHITECTURE.md) defining the 5-layer defense-in-depth blueprint, AES-256-GCM envelope specification, key-separation strategy, and anonymous voting trust boundaries.
- Created [SECURITY_THREAT_MODEL.md](file:///c:/Project/Polling%20app/SECURITY_THREAT_MODEL.md) mapping STRIDE threats across spoofing, tampering, repudiation, information disclosure, DoS, and privilege escalation.

## Phase 2: Centralized AES-256-GCM Encryption, Key Management & Backward-Compatible Schema Migration
- Added cryptographic dependencies (`cryptography>=44.0.0`, `argon2-cffi>=23.1.0`) to `backend/requirements.txt` and `api/requirements.txt`.
- Created reusable `backend/security/` package:
  - `security/key_management.py`: Versioned key provider (`KeyProvider`, `EnvironmentKeyProvider`, `CloudKMSKeyProvider` interface, `KeyManager`), key rotation (`rotate_key()`), domain-separated AES vs HMAC key validation, fail-closed production guards, and zero plaintext/key logging (`KeyRecord.__repr__` redaction).
  - `security/encryption.py`: Centralized AES-256-GCM encryption (`encrypt_value`, `encrypt_for_field`) with random 96-bit nonces and context AAD binding (`enc:v{ver}:{nonce_b64}:{ciphertext_tag_b64}`).
  - `security/decryption.py`: Versioned AES-256-GCM decryption (`decrypt_value`, `decrypt_for_field`) validating GCM authentication tags and AAD binding (`DecryptionError` on tampered/transplanted ciphertext).
  - `security/field_protection.py`: Domain-separated HMAC-SHA-256 blind indexes (`compute_lookup_hmac`, `verify_lookup_hmac`), Employee/Admin record protection helpers, and PII masking utilities (`mask_mobile`, `mask_email`).
- Added backward-compatible encrypted & HMAC columns (`0004_adminuser_encryption_key_version_and_more.py`) to `AdminUser` (`phone_encrypted`, `phone_hmac`, `encryption_key_version`) and `Employee` (`mobile_encrypted`, `mobile_hmac`, `email_encrypted`, `email_hmac`, `encryption_key_version`), preserving existing plaintext columns untouched during staged migration.
- Redacted plaintext mobile numbers from `Employee.__str__`.
- Added management command `python manage.py protect_pii [--batch-size N] [--reencrypt] [--verify]` for batched backfill, key-rotation re-encryption, and integrity verification.
- Added automated Phase 2 test suite (`backend/core/test_security_phase2.py`); verified 32/32 tests pass (`test core`).
