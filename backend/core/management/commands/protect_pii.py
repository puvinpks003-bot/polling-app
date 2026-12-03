"""
Safely encrypt existing Employee & AdminUser PII in small batches, support key rotation
re-encryption, and verify ciphertext integrity without deleting or exposing plaintext data.
"""

from __future__ import annotations

from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from core.models import AdminUser, AuditLog, Employee
from security.decryption import DecryptionError
from security.field_protection import (
    protect_admin_record,
    protect_employee_record,
    resolve_admin_phone,
    resolve_employee_email,
    resolve_employee_mobile,
    verify_lookup_hmac,
)
from security.key_management import get_key_manager


class Command(BaseCommand):
    help = 'Encrypt, re-encrypt (key rotation), and verify Employee & AdminUser PII fields in batches.'

    def add_arguments(self, parser):
        parser.add_argument('--batch-size', type=int, default=100, help='Records per batch transaction.')
        parser.add_argument(
            '--reencrypt',
            action='store_true',
            help='Force re-encryption of already encrypted rows using the active key version.',
        )
        parser.add_argument(
            '--verify',
            action='store_true',
            help='Verify decrypted ciphertexts and HMAC lookup digests match stored values.',
        )

    def handle(self, *args, **options):
        batch_size = max(1, options['batch_size'])
        reencrypt = bool(options['reencrypt'])
        verify_only = bool(options['verify'])
        km = get_key_manager()
        active_ver = km.get_active_key().version

        if verify_only:
            self._verify_all(km)
            return

        emp_updated = 0
        emp_ids = list(Employee.objects.order_by('id').values_list('id', flat=True))
        for start in range(0, len(emp_ids), batch_size):
            chunk_ids = emp_ids[start:start + batch_size]
            with transaction.atomic():
                for emp in Employee.objects.filter(id__in=chunk_ids).order_by('id'):
                    if protect_employee_record(emp, key_manager=km, reencrypt=reencrypt):
                        emp.save(
                            update_fields=[
                                'mobile_encrypted',
                                'mobile_hmac',
                                'email_encrypted',
                                'email_hmac',
                                'encryption_key_version',
                                'updated_at',
                            ]
                        )
                        emp_updated += 1

        admin_updated = 0
        admin_ids = list(AdminUser.objects.order_by('id').values_list('id', flat=True))
        for start in range(0, len(admin_ids), batch_size):
            chunk_ids = admin_ids[start:start + batch_size]
            with transaction.atomic():
                for admin in AdminUser.objects.filter(id__in=chunk_ids).order_by('id'):
                    if protect_admin_record(admin, key_manager=km, reencrypt=reencrypt):
                        admin.save(
                            update_fields=[
                                'phone_encrypted',
                                'phone_hmac',
                                'encryption_key_version',
                                'updated_at',
                            ]
                        )
                        admin_updated += 1

        AuditLog.objects.create(
            action='PII_KEY_ROTATION_REENCRYPT' if reencrypt else 'PII_BACKFILL_ENCRYPT',
            user_type='system',
            actor_name='manage.py:protect_pii',
            target_model='Employee,AdminUser',
            details={
                'active_key_version': active_ver,
                'employees_updated': emp_updated,
                'admins_updated': admin_updated,
                'batch_size': batch_size,
            },
        )
        self.stdout.write(
            self.style.SUCCESS(
                f"PII protection complete (key v{active_ver}): "
                f"{emp_updated} employee(s), {admin_updated} admin(s) updated."
            )
        )

    def _verify_all(self, km):
        failures = 0
        checked_emp = 0
        for emp in Employee.objects.order_by('id').iterator(chunk_size=100):
            checked_emp += 1
            try:
                dec_mobile = resolve_employee_mobile(emp, key_manager=km)
                if not dec_mobile or not verify_lookup_hmac(
                    dec_mobile, emp.mobile_hmac, domain='employee.mobile', key_manager=km
                ):
                    failures += 1
                if emp.email:
                    dec_email = resolve_employee_email(emp, key_manager=km)
                    if not dec_email or not verify_lookup_hmac(
                        dec_email, emp.email_hmac, domain='employee.email', key_manager=km
                    ):
                        failures += 1
            except DecryptionError:
                failures += 1

        checked_admin = 0
        for admin in AdminUser.objects.order_by('id').iterator(chunk_size=100):
            checked_admin += 1
            if admin.phone_number:
                try:
                    dec_phone = resolve_admin_phone(admin, key_manager=km)
                    if not dec_phone or not verify_lookup_hmac(
                        dec_phone, admin.phone_hmac, domain='admin.phone', key_manager=km
                    ):
                        failures += 1
                except DecryptionError:
                    failures += 1

        if failures > 0:
            raise CommandError(f"PII verification failed on {failures} record(s).")

        self.stdout.write(
            self.style.SUCCESS(
                f"Verified encrypted PII integrity on {checked_emp} employee(s) and {checked_admin} admin(s)."
            )
        )
