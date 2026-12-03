"""
Brute-force lockout, IP extraction with trusted proxy handling,
and DRF API throttling classes.
"""

from __future__ import annotations

import ipaddress
from typing import Optional

from django.conf import settings
from django.core.cache import cache
from rest_framework.throttling import SimpleRateThrottle


def get_client_ip(request) -> str:
    """
    Extract client IP safely. Only trusts X-Forwarded-For up to configured proxy depth
    (`TRUSTED_PROXY_COUNT`) rather than blindly taking spoofable first XFF values.
    """
    remote_addr = (request.META.get('REMOTE_ADDR') or '').strip()
    trusted_proxies = int(getattr(settings, 'TRUSTED_PROXY_COUNT', 0) or 0)
    xff = request.META.get('HTTP_X_FORWARDED_FOR', '')

    if trusted_proxies > 0 and xff:
        parts = [p.strip() for p in xff.split(',') if p.strip()]
        if parts:
            idx = max(0, len(parts) - trusted_proxies)
            candidate = parts[idx]
            try:
                ipaddress.ip_address(candidate)
                return candidate
            except ValueError:
                pass

    try:
        if remote_addr:
            ipaddress.ip_address(remote_addr)
            return remote_addr
    except ValueError:
        pass
    return '0.0.0.0'


def get_user_agent_summary(request) -> str:
    """Return truncated non-sensitive User-Agent string (max 255 chars)."""
    ua = (request.META.get('HTTP_USER_AGENT') or '').strip()
    return ua[:255]


def _lock_key(scope: str, identifier: str) -> str:
    safe_id = ''.join(ch for ch in str(identifier).lower() if ch.isalnum() or ch in '._:-')[:96]
    return f"sec:bf:{scope}:{safe_id or 'anon'}"


def is_locked_out(scope: str, identifier: str) -> tuple[bool, int]:
    """Return (locked, remaining_seconds) for a given scope/identifier."""
    lock_ttl = cache.get(f"{_lock_key(scope, identifier)}:lock")
    if lock_ttl:
        return True, int(lock_ttl)
    return False, 0


def record_failed_attempt(
    scope: str,
    identifier: str,
    *,
    max_attempts: int = 5,
    window_seconds: int = 900,
    lockout_seconds: int = 900,
) -> tuple[int, bool]:
    """
    Increment failed login/OTP attempt counter and activate temporary lockout on threshold breach.
    Returns (attempt_count, newly_locked_out).
    """
    key = _lock_key(scope, identifier)
    count = int(cache.get(key) or 0) + 1
    cache.set(key, count, timeout=window_seconds)
    newly_locked = False
    if count >= max_attempts:
        cache.set(f"{key}:lock", lockout_seconds, timeout=lockout_seconds)
        newly_locked = True
    return count, newly_locked


def clear_failed_attempts(scope: str, identifier: str) -> None:
    key = _lock_key(scope, identifier)
    cache.delete(key)
    cache.delete(f"{key}:lock")


class IPScopedThrottle(SimpleRateThrottle):
    scope = 'ip_default'

    def get_cache_key(self, request, view):
        return self.cache_format % {
            'scope': self.scope,
            'ident': get_client_ip(request),
        }


class LoginAttemptThrottle(IPScopedThrottle):
    scope = 'login_attempt'


class OTPVerifyThrottle(IPScopedThrottle):
    scope = 'otp_verify'


class SensitiveExportThrottle(SimpleRateThrottle):
    scope = 'sensitive_export'

    def get_cache_key(self, request, view):
        user = getattr(request, 'user', None)
        if user and getattr(user, 'is_authenticated', False):
            ident = f"{getattr(user, 'role', 'u')}:{getattr(user, 'id', '0')}"
        else:
            ident = get_client_ip(request)
        return self.cache_format % {'scope': self.scope, 'ident': ident}


class AuthenticatedUserRateThrottle(SimpleRateThrottle):
    scope = 'user_api'

    def get_cache_key(self, request, view):
        user = getattr(request, 'user', None)
        if not user or not getattr(user, 'is_authenticated', False):
            return None
        ident = f"{getattr(user, 'role', 'u')}:{getattr(user, 'id', '0')}"
        return self.cache_format % {'scope': self.scope, 'ident': ident}
