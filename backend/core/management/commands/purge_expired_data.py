"""
Data retention & purge management command (Phase 8G).

Removes expired OTP challenges, old revoked/expired UserSessions, and
optionally aged read Notifications while preserving AuditLog integrity
(only deleting aged non-critical logs beyond AUDIT_LOG_RETENTION_DAYS when
explicitly requested with --purge-audit-logs).
"""

from datetime import timedelta
from django.core.management.base import BaseCommand
from django.db.models import Q
from django.utils import timezone

from core.models import AuditLog, Notification, OTPVerification, UserSession
from security.audit import record_security_event


class Command(BaseCommand):
    help = 'Purge expired OTP records, stale sessions, and aged notifications under configured retention rules.'

    def add_arguments(self, parser):
        parser.add_argument(
            '--otp-hours',
            type=int,
            default=24,
            help='Delete OTPVerification rows older than N hours (default: 24).',
        )
        parser.add_argument(
            '--session-days',
            type=int,
            default=30,
            help='Delete expired or revoked UserSession rows older than N days (default: 30).',
        )
        parser.add_argument(
            '--notification-days',
            type=int,
            default=90,
            help='Delete read notifications older than N days (default: 90).',
        )
        parser.add_argument(
            '--purge-audit-days',
            type=int,
            default=0,
            help='If > 0, purge non-critical AuditLog entries older than N days (recommended >= 365).',
        )
        parser.add_argument(
            '--dry-run',
            action='store_true',
            help='Show counts that would be removed without deleting rows.',
        )

    def handle(self, *args, **options):
        now = timezone.now()
        dry_run = options['dry_run']

        otp_cutoff = now - timedelta(hours=max(1, options['otp_hours']))
        session_cutoff = now - timedelta(days=max(1, options['session_days']))
        notif_cutoff = now - timedelta(days=max(1, options['notification_days']))

        otp_qs = OTPVerification.objects.filter(Q(expires_at__lt=otp_cutoff) | Q(created_at__lt=otp_cutoff))
        session_qs = UserSession.objects.filter(
            Q(is_revoked=True, revoked_at__lt=session_cutoff) | Q(expires_at__lt=session_cutoff)
        )
        notif_qs = Notification.objects.filter(is_read=True, created_at__lt=notif_cutoff)

        audit_qs = AuditLog.objects.none()
        purge_audit_days = options['purge_audit_days']
        if purge_audit_days > 0:
            audit_cutoff = now - timedelta(days=purge_audit_days)
            audit_qs = AuditLog.objects.filter(timestamp__lt=audit_cutoff).exclude(
                status__in=['failed', 'blocked']
            )

        counts = {
            'expired_otps': otp_qs.count(),
            'stale_sessions': session_qs.count(),
            'read_notifications': notif_qs.count(),
            'aged_audit_logs': audit_qs.count(),
        }

        if dry_run:
            self.stdout.write(self.style.WARNING(f'[DRY-RUN] Would delete: {counts}'))
            return

        otp_qs.delete()
        session_qs.delete()
        notif_qs.delete()
        if purge_audit_days > 0:
            audit_qs.delete()

        record_security_event(
            action='DATA_RETENTION_PURGE',
            user_type='system',
            actor_name='purge_expired_data',
            target_model='RetentionPolicy',
            details=counts,
        )
        self.stdout.write(self.style.SUCCESS(f'Retention purge completed: {counts}'))
