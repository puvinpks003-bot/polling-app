import os
from io import StringIO
from unittest.mock import patch

from django.core.exceptions import ImproperlyConfigured
from django.core.management import call_command
from django.core.management.base import CommandError
from django.test import TestCase, override_settings

from core.models import AdminUser, Department, Employee
from security import (
    CloudKMSKeyProvider,
    DecryptionError,
    EnvironmentKeyProvider,
    KeyManagementError,
    KeyManager,
    compute_lookup_hmac,
    decrypt_for_field,
    decrypt_value,
    encrypt_for_field,
    encrypt_value,
    generate_encryption_key_b64,
    generate_hmac_key_b64,
    mask_email,
    mask_mobile,
    verify_lookup_hmac,
)


class Phase2EncryptionAndKeyManagementTests(TestCase):

    def setUp(self):
        self.key_v1 = generate_encryption_key_b64()
        self.key_v2 = generate_encryption_key_b64()
        self.hmac_key = generate_hmac_key_b64()
        self.env = {
            'SECURITY_ENCRYPTION_KEYS': f'1:{self.key_v1}',
            'SECURITY_ACTIVE_KEY_VERSION': '1',
            'SECURITY_HMAC_KEY': self.hmac_key,
        }

    def test_aes_256_gcm_random_nonces_and_tamper_detection(self):
        with patch.dict(os.environ, self.env, clear=False):
            km = KeyManager(EnvironmentKeyProvider())
            c1 = encrypt_value('+919988776655', associated_data='Employee:mobile_number:1', key_manager=km)
            c2 = encrypt_value('+919988776655', associated_data='Employee:mobile_number:1', key_manager=km)

            self.assertNotEqual(c1, c2)
            self.assertTrue(c1.startswith('enc:v1:'))
            self.assertEqual(
                decrypt_value(c1, associated_data='Employee:mobile_number:1', key_manager=km),
                '+919988776655',
            )

            # Tampered ciphertext must fail authentication tag verification
            parts = c1.split(':')
            tampered_ct = parts[3][:-2] + ('AA' if not parts[3].endswith('AA') else 'BB')
            tampered = ':'.join([parts[0], parts[1], parts[2], tampered_ct])
            with self.assertRaises(DecryptionError):
                decrypt_value(tampered, associated_data='Employee:mobile_number:1', key_manager=km)

            # Wrong AAD context must fail authentication tag verification
            with self.assertRaises(DecryptionError):
                decrypt_for_field(c1, model_name='AdminUser', field_name='phone_number', context_id='1', key_manager=km)

    def test_domain_separated_hmac_lookup_and_key_separation(self):
        with patch.dict(os.environ, self.env, clear=False):
            km = KeyManager(EnvironmentKeyProvider())
            h_emp = compute_lookup_hmac('+919988776655', domain='employee.mobile', key_manager=km)
            h_admin = compute_lookup_hmac('+919988776655', domain='admin.phone', key_manager=km)
            self.assertEqual(len(h_emp), 64)
            self.assertNotEqual(h_emp, h_admin)
            self.assertTrue(verify_lookup_hmac('+919988776655', h_emp, domain='employee.mobile', key_manager=km))
            self.assertFalse(verify_lookup_hmac('+919988776654', h_emp, domain='employee.mobile', key_manager=km))

        # Identical AES key & HMAC key must be rejected
        with patch.dict(
            os.environ,
            {
                'SECURITY_ENCRYPTION_KEYS': f'1:{self.key_v1}',
                'SECURITY_ACTIVE_KEY_VERSION': '1',
                'SECURITY_HMAC_KEY': self.key_v1,
            },
            clear=False,
        ):
            with self.assertRaises(ImproperlyConfigured):
                EnvironmentKeyProvider()

    @override_settings(IS_PRODUCTION_DEPLOYMENT=True)
    def test_production_refuses_missing_keys_and_kms_requires_config(self):
        with patch.dict(
            os.environ,
            {
                'SECURITY_ENCRYPTION_KEYS': '',
                'APP_ENCRYPTION_KEY': '',
                'SECURITY_HMAC_KEY': '',
                'SECURITY_KMS_KEY_ID': '',
            },
            clear=False,
        ):
            with self.assertRaises(ImproperlyConfigured):
                EnvironmentKeyProvider()
            with self.assertRaises(KeyManagementError):
                CloudKMSKeyProvider(provider_name='aws_kms')

    def test_employee_model_encryption_key_rotation_and_reencryption(self):
        dept = Department.objects.create(name='Security', code='SEC')
        with patch.dict(os.environ, self.env, clear=False):
            from security import key_management
            key_management.get_key_manager(force_reload=True)

            emp = Employee.objects.create(
                employee_id='SEC001',
                full_name='Priya Nair',
                mobile_number='+919876543210',
                email='priya.nair@example.com',
                department=dept,
            )
            admin = AdminUser.objects.create_superuser(
                username='sec_admin',
                email='sec_admin@example.com',
                password='StrongAdminPassword!123',
                phone_number='+919876500000',
            )

            self.assertTrue(emp.mobile_encrypted.startswith('enc:v1:'))
            self.assertTrue(emp.email_encrypted.startswith('enc:v1:'))
            self.assertEqual(emp.encryption_key_version, 1)
            self.assertEqual(emp.get_decrypted_mobile(), '+919876543210')
            self.assertEqual(emp.get_decrypted_email(), 'priya.nair@example.com')
            self.assertNotIn('9876543210', str(emp))

            self.assertTrue(admin.phone_encrypted.startswith('enc:v1:'))
            self.assertEqual(admin.get_decrypted_phone(), '+919876500000')

            # Blind-index exact lookup without scanning plaintext
            lookup = compute_lookup_hmac('+919876543210', domain='employee.mobile')
            self.assertEqual(Employee.objects.get(mobile_hmac=lookup).id, emp.id)

            # Key rotation: introduce v2 as active while keeping v1 for historical decryption
            rotated_env = {
                'SECURITY_ENCRYPTION_KEYS': f'1:{self.key_v1},2:{self.key_v2}',
                'SECURITY_ACTIVE_KEY_VERSION': '2',
                'SECURITY_HMAC_KEY': self.hmac_key,
            }
            with patch.dict(os.environ, rotated_env, clear=False):
                km_v2 = key_management.get_key_manager(force_reload=True)
                self.assertEqual(repr(km_v2.get_active_key()), 'KeyRecord(version=2, key_bytes=<REDACTED>)')

                # Existing v1 data still decrypts cleanly with v2 active
                emp.refresh_from_db()
                self.assertEqual(emp.get_decrypted_mobile(), '+919876543210')

                # Run batched re-encryption command -> upgrades ciphertext to v2
                out = StringIO()
                call_command('protect_pii', '--batch-size', '10', '--reencrypt', stdout=out)
                emp.refresh_from_db()
                admin.refresh_from_db()
                self.assertTrue(emp.mobile_encrypted.startswith('enc:v2:'))
                self.assertEqual(emp.encryption_key_version, 2)
                self.assertTrue(admin.phone_encrypted.startswith('enc:v2:'))
                self.assertEqual(emp.get_decrypted_mobile(), '+919876543210')

                # Integrity verify command passes
                verify_out = StringIO()
                call_command('protect_pii', '--verify', stdout=verify_out)
                self.assertIn('Verified encrypted PII integrity', verify_out.getvalue())

                # Removing ciphertext triggers verification failure cleanly
                Employee.objects.filter(id=emp.id).update(mobile_encrypted='enc:v2:invalid:tampered')
                with self.assertRaises(CommandError):
                    call_command('protect_pii', '--verify')
            key_management.get_key_manager(force_reload=True)

    def test_pii_masking_helpers(self):
        self.assertEqual(mask_mobile('+919876543210'), '******3210')
        self.assertEqual(mask_email('puvinkumar@example.com'), 'pu********@example.com')
        self.assertEqual(mask_email('ab@example.com'), 'a***@example.com')
