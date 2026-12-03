"""
Centralized AES-256-GCM decryption service with versioned key lookup,
integrity tag validation, and tamper detection.
"""

from __future__ import annotations

import base64
from dataclasses import dataclass
from typing import Optional

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

from .encryption import ENVELOPE_PREFIX, NONCE_LENGTH_BYTES
from .key_management import KeyManagementError, KeyManager, get_key_manager


class DecryptionError(Exception):
    """Raised when ciphertext is malformed, tampered, or bound to wrong AAD."""


@dataclass(frozen=True)
class ParsedEnvelope:
    version: int
    nonce: bytes
    ciphertext: bytes


def is_encrypted_envelope(value: Optional[str]) -> bool:
    """Check whether a string conforms to the versioned `enc:v<ver>:...` prefix."""
    return isinstance(value, str) and value.startswith(f"{ENVELOPE_PREFIX}v")


def parse_envelope(token: str) -> ParsedEnvelope:
    """Parse and validate structural integrity of a versioned ciphertext envelope."""
    if not isinstance(token, str) or not is_encrypted_envelope(token):
        raise DecryptionError("Value is not a valid encrypted envelope.")

    parts = token.split(':')
    if len(parts) != 4 or parts[0] != 'enc' or not parts[1].startswith('v'):
        raise DecryptionError("Malformed encrypted envelope header.")

    try:
        version = int(parts[1][1:])
    except ValueError as exc:
        raise DecryptionError("Invalid key version identifier in envelope.") from exc

    if version <= 0:
        raise DecryptionError("Key version must be positive.")

    try:
        nonce = base64.urlsafe_b64decode(parts[2].encode('ascii'))
        ciphertext = base64.urlsafe_b64decode(parts[3].encode('ascii'))
    except Exception as exc:
        raise DecryptionError("Invalid base64 encoding inside encrypted envelope.") from exc

    if len(nonce) != NONCE_LENGTH_BYTES:
        raise DecryptionError("Invalid AES-GCM nonce length.")

    if len(ciphertext) < 16:
        raise DecryptionError("Ciphertext missing AES-GCM authentication tag.")

    return ParsedEnvelope(version=version, nonce=nonce, ciphertext=ciphertext)


def decrypt_value(
    token: Optional[str],
    *,
    associated_data: Optional[str] = None,
    key_manager: Optional[KeyManager] = None,
) -> Optional[str]:
    """
    Decrypt an `enc:v<ver>:...` envelope using the historical/active key version.
    Rejects tampered ciphertext or mismatched associated data via GCM tag verification.
    """
    if token is None or token == '':
        return None

    parsed = parse_envelope(token)
    km = key_manager or get_key_manager()

    try:
        key_record = km.get_key(parsed.version)
    except KeyManagementError as exc:
        raise DecryptionError("Encryption key version unavailable for decryption.") from exc

    aesgcm = AESGCM(key_record.key_bytes)
    aad_bytes = associated_data.encode('utf-8') if associated_data else None

    try:
        plaintext_bytes = aesgcm.decrypt(parsed.nonce, parsed.ciphertext, aad_bytes)
        return plaintext_bytes.decode('utf-8')
    except InvalidTag as exc:
        raise DecryptionError("Ciphertext authentication tag mismatch (possible tampering or wrong AAD).") from exc
    except Exception as exc:
        raise DecryptionError("Failed to decrypt field payload.") from exc


def decrypt_for_field(
    token: Optional[str],
    *,
    model_name: str,
    field_name: str,
    context_id: Optional[str] = None,
    key_manager: Optional[KeyManager] = None,
) -> Optional[str]:
    """Decrypt a field value verifying its model/field context AAD binding."""
    aad = f"{model_name}:{field_name}:{context_id or '*'}"
    return decrypt_value(token, associated_data=aad, key_manager=key_manager)
