"""
RFC 6238 / RFC 4226 TOTP Multi-Factor Authentication helpers for Administrator accounts.
Stores secrets encrypted via backend/security AES-256-GCM; uses constant-time comparison.
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import secrets
import struct
import time
from typing import Optional
from urllib.parse import quote


def generate_totp_secret(num_bytes: int = 20) -> str:
    """Generate a base32-encoded 160-bit cryptographically random TOTP shared secret."""
    raw = secrets.token_bytes(num_bytes)
    return base64.b32encode(raw).decode('ascii').rstrip('=')


def build_totp_uri(secret: str, account_name: str, issuer: str = 'SG ONE') -> str:
    """Return an otpauth:// URI compatible with Google Authenticator / Microsoft Authenticator / 1Password."""
    label = quote(f"{issuer}:{account_name}")
    iss = quote(issuer)
    return f"otpauth://totp/{label}?secret={secret}&issuer={iss}&algorithm=SHA1&digits=6&period=30"


def _hotp_at(secret: str, counter: int, digits: int = 6) -> str:
    padded = secret.strip().upper()
    padded += '=' * (-len(padded) % 8)
    key = base64.b32decode(padded, casefold=True)
    msg = struct.pack('>Q', counter)
    digest = hmac.new(key, msg, hashlib.sha1).digest()
    offset = digest[-1] & 0x0F
    code_int = struct.unpack('>I', digest[offset:offset + 4])[0] & 0x7FFFFFFF
    return str(code_int % (10 ** digits)).zfill(digits)


def current_totp_code(secret: str, *, timestamp: Optional[int] = None, interval: int = 30) -> str:
    """Compute the 6-digit TOTP code for the given Unix timestamp (defaults to now)."""
    ts = int(time.time()) if timestamp is None else int(timestamp)
    return _hotp_at(secret, ts // interval)


def verify_totp_code(
    secret: str,
    code: str,
    *,
    last_verified_step: Optional[int] = None,
    window: int = 1,
    interval: int = 30,
    timestamp: Optional[int] = None,
) -> Optional[int]:
    """
    Verify a 6-digit TOTP code with replay protection and constant-time comparison.
    Returns the matched integer time-step if valid (and newer than `last_verified_step`), else None.
    """
    if not secret or not code:
        return None
    cleaned = ''.join(ch for ch in str(code).strip() if ch.isdigit())
    if len(cleaned) != 6:
        return None

    ts = int(time.time()) if timestamp is None else int(timestamp)
    current_step = ts // interval

    for offset in range(-window, window + 1):
        step = current_step + offset
        if step < 0:
            continue
        if last_verified_step is not None and step <= last_verified_step:
            continue
        expected = _hotp_at(secret, step)
        if hmac.compare_digest(cleaned, expected):
            return step

    return None
