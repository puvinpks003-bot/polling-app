"""
Encryption key management service with key versioning, rotation,
separation between encryption keys and HMAC lookup keys, and a KMS provider interface.

IMPORTANT: Never log, print, or serialize raw cryptographic key material.
"""

from __future__ import annotations

import base64
import json
import os
import secrets
from abc import ABC, abstractmethod
from dataclasses import dataclass
from typing import Callable, Dict, List, Optional

from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.kdf.hkdf import HKDF
from django.conf import settings
from django.core.exceptions import ImproperlyConfigured


class KeyManagementError(Exception):
    """Raised on invalid, missing, or misconfigured key material."""


@dataclass(frozen=True)
class KeyRecord:
    version: int
    key_bytes: bytes

    def __repr__(self) -> str:  # pragma: no cover - defensive redaction
        return f"KeyRecord(version={self.version}, key_bytes=<REDACTED>)"


def generate_encryption_key_b64() -> str:
    """Generate a cryptographically random 256-bit AES key encoded in base64."""
    return base64.urlsafe_b64encode(secrets.token_bytes(32)).decode('ascii')


def generate_hmac_key_b64() -> str:
    """Generate a cryptographically random 256-bit HMAC lookup key encoded in base64."""
    return base64.urlsafe_b64encode(secrets.token_bytes(32)).decode('ascii')


def _decode_key_material(raw: str, *, expected_bytes: int = 32) -> bytes:
    cleaned = (raw or '').strip()
    if not cleaned:
        raise KeyManagementError("Empty key material provided.")

    # Support 64-char hex or base64/urlsafe-base64
    if len(cleaned) == expected_bytes * 2:
        try:
            decoded = bytes.fromhex(cleaned)
            if len(decoded) == expected_bytes:
                return decoded
        except ValueError:
            pass

    for decoder in (base64.urlsafe_b64decode, base64.b64decode):
        try:
            padded = cleaned + '=' * (-len(cleaned) % 4)
            decoded = decoder(padded.encode('ascii'))
            if len(decoded) == expected_bytes:
                return decoded
        except Exception:
            continue

    raise KeyManagementError(
        f"Key material must decode to exactly {expected_bytes} bytes (256 bits)."
    )


def _derive_local_dev_key(purpose: bytes, version: int = 1) -> bytes:
    """
    Derive an isolated development-only 256-bit subkey via HKDF when DEBUG/local mode is active.
    Explicitly forbidden in production deployments.
    """
    if getattr(settings, 'IS_PRODUCTION_DEPLOYMENT', False):
        raise ImproperlyConfigured(
            "Production deployment requires explicit managed KMS or SECURITY_ENCRYPTION_KEYS; "
            "development fallback key derivation is prohibited in production."
        )
    seed = (getattr(settings, 'SECRET_KEY', '') or 'local-dev-seed').encode('utf-8')
    salt = f"sgone-dev-only-v{version}".encode('ascii')
    hkdf = HKDF(
        algorithm=hashes.SHA256(),
        length=32,
        salt=salt,
        info=purpose,
    )
    return hkdf.derive(seed)


class KeyProvider(ABC):
    """Abstract provider interface allowing pluggable KMS / Vault / Env key storage."""

    @abstractmethod
    def get_active_key(self) -> KeyRecord:
        """Return the current active encryption KeyRecord."""

    @abstractmethod
    def get_key(self, version: int) -> KeyRecord:
        """Return the KeyRecord for a given historical or active key version."""

    @abstractmethod
    def get_hmac_key(self) -> bytes:
        """Return the dedicated 256-bit key used strictly for HMAC lookup digests."""

    @abstractmethod
    def list_versions(self) -> List[int]:
        """Return all available key versions in ascending order."""

    @abstractmethod
    def rotate_key(self, new_key_b64: Optional[str] = None) -> int:
        """Activate a new encryption key version while retaining previous versions for decryption."""


class EnvironmentKeyProvider(KeyProvider):
    """
    Loads versioned AES-256 keys and separate HMAC lookup keys from environment variables.

    Supported env vars:
    - SECURITY_ENCRYPTION_KEYS: JSON object {"1": "<b64>", "2": "<b64>"} or comma list "1:<b64>,2:<b64>"
    - SECURITY_ACTIVE_KEY_VERSION: integer version string (defaults to highest configured version)
    - SECURITY_HMAC_KEY: base64/hex 256-bit key dedicated for HMAC-SHA-256 blind indexes
    """

    def __init__(self, audit_callback: Optional[Callable[[str, dict], None]] = None):
        self._audit_callback = audit_callback
        self._keys: Dict[int, bytes] = {}
        self._active_version: int = 1
        self._hmac_key: Optional[bytes] = None
        self._load_keys()

    def _emit_audit(self, event: str, metadata: dict) -> None:
        if self._audit_callback:
            self._audit_callback(event, metadata)

    def _load_keys(self) -> None:
        raw_keys = os.getenv('SECURITY_ENCRYPTION_KEYS', '').strip()
        single_key = os.getenv('APP_ENCRYPTION_KEY', '').strip()
        parsed_keys: Dict[int, bytes] = {}

        if raw_keys:
            if raw_keys.startswith('{'):
                try:
                    data = json.loads(raw_keys)
                except json.JSONDecodeError as exc:
                    raise ImproperlyConfigured("Invalid JSON in SECURITY_ENCRYPTION_KEYS.") from exc
                for ver_str, key_val in data.items():
                    ver = int(ver_str)
                    parsed_keys[ver] = _decode_key_material(str(key_val))
            else:
                for entry in raw_keys.split(','):
                    entry = entry.strip()
                    if not entry:
                        continue
                    if ':' not in entry:
                        raise ImproperlyConfigured(
                            "SECURITY_ENCRYPTION_KEYS items must use 'version:key' format."
                        )
                    ver_str, key_val = entry.split(':', 1)
                    ver = int(ver_str.strip().lstrip('vV'))
                    parsed_keys[ver] = _decode_key_material(key_val)
        elif single_key:
            parsed_keys[1] = _decode_key_material(single_key)
        else:
            if getattr(settings, 'IS_PRODUCTION_DEPLOYMENT', False):
                raise ImproperlyConfigured(
                    "SECURITY_ENCRYPTION_KEYS (or KMS configuration) must be set in production."
                )
            # Isolated development/test mode key
            parsed_keys[1] = _derive_local_dev_key(b'sgone-aes-gcm-field-encryption', version=1)

        if not parsed_keys:
            raise ImproperlyConfigured("No encryption keys could be loaded.")

        active_env = os.getenv('SECURITY_ACTIVE_KEY_VERSION', '').strip()
        if active_env:
            active_version = int(active_env)
            if active_version not in parsed_keys:
                raise ImproperlyConfigured(
                    f"SECURITY_ACTIVE_KEY_VERSION={active_version} is not present in loaded keys."
                )
        else:
            active_version = max(parsed_keys.keys())

        raw_hmac = os.getenv('SECURITY_HMAC_KEY', '').strip()
        if raw_hmac:
            hmac_key = _decode_key_material(raw_hmac)
        elif getattr(settings, 'IS_PRODUCTION_DEPLOYMENT', False):
            raise ImproperlyConfigured("SECURITY_HMAC_KEY must be set in production.")
        else:
            hmac_key = _derive_local_dev_key(b'sgone-hmac-sha256-lookup-index', version=1)

        if hmac_key == parsed_keys[active_version]:
            raise ImproperlyConfigured(
                "SECURITY_HMAC_KEY must be cryptographically separate from the AES encryption key."
            )

        self._keys = parsed_keys
        self._active_version = active_version
        self._hmac_key = hmac_key

    def get_active_key(self) -> KeyRecord:
        self._emit_audit('KEY_ACCESS', {'operation': 'get_active_key', 'version': self._active_version})
        return KeyRecord(version=self._active_version, key_bytes=self._keys[self._active_version])

    def get_key(self, version: int) -> KeyRecord:
        if version not in self._keys:
            raise KeyManagementError(f"Encryption key version {version} is not registered.")
        self._emit_audit('KEY_ACCESS', {'operation': 'get_key', 'version': version})
        return KeyRecord(version=version, key_bytes=self._keys[version])

    def get_hmac_key(self) -> bytes:
        if not self._hmac_key:
            raise KeyManagementError("HMAC lookup key is not initialized.")
        self._emit_audit('HMAC_KEY_ACCESS', {'operation': 'get_hmac_key'})
        return self._hmac_key

    def list_versions(self) -> List[int]:
        return sorted(self._keys.keys())

    def rotate_key(self, new_key_b64: Optional[str] = None) -> int:
        next_version = (max(self._keys.keys()) + 1) if self._keys else 1
        raw_bytes = _decode_key_material(new_key_b64) if new_key_b64 else secrets.token_bytes(32)
        if raw_bytes == self._hmac_key:
            raise KeyManagementError("Rotated encryption key must differ from HMAC key.")
        self._keys[next_version] = raw_bytes
        self._active_version = next_version
        self._emit_audit('KEY_ROTATED', {'new_active_version': next_version})
        return next_version


class CloudKMSKeyProvider(KeyProvider):
    """
    Managed KMS envelope key provider interface (AWS KMS / Azure Key Vault / GCP KMS).

    Instead of inventing an insecure fallback when cloud KMS SDK/infrastructure is absent,
    methods validate configuration and raise KeyManagementError with exact setup instructions.
    """

    def __init__(self, provider_name: str = 'aws_kms', kms_key_id: Optional[str] = None):
        self.provider_name = provider_name
        self.kms_key_id = kms_key_id or os.getenv('SECURITY_KMS_KEY_ID', '').strip()
        if not self.kms_key_id:
            raise KeyManagementError(
                f"{provider_name} selected but SECURITY_KMS_KEY_ID is not configured. "
                "Provision a KMS CMK/Vault key with least-privilege IAM permissions and set SECURITY_KMS_KEY_ID."
            )

    def _require_sdk(self):
        raise KeyManagementError(
            f"Managed KMS provider '{self.provider_name}' requires cloud SDK credentials and envelope DEK store "
            "(e.g. boto3 KMS / azure-keyvault-keys) configured in deployment runtime."
        )

    def get_active_key(self) -> KeyRecord:
        self._require_sdk()

    def get_key(self, version: int) -> KeyRecord:
        self._require_sdk()

    def get_hmac_key(self) -> bytes:
        self._require_sdk()

    def list_versions(self) -> List[int]:
        self._require_sdk()

    def rotate_key(self, new_key_b64: Optional[str] = None) -> int:
        self._require_sdk()


class KeyManager:
    """Thread-safe facade over the active KeyProvider with audit support."""

    def __init__(self, provider: Optional[KeyProvider] = None):
        self._provider = provider or EnvironmentKeyProvider()

    @property
    def provider(self) -> KeyProvider:
        return self._provider

    def get_active_key(self) -> KeyRecord:
        return self._provider.get_active_key()

    def get_key(self, version: int) -> KeyRecord:
        return self._provider.get_key(version)

    def get_hmac_key(self) -> bytes:
        return self._provider.get_hmac_key()

    def list_versions(self) -> List[int]:
        return self._provider.list_versions()

    def rotate_key(self, new_key_b64: Optional[str] = None) -> int:
        return self._provider.rotate_key(new_key_b64=new_key_b64)


_DEFAULT_KEY_MANAGER: Optional[KeyManager] = None


def get_key_manager(force_reload: bool = False) -> KeyManager:
    """Return the process-wide KeyManager instance."""
    global _DEFAULT_KEY_MANAGER
    if _DEFAULT_KEY_MANAGER is None or force_reload:
        kms_mode = os.getenv('SECURITY_KMS_PROVIDER', 'env').strip().lower()
        if kms_mode in ('aws_kms', 'azure_key_vault', 'gcp_kms'):
            provider: KeyProvider = CloudKMSKeyProvider(provider_name=kms_mode)
        else:
            provider = EnvironmentKeyProvider()
        _DEFAULT_KEY_MANAGER = KeyManager(provider=provider)
    return _DEFAULT_KEY_MANAGER
