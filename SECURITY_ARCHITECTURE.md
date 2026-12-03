# Multi-Layer Security Architecture — SG ONE Polling Platform

**Branch:** `puvin_security_research`  
**Stack:** React 19 (Vite) • Django 5.2 + Django REST Framework • SimpleJWT • PostgreSQL / SQLite  

---

## 1. Defense-in-Depth Architecture Overview

```
+-------------------------------------------------------------------------+
| 1. Edge & Transport Layer (Vercel / Nginx / TLS 1.2+)                   |
|    - HTTPS Enforcement, HSTS, CSP, X-Content-Type-Options, Referrer     |
|    - Strict CORS Allowlist, Request Size Caps, Trusted Proxy IP Parse   |
+------------------------------------+------------------------------------+
                                     |
                                     v
+------------------------------------+------------------------------------+
| 2. React Presentation Security Layer                                    |
|    - UX Route Guards (non-authoritative; server enforces all checks)    |
|    - Strict TypeScript/React JSX encoding (zero dangerouslySetInnerHTML)|
|    - CSRF Header Integration, Idle Timeout, Masked PII Display          |
+------------------------------------+------------------------------------+
                                     |
                                     v
+------------------------------------+------------------------------------+
| 3. Django / DRF API Security Boundary                                   |
|    - Centralized Rate Limiting & Brute-Force Lockouts                   |
|    - Server-Side Session Validation + Token Revocation Check            |
|    - Strict RBAC (Super Admin, Poll Admin, Employee) + Object Ownership |
|    - Safe Error Responses, File Signature Checks, Formula Escaping      |
+------------------------------------+------------------------------------+
                                     |
                                     v
+------------------------------------+------------------------------------+
| 4. Cryptographic Field Protection & Key Management (`backend/security/`) |
|    - AES-256-GCM Authenticated Encryption w/ Context AAD + Random Nonce |
|    - Versioned Envelope Format (`v<ver>:<nonce_b64>:<ct_b64>`)          |
|    - HKDF/Dedicated Split Keys: Encryption Key vs HMAC Lookup Key       |
|    - HMAC-SHA-256 Blind Indexes for Exact Match without Plaintext Scans |
|    - KMS Provider Interface (AWS KMS / Azure Vault / Env Dev Provider)  |
+------------------------------------+------------------------------------+
                                     |
                                     v
+------------------------------------+------------------------------------+
| 5. Database & Audit Persistence Layer (PostgreSQL)                      |
|    - SSL-Enforced Connections (`sslmode=require`), Least-Privilege Role |
|    - UniqueConstraints & Atomic Transactions (`PollVote`, `AnonPart`)     |
|    - Append-Only Tamper-Evident HMAC-Chained Security Audit Trail       |
+-------------------------------------------------------------------------+
```

---

## 2. Cryptographic Data Protection Design (`backend/security/`)

### Envelope Ciphertext Specification
Every encrypted database value is stored as a self-describing versioned envelope:

```
enc:v{key_version}:{base64url(nonce_12_bytes)}:{base64url(ciphertext_plus_16_byte_gcm_tag)}
```

- **Cipher:** `AES-256-GCM` via `cryptography.hazmat.primitives.ciphers.aead.AESGCM`.
- **Key Length:** 256 bits (`32` bytes), derived/unwrapped per key version via `KeyManagementService`.
- **Nonce:** 96-bit (`12` bytes) from `os.urandom(12)` per encryption call — never reused for the same key.
- **AAD (Additional Authenticated Data):** Bound to context (`f"{model_name}:{field_name}:{record_context}"`) so ciphertext copied across fields or tables fails GCM authentication tag verification immediately (`InvalidTag` -> `DecryptionError`).
- **Lookup Keys (Separated Cryptographic Domain):**
  - Searchable unique PII fields (`mobile_number`, `email`) maintain a separate deterministic **HMAC-SHA-256** blind index (`*_hmac`) computed with a dedicated `HMAC_LOOKUP_KEY` completely independent from AES encryption keys.
  - Plain SHA-256 is explicitly prohibited for low-entropy fields like 10-digit Indian mobile numbers because unsalted hashes over $10^{10}$ numbers can be trivially rainbow-tabled.

### Key Management Provider Model
- **`KeyProvider` abstract interface** supporting:
  - `EnvKeyProvider`: Reads versioned base64/hex keys (`SECURITY_ENCRYPTION_KEYS`, `SECURITY_ACTIVE_KEY_VERSION`, `SECURITY_HMAC_KEY`) for development and single-host environments, with process-level caching and zero logging of key material.
  - Managed Cloud KMS adapter hook (`AWSKMSKeyProvider` / `ManagedEnvelopeKMSProvider`) for envelope DEK wrapping via AWS KMS (`boto3`) / Azure Key Vault when cloud KMS environment variables are supplied—never falling back to hardcoded plaintext strings.
- **Rotation Flow:** Register new key version `vN+1` as `active_version` -> `v1..vN` remain available for decryption -> run batched re-encryption management command (`rotate_encrypted_fields --batch-size 100`) -> audit `KEY_ROTATION` and `REENCRYPT_RECORDS` without downtime.

---

## 3. Voting Anonymity & Privacy Architecture

- **Non-anonymous polls:** `Vote(poll, employee)` -> `VoteSelection(poll, vote, option, rating_value)`. Enforces `UniqueConstraint(fields=['poll', 'employee'])` inside `transaction.atomic()`.
- **Anonymous polls:** `AnonymousParticipation(poll, employee)` is stored independently from `VoteSelection(poll, vote=None, option)`.
- **Architectural Limitation (Documented Explicitly per Section 11):** Application-layer AES encryption alone cannot make an anonymous ballot unreadable to an administrator who holds DB + key access if `AnonymousParticipation.voted_at` and `VoteSelection.created_at` match down to the millisecond. To mitigate correlation:
  1. Never log option IDs alongside employee IDs in `AuditLog` or debug logs.
  2. Coarsen/avoid exact sub-second correlation where anonymous voting is active and restrict direct PostgreSQL table reads (`VoteSelection` / `AnonymousParticipation`) away from normal app roles where possible.
