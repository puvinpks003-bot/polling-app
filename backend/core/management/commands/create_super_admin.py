"""
Secure CLI management command to create a Super Admin account.

Usage:
  python manage.py create_super_admin \
    --username sysadmin \
    --email sysadmin@company.com \
    --full-name "System Owner" \
    --mobile "+919876543210"
(Prompts securely for password if omitted so credentials are not exposed in shell history.)
"""

import getpass
import re
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.management.base import BaseCommand, CommandError
from django.db.models import Q

from core.auth import normalize_mobile
from core.models import AdminUser
from security.audit import record_security_event
from security.field_protection import compute_lookup_hmac, mask_mobile


class Command(BaseCommand):
    help = 'Create a new Super Admin user with Argon2id password hashing and encrypted contact details.'

    def add_arguments(self, parser):
        parser.add_argument('--username', type=str, help='Unique login username')
        parser.add_argument('--email', type=str, help='Unique email address')
        parser.add_argument('--full-name', type=str, default='Super Administrator', help='Display full name')
        parser.add_argument('--mobile', type=str, default='', help='10-digit or +91 mobile number')
        parser.add_argument('--designation', type=str, default='Super Administrator', help='Department / designation')
        parser.add_argument('--password', type=str, default='', help='Strong password (optional; prompts securely if omitted)')

    def handle(self, *args, **options):
        username = (options.get('username') or '').strip()
        if not username:
            username = input('Super Admin username: ').strip()
        if not username or not re.match(r'^[a-zA-Z0-9_.-]{3,50}$', username):
            raise CommandError('Username must be 3-50 characters (letters, digits, _, ., -).')

        if AdminUser.objects.filter(username__iexact=username).exists():
            raise CommandError(f"Administrator username '{username}' already exists.")

        email = (options.get('email') or '').strip().lower()
        if not email:
            email = input('Super Admin email: ').strip().lower()
        if not email or '@' not in email:
            raise CommandError('A valid email address is required.')
        if AdminUser.objects.filter(email__iexact=email).exists():
            raise CommandError(f"Email '{email}' is already registered.")

        mobile_raw = (options.get('mobile') or '').strip()
        norm_mobile = None
        if mobile_raw:
            norm_mobile = normalize_mobile(mobile_raw)
            digits = re.sub(r'\D', '', norm_mobile or '')
            if len(digits) < 10:
                raise CommandError('Mobile number must contain at least 10 digits.')
            phone_hmac = compute_lookup_hmac(norm_mobile, domain='admin.phone')
            q_phone = Q(phone_number=norm_mobile)
            if phone_hmac:
                q_phone |= Q(phone_hmac=phone_hmac)
            if AdminUser.objects.filter(q_phone).exists():
                raise CommandError('An administrator with that mobile number already exists.')

        password = options.get('password') or ''
        if not password:
            pw1 = getpass.getpass('Password (hidden): ')
            pw2 = getpass.getpass('Confirm Password (hidden): ')
            if pw1 != pw2:
                raise CommandError('Passwords do not match.')
            password = pw1

        try:
            validate_password(password)
        except DjangoValidationError as exc:
            raise CommandError(' '.join(exc.messages)) from exc

        full_name = (options.get('full_name') or 'Super Administrator').strip()
        designation = (options.get('designation') or 'Super Administrator').strip()

        admin = AdminUser(
            username=username,
            email=email,
            first_name=full_name,
            phone_number=norm_mobile,
            department=designation,
            is_staff=True,
            is_superuser=True,
            is_super_admin=True,
            admin_role='super_admin',
            is_active=True,
        )
        admin.set_password(password)
        admin.save()

        record_security_event(
            action='CLI_CREATE_SUPER_ADMIN',
            user_type='system',
            actor_name='create_super_admin',
            target_model='AdminUser',
            target_id=str(admin.id),
            status_flag='success',
            details={
                'username': admin.username,
                'admin_role': 'super_admin',
                'mobile_masked': mask_mobile(norm_mobile) if norm_mobile else '',
            },
            alert_severity='high',
            alert_title=f'New Super Admin provisioned via CLI: {admin.username}',
        )

        self.stdout.write(
            self.style.SUCCESS(
                f"Super Admin '{admin.username}' created successfully (role=super_admin)."
            )
        )
