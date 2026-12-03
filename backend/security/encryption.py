"""
Centralized AES-256-GCM encryption service.

Envelope format:
    enc:v{key_version}:{nonce_b64}:{ciphertext_and_tag_b64}
"""

from __future__ import annotations

import base64
import os
from typing import Optional

from cryptography.hazmat.primitives.ciphers.aead import AESGCM

from .key_management import KeyManager, get_key_manager

ENVELOPE_PREFIX = 'enc:'
NONCE_LENGTH_BYTES = 12  # 96-bit standard nonce for AES-GCM


class EncryptionError(Exception):
    """Raised when encryption cannot be safely completed."""


def encrypt_value(
    plaintext: Optional[str],
    *,
    associated_data: Optional[str] = None,
    key_manager: Optional[KeyManager] = None,
) -> Optional[str]:
    """
    Encrypt plaintext string using AES-256-GCM with a random 96-bit nonce and active key version.
    Empty/None values return None without producing ciphertext.
    """
    if plaintext is None or plaintext == '':
        return None

    if not isinstance(plaintext, str):
        raise EncryptionError("Plaintext input must be a string.")

    km = key_manager or get_key_manager()
    key_record = km.get_active_key()

    nonce = os.urandom(NONCE_LENGTH_BYTES)
    aesgcm = AESGCM(key_record.key_bytes)
    aad_bytes = associated_data.encode('utf-8') if associated_data else None

    try:
        ciphertext = aesgcm.encrypt(nonce, plaintext.encode('utf-8'), aad_bytes)
    except Exception as exc:
        raise EncryptionError("AES-256-GCM encryption failed.") from exc

    nonce_b64 = base64.urlsafe_b64encode(nonce).decode('ascii')
    ct_b64 = base64.urlsafe_b64encode(ciphertext).decode('ascii')
    return f"{ENVELOPE_PREFIX}v{key_record.version}:{nonce_b64}:{ct_b64}"


def encrypt_for_field(
    plaintext: Optional[str],
    *,
    model_name: str,
    field_name: str,
    context_id: Optional[str] = None,
    key_manager: Optional[KeyManager] = None,
) -> Optional[str]:
    """Encrypt a field value bound via AAD to its intended model and field context."""
    aad = f"{model_name}:{field_name}:{context_id or '*'}"
    return encrypt_value(plaintext, associated_data=aad, key_manager=key_manager)
