"""Centralized data encryption, decryption, blind-index lookup, and key management."""

from .key_management import (
    KeyManagementError,
    KeyRecord,
    KeyProvider,
    EnvironmentKeyProvider,
    CloudKMSKeyProvider,
    KeyManager,
    get_key_manager,
    generate_encryption_key_b64,
    generate_hmac_key_b64,
)
from .encryption import EncryptionError, encrypt_value, encrypt_for_field
from .decryption import DecryptionError, decrypt_value, decrypt_for_field, is_encrypted_envelope, parse_envelope
from .field_protection import (
    compute_lookup_hmac,
    verify_lookup_hmac,
    build_field_aad,
    mask_mobile,
    mask_email,
    protect_employee_record,
    resolve_employee_mobile,
    resolve_employee_email,
    protect_admin_record,
    resolve_admin_phone,
)

__all__ = [
    'KeyManagementError',
    'KeyRecord',
    'KeyProvider',
    'EnvironmentKeyProvider',
    'CloudKMSKeyProvider',
    'KeyManager',
    'get_key_manager',
    'generate_encryption_key_b64',
    'generate_hmac_key_b64',
    'EncryptionError',
    'encrypt_value',
    'encrypt_for_field',
    'DecryptionError',
    'decrypt_value',
    'decrypt_for_field',
    'is_encrypted_envelope',
    'parse_envelope',
    'compute_lookup_hmac',
    'verify_lookup_hmac',
    'build_field_aad',
    'mask_mobile',
    'mask_email',
    'protect_employee_record',
    'resolve_employee_mobile',
    'resolve_employee_email',
    'protect_admin_record',
    'resolve_admin_phone',
]
