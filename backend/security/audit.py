"""
Centralized Security Event Auditing, PII Scrubbing, and Tamper-Evident Hash Chaining.

CRITICAL:
- Never records plaintext passwords, OTP codes, session tokens, encryption keys, or ballot choices.
- Links each AuditLog row via an HMAC-SHA-256 chain signature (`record_hash` over `previous_hash` + fields)
  using a dedicated security HMAC key so post-hoc DB row modification/deletion is detectable.
"""

from __future__ import annotations

import hashlib
import hmac
import json
from typing import Any, Dict, Optional

from django.db import transaction

from .key_management import get_key_manager
from .rate_limit import get_client_ip, get_user_agent_summary

SENSITIVE_DETAIL_KEYS = frozenset({
    'password',
    'otp',
    'dev_otp',
    'otp_hash',
    'token',
    'access',
    'refresh',
    'secret',
    'mfa_secret',
    'key',
    'encryption_key',
    'authorization',
    'cookie',
    'mobile',
    'mobile_number',
    'phone',
    'phone_number',
    'email',
})


def sanitize_audit_details(details: Optional[Dict[str, Any]]) -> Dict[str, Any]:
    """Recursively redact sensitive keys before persisting JSON details in AuditLog."""
    if not isinstance(details, dict):
        return {}
    cleaned: Dict[str, Any] = {}
    for k, v in details.items():
        key_lower = str(k).strip().lower()
        if any(tok in key_lower for tok in SENSITIVE_DETAIL_KEYS):
            cleaned[k] = '[REDACTED]'
        elif isinstance(v, dict):
            cleaned[k] = sanitize_audit_details(v)
        elif isinstance(v, list):
            cleaned[k] = [sanitize_audit_details(item) if isinstance(item, dict) else item for item in v]
        else:
            cleaned[k] = v
    return cleaned


def compute_audit_record_hash(
    *,
    previous_hash: str,
    action: str,
    user_type: str,
    actor_id: str,
    actor_name: str,
    target_model: str,
    target_id: str,
    status_flag: str,
    details: Dict[str, Any],
) -> str:
    km = get_key_manager()
    hmac_key = km.get_hmac_key()
    payload = json.dumps(
        {
            'prev': previous_hash or 'GENESIS',
            'action': action,
            'user_type': user_type,
            'actor_id': actor_id or '',
            'actor_name': actor_name or '',
            'target_model': target_model or '',
            'target_id': target_id or '',
            'status': status_flag or 'success',
            'details': details or {},
        },
        sort_keys=True,
        separators=(',', ':'),
        default=str,
    ).encode('utf-8')
    return hmac.new(hmac_key, b'audit.chain:' + payload, hashlib.sha256).hexdigest()


def record_security_event(
    *,
    action: str,
    user_type: str = 'system',
    actor_id: str = '',
    actor_name: str = '',
    target_model: str = '',
    target_id: str = '',
    status_flag: str = 'success',
    details: Optional[Dict[str, Any]] = None,
    request=None,
    alert_severity: Optional[str] = None,
    alert_title: Optional[str] = None,
):
    """
    Persist a redacted, HMAC-chained AuditLog entry and optionally create a SecurityAlert.
    """
    from core.models import AuditLog, SecurityAlert

    clean_details = sanitize_audit_details(details)
    ip_addr = get_client_ip(request) if request is not None else None
    ua = get_user_agent_summary(request) if request is not None else ''

    with transaction.atomic():
        last_entry = AuditLog.objects.order_by('-id').values('record_hash').first()
        prev_hash = (last_entry['record_hash'] if last_entry and last_entry.get('record_hash') else 'GENESIS')
        rec_hash = compute_audit_record_hash(
            previous_hash=prev_hash,
            action=action,
            user_type=user_type,
            actor_id=str(actor_id or ''),
            actor_name=str(actor_name or ''),
            target_model=target_model,
            target_id=str(target_id or ''),
            status_flag=status_flag,
            details=clean_details,
        )
        entry = AuditLog.objects.create(
            action=action,
            user_type=user_type,
            actor_id=str(actor_id or '')[:50],
            actor_name=str(actor_name or '')[:150],
            target_model=target_model[:100],
            target_id=str(target_id or '')[:50],
            status=status_flag,
            details=clean_details,
            ip_address=ip_addr,
            device_info=ua,
            previous_hash=prev_hash,
            record_hash=rec_hash,
        )

        if alert_severity:
            SecurityAlert.objects.create(
                severity=alert_severity,
                event_type=action,
                title=alert_title or f"Security Alert: {action}",
                actor_id=str(actor_id or '')[:50],
                ip_address=ip_addr,
                details=clean_details,
            )

    return entry


def verify_audit_log_chain() -> tuple[bool, int, Optional[int]]:
    """
    Verify integrity of HMAC-chained AuditLog rows in chronological order.
    Rows created prior to Phase 7 migration (`record_hash == ''`) are skipped until first chained row.
    Returns (is_valid, verified_count, first_broken_id).
    """
    from core.models import AuditLog

    verified = 0
    expected_prev: Optional[str] = None
    for row in AuditLog.objects.order_by('id').iterator(chunk_size=200):
        if not row.record_hash:
            continue
        if expected_prev is None:
            expected_prev = row.previous_hash or 'GENESIS'
        elif row.previous_hash != expected_prev:
            return False, verified, row.id

        recomputed = compute_audit_record_hash(
            previous_hash=row.previous_hash or 'GENESIS',
            action=row.action,
            user_type=row.user_type,
            actor_id=row.actor_id,
            actor_name=row.actor_name,
            target_model=row.target_model,
            target_id=row.target_id,
            status_flag=getattr(row, 'status', 'success'),
            details=row.details or {},
        )
        if not hmac.compare_digest(recomputed, row.record_hash):
            return False, verified, row.id

        expected_prev = row.record_hash
        verified += 1

    return True, verified, None
