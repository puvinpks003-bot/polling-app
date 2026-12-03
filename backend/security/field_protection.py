"""
Field protection helpers:
- HMAC-SHA-256 keyed lookup fingerprints (with domain separation; never plain SHA-256)
- Record-level encrypt/decrypt binding helpers
- PII display masking helpers (`******7890`, `pu****@example.com`)
"""

from __future__ import annotations

import hmac
import hashlib
from typing import Optional

from .decryption import DecryptionError, decrypt_for_field, is_encrypted_envelope, parse_envelope
from .encryption import encrypt_for_field
from .key_management import KeyManager, get_key_manager


def build_field_aad(model_name: str, field_name: str, context_id: Optional[str] = None) -> str:
    return f"{model_name}:{field_name}:{context_id or '*'}"


def compute_lookup_hmac(
    value: Optional[str],
    *,
    domain: str,
    normalize_lower: bool = True,
    key_manager: Optional[KeyManager] = None,
) -> Optional[str]:
    """
    Compute domain-separated HMAC-SHA-256 hex digest for exact equality queries on encrypted fields.
    Uses a separate HMAC key from AES encryption keys.
    """
    if value is None:
        return None
    cleaned = str(value).strip()
    if not cleaned:
        return None

    normalized = cleaned.lower() if normalize_lower else cleaned
    km = key_manager or get_key_manager()
    hmac_key = km.get_hmac_key()
    msg = f"{domain}:{normalized}".encode('utf-8')
    return hmac.new(hmac_key, msg, hashlib.sha256).hexdigest()


def verify_lookup_hmac(
    value: Optional[str],
    expected_digest: Optional[str],
    *,
    domain: str,
    normalize_lower: bool = True,
    key_manager: Optional[KeyManager] = None,
) -> bool:
    """Constant-time verification of a lookup HMAC digest."""
    if not expected_digest:
        return False
    computed = compute_lookup_hmac(
        value,
        domain=domain,
        normalize_lower=normalize_lower,
        key_manager=key_manager,
    )
    if not computed:
        return False
    return hmac.compare_digest(computed, expected_digest)


def mask_mobile(mobile: Optional[str]) -> str:
    """Mask mobile numbers keeping only last 4 digits visible (e.g. ******7757)."""
    if not mobile:
        return ''
    digits = ''.join(ch for ch in str(mobile) if ch.isdigit())
    if len(digits) <= 4:
        return '*' * len(digits)
    if len(digits) == 12 and digits.startswith('91'):
        digits = digits[2:]
    visible = digits[-4:]
    return f"{'*' * max(6, len(digits) - 4)}{visible}"


def mask_email(email: Optional[str]) -> str:
    """Mask email local-part keeping up to first 2 chars visible (e.g. pu****@example.com)."""
    if not email or '@' not in str(email):
        return ''
    local, domain = str(email).strip().split('@', 1)
    if len(local) <= 2:
        masked_local = f"{local[:1]}***"
    else:
        masked_local = f"{local[:2]}{'*' * max(4, len(local) - 2)}"
    return f"{masked_local}@{domain}"


def _canonical_mobile(mobile: Optional[str]) -> Optional[str]:
    if not mobile:
        return None
    cleaned = ''.join(c for c in str(mobile).strip() if c.isdigit() or c == '+')
    if cleaned and not cleaned.startswith('+') and len(cleaned) == 10:
        cleaned = '+91' + cleaned
    return cleaned or None


def protect_employee_record(
    employee,
    *,
    key_manager: Optional[KeyManager] = None,
    reencrypt: bool = False,
) -> bool:
    """
    Populate AES-256-GCM encrypted columns and HMAC-SHA-256 blind indexes on an Employee instance.
    Returns True if any encrypted/HMAC column was updated.
    """
    km = key_manager or get_key_manager()
    active_ver = km.get_active_key().version
    changed = False

    canon_mobile = _canonical_mobile(employee.mobile_number)
    if canon_mobile:
        target_hmac = compute_lookup_hmac(canon_mobile, domain='employee.mobile', key_manager=km)
        needs_encrypt = (
            reencrypt
            or not is_encrypted_envelope(employee.mobile_encrypted)
            or employee.mobile_hmac != target_hmac
        )
        if not needs_encrypt and employee.mobile_encrypted:
            try:
                parsed = parse_envelope(employee.mobile_encrypted)
                if parsed.version != active_ver and reencrypt:
                    needs_encrypt = True
            except DecryptionError:
                needs_encrypt = True
        if needs_encrypt:
            employee.mobile_encrypted = encrypt_for_field(
                canon_mobile,
                model_name='Employee',
                field_name='mobile_number',
                context_id='employee',
                key_manager=km,
            ) or ''
            employee.mobile_hmac = target_hmac
            employee.encryption_key_version = active_ver
            changed = True

    if employee.email:
        norm_email = str(employee.email).strip().lower()
        email_hmac = compute_lookup_hmac(norm_email, domain='employee.email', key_manager=km)
        needs_email_encrypt = (
            reencrypt
            or not is_encrypted_envelope(employee.email_encrypted)
            or employee.email_hmac != email_hmac
        )
        if needs_email_encrypt:
            employee.email_encrypted = encrypt_for_field(
                norm_email,
                model_name='Employee',
                field_name='email',
                context_id='employee',
                key_manager=km,
            ) or ''
            employee.email_hmac = email_hmac
            employee.encryption_key_version = active_ver
            changed = True
    elif employee.email_encrypted or employee.email_hmac:
        employee.email_encrypted = ''
        employee.email_hmac = None
        changed = True

    return changed


def resolve_employee_mobile(
    employee,
    *,
    key_manager: Optional[KeyManager] = None,
) -> Optional[str]:
    """Decrypt Employee mobile from `mobile_encrypted` if available, else return legacy value."""
    if is_encrypted_envelope(getattr(employee, 'mobile_encrypted', None)):
        return decrypt_for_field(
            employee.mobile_encrypted,
            model_name='Employee',
            field_name='mobile_number',
            context_id='employee',
            key_manager=key_manager,
        )
    return getattr(employee, 'mobile_number', None)


def resolve_employee_email(
    employee,
    *,
    key_manager: Optional[KeyManager] = None,
) -> Optional[str]:
    """Decrypt Employee email from `email_encrypted` if available, else return legacy value."""
    if is_encrypted_envelope(getattr(employee, 'email_encrypted', None)):
        return decrypt_for_field(
            employee.email_encrypted,
            model_name='Employee',
            field_name='email',
            context_id='employee',
            key_manager=key_manager,
        )
    return getattr(employee, 'email', None)


def protect_admin_record(
    admin,
    *,
    key_manager: Optional[KeyManager] = None,
    reencrypt: bool = False,
) -> bool:
    """Populate AES-256-GCM encrypted phone and HMAC blind index on AdminUser."""
    km = key_manager or get_key_manager()
    active_ver = km.get_active_key().version
    changed = False

    canon_phone = _canonical_mobile(getattr(admin, 'phone_number', None))
    if canon_phone:
        target_hmac = compute_lookup_hmac(canon_phone, domain='admin.phone', key_manager=km)
        if reencrypt or not is_encrypted_envelope(admin.phone_encrypted) or admin.phone_hmac != target_hmac:
            admin.phone_encrypted = encrypt_for_field(
                canon_phone,
                model_name='AdminUser',
                field_name='phone_number',
                context_id='admin',
                key_manager=km,
            ) or ''
            admin.phone_hmac = target_hmac
            admin.encryption_key_version = active_ver
            changed = True
    elif getattr(admin, 'phone_encrypted', '') or getattr(admin, 'phone_hmac', None):
        admin.phone_encrypted = ''
        admin.phone_hmac = None
        changed = True

    return changed


def resolve_admin_phone(
    admin,
    *,
    key_manager: Optional[KeyManager] = None,
) -> Optional[str]:
    """Decrypt AdminUser phone from `phone_encrypted` if present, else legacy `phone_number`."""
    if is_encrypted_envelope(getattr(admin, 'phone_encrypted', None)):
        return decrypt_for_field(
            admin.phone_encrypted,
            model_name='AdminUser',
            field_name='phone_number',
            context_id='admin',
            key_manager=key_manager,
        )
    return getattr(admin, 'phone_number', None)
