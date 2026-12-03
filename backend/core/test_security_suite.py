"""
Comprehensive Enterprise Multi-Layer Security Verification Suite (Phase 9).

Covers authentication & Argon2id hashing, TOTP MFA + replay protection,
AES-256-GCM encryption/tamper detection & key rotation, HMAC-SHA-256 blind
indexes, RBAC/IDOR authorization boundaries, OTP security, vote integrity &
anonymity decoupling, formula/SQL injection protection, malicious upload
rejection, rate-limit lockout, session revocation & logout-all, audit log
HMAC tamper-evidence, PII scrubbing, security headers, and retention cleanup.
"""

import io
import os
import zipfile
from datetime import timedelta
from unittest.mock import patch

import openpyxl
from django.conf import settings
from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management import call_command
from django.test import override_settings
from django.urls import reverse
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from core.auth import create_jwt_for_admin, create_jwt_for_employee, hash_otp
from core.models import (
    AdminUser, AnonymousParticipation, AuditLog, Department, Employee,
    OTPVerification, Poll, PollCategory, PollComment, PollOption, PollTarget,
    SecurityAlert, UserSession, Vote, VoteSelection
)
from security.audit import sanitize_audit_details, verify_audit_log_chain
from security.decryption import DecryptionError, decrypt_for_field
from security.encryption import encrypt_for_field
from security.field_protection import (
    compute_lookup_hmac, mask_mobile, resolve_employee_mobile
)
from security.key_management import (
    generate_encryption_key_b64, generate_hmac_key_b64, get_key_manager
)
from security.mfa import current_totp_code, generate_totp_secret
from security.upload_export import sanitize_spreadsheet_cell


class EnterpriseSecurityTestSuite(APITestCase):

    def setUp(self):
        cache.clear()
        self.super_admin = AdminUser.objects.create_superuser(
            username='sec_super_admin',
            email='superadmin@sgone.local',
            password='SuperStrongPassword!2026',
            admin_role='super_admin',
        )
        self.poll_admin = AdminUser.objects.create_user(
            username='sec_poll_admin',
            email='polladmin@sgone.local',
            password='PollAdminPassword!2026',
            is_staff=True,
            admin_role='poll_admin',
        )
        self.dept_eng = Department.objects.create(name='Engineering', code='ENG')
        self.dept_fin = Department.objects.create(name='Finance', code='FIN')
        self.category = PollCategory.objects.create(name='Security', color='#0ea5e9')

        self.emp1 = Employee.objects.create(
            employee_id='EMP101',
            full_name='Priya Nair',
            mobile_number='+919876543210',
            email='priya@sgone.local',
            department=self.dept_eng,
            designation='Engineer',
            is_active=True,
        )
        self.emp2 = Employee.objects.create(
            employee_id='EMP102',
            full_name='Rohan Das',
            mobile_number='+919876543211',
            email='rohan@sgone.local',
            department=self.dept_fin,
            designation='Analyst',
            is_active=True,
        )

        now = timezone.now()
        self.active_poll = Poll.objects.create(
            title='Active Engineering Poll',
            description='Engineering workflow survey',
            category=self.category,
            start_datetime=now - timedelta(hours=1),
            end_datetime=now + timedelta(days=2),
            voting_type='single_choice',
            target_audience='department',
            anonymous_voting=False,
            allow_comments=True,
            results_visibility='admin_only',
            status='active',
            created_by=self.super_admin,
        )
        PollTarget.objects.create(poll=self.active_poll, department=self.dept_eng)
        self.opt1 = PollOption.objects.create(poll=self.active_poll, text='Option A', order=1)
        self.opt2 = PollOption.objects.create(poll=self.active_poll, text='=CMD|"/C calc"!A0', order=2)

        self.anon_poll = Poll.objects.create(
            title='Anonymous All-Hands Poll',
            description='Confidential feedback',
            category=self.category,
            start_datetime=now - timedelta(hours=1),
            end_datetime=now + timedelta(days=2),
            voting_type='single_choice',
            target_audience='all',
            anonymous_voting=True,
            allow_comments=True,
            results_visibility='after_voting',
            status='active',
            created_by=self.super_admin,
        )
        self.anon_opt1 = PollOption.objects.create(poll=self.anon_poll, text='Yes', order=1)
        self.anon_opt2 = PollOption.objects.create(poll=self.anon_poll, text='No', order=2)

        self.closed_poll = Poll.objects.create(
            title='Closed Poll',
            description='Already closed',
            category=self.category,
            start_datetime=now - timedelta(days=5),
            end_datetime=now - timedelta(days=1),
            voting_type='single_choice',
            target_audience='all',
            anonymous_voting=False,
            results_visibility='always',
            status='closed',
            created_by=self.super_admin,
        )
        self.closed_opt = PollOption.objects.create(poll=self.closed_poll, text='Done', order=1)

    def tearDown(self):
        cache.clear()
        get_key_manager(force_reload=True)

    def _auth_as_employee(self, emp):
        tokens = create_jwt_for_employee(emp)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {tokens['access']}")
        return tokens

    def _auth_as_admin(self, admin):
        tokens = create_jwt_for_admin(admin)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {tokens['access']}")
        return tokens

    # 1. Argon2id password hashing verification
    def test_01_argon2id_password_hashing(self):
        self.assertTrue(self.super_admin.password.startswith('argon2$'))
        self.assertTrue(self.super_admin.check_password('SuperStrongPassword!2026'))

    # 2. Unauthorized employee blocked from admin endpoints (403) & anonymous blocked (401)
    def test_02_rbac_unauthorized_admin_endpoints_blocked(self):
        self.client.credentials()
        for url in ['/api/v1/employees/', '/api/v1/analytics/dashboard/', '/api/v1/audit-logs/', '/api/v1/security-alerts/']:
            res = self.client.get(url)
            self.assertEqual(res.status_code, status.HTTP_401_UNAUTHORIZED)

        self._auth_as_employee(self.emp1)
        for url in ['/api/v1/employees/', '/api/v1/analytics/dashboard/', '/api/v1/audit-logs/', '/api/v1/security-alerts/', '/api/v1/reports/export/']:
            res = self.client.get(url)
            self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)

    # 3. Open admin signup lockdown + hardcoded admin bypass removal
    def test_03_admin_signup_locked_and_hardcoded_bypass_removed(self):
        self.client.credentials()
        signup_res = self.client.post(reverse('admin-signup'), {
            'name_or_id': 'Rogue Admin',
            'mobile_number': '+919999888877',
            'designation': 'Attacker',
            'password': 'RoguePassword!123',
        })
        self.assertEqual(signup_res.status_code, status.HTTP_403_FORBIDDEN)

        # Previous hardcoded bypass mobile/name ('hr' / '9384813589') must fail
        bypass_res = self.client.post(reverse('employee-request-otp'), {
            'full_name': 'hr',
            'mobile_number': '+919384813589',
        })
        self.assertIn(bypass_res.status_code, [status.HTTP_401_UNAUTHORIZED, status.HTTP_404_NOT_FOUND])

    # 4. Super Admin vs Poll Admin RBAC boundaries
    def test_04_poll_admin_vs_super_admin_boundaries(self):
        self._auth_as_admin(self.poll_admin)
        # Poll admin cannot create another admin
        res_signup = self.client.post(reverse('admin-signup'), {
            'name_or_id': 'Unauthorized Admin',
            'mobile_number': '+919888777666',
            'designation': 'Admin',
            'password': 'ValidStrongPassword!2026',
        })
        self.assertEqual(res_signup.status_code, status.HTTP_403_FORBIDDEN)

        # Poll admin cannot reveal raw voter PII
        res_reveal = self.client.get(f'/api/v1/polls/{self.active_poll.id}/results/?reveal_pii=true')
        self.assertEqual(res_reveal.status_code, status.HTTP_403_FORBIDDEN)

        # Poll admin cannot verify-chain
        res_chain = self.client.post('/api/v1/audit-logs/verify-chain/', {})
        self.assertEqual(res_chain.status_code, status.HTTP_403_FORBIDDEN)

        # Default results mask voter mobile numbers cleanly
        res_masked = self.client.get(f'/api/v1/polls/{self.active_poll.id}/results/')
        self.assertEqual(res_masked.status_code, status.HTTP_200_OK)
        self.assertEqual(res_masked.data['remaining_voters'][0]['mobile_number'], mask_mobile('+919876543210'))

        # Super Admin CAN verify chain and reveal PII (which records an audit + alert event)
        self._auth_as_admin(self.super_admin)
        res_super_chain = self.client.post('/api/v1/audit-logs/verify-chain/', {})
        self.assertEqual(res_super_chain.status_code, status.HTTP_200_OK)
        self.assertTrue(res_super_chain.data['valid'])

    # 5. Cross-employee isolation & comment ownership IDOR check
    def test_05_cross_employee_isolation_and_comment_idor(self):
        # emp2 is Finance and NOT eligible for Engineering active_poll
        self._auth_as_employee(self.emp2)
        res_vote = self.client.post(f'/api/v1/polls/{self.active_poll.id}/vote/', {'option_ids': [self.opt1.id]})
        self.assertIn(res_vote.status_code, [status.HTTP_403_FORBIDDEN, status.HTTP_404_NOT_FOUND])

        res_comments = self.client.get(f'/api/v1/comments/?poll={self.active_poll.id}')
        self.assertEqual(res_comments.status_code, status.HTTP_200_OK)
        comments_list = res_comments.data['results'] if isinstance(res_comments.data, dict) else res_comments.data
        self.assertEqual(len(comments_list), 0)

        # emp1 creates comment on anon_poll; emp2 cannot edit (PUT/PATCH blocked) or delete it (IDOR blocked)
        self._auth_as_employee(self.emp1)
        comment_res = self.client.post('/api/v1/comments/', {
            'poll': self.active_poll.id,
            'comment': 'Valid feedback',
            'is_anonymous': False,
        })
        self.assertEqual(comment_res.status_code, status.HTTP_201_CREATED)
        comment_id = comment_res.data['id']

        put_res = self.client.put(f'/api/v1/comments/{comment_id}/', {'comment': 'Tampered'})
        self.assertEqual(put_res.status_code, status.HTTP_405_METHOD_NOT_ALLOWED)

        self._auth_as_employee(self.emp2)
        del_res = self.client.delete(f'/api/v1/comments/{comment_id}/')
        self.assertIn(del_res.status_code, [status.HTTP_403_FORBIDDEN, status.HTTP_404_NOT_FOUND])
        self.assertTrue(PollComment.objects.filter(id=comment_id).exists())

    # 6. OTP cryptographic expiry, replay rejection, and max-attempt lockout
    @override_settings(OTP_ENABLED=True, OTP_DEV_MODE=True)
    def test_06_otp_expiry_replay_and_attempt_lockout(self):
        self.client.credentials()
        OTPVerification.objects.create(
            mobile_number='+919876543210',
            otp_hash=hash_otp('111222', '+919876543210'),
            expires_at=timezone.now() - timedelta(minutes=2),
        )
        expired_res = self.client.post(reverse('employee-verify-otp'), {
            'mobile_number': '+919876543210',
            'otp': '111222',
        })
        self.assertEqual(expired_res.status_code, status.HTTP_400_BAD_REQUEST)

        # Fresh valid OTP
        OTPVerification.objects.create(
            mobile_number='+919876543210',
            otp_hash=hash_otp('654321', '+919876543210'),
            expires_at=timezone.now() + timedelta(minutes=5),
        )
        # Wrong OTP attempts trigger invalidation & temporary lockout (400 or 429)
        for _ in range(3):
            bad_res = self.client.post(reverse('employee-verify-otp'), {
                'mobile_number': '+919876543210',
                'otp': '000000',
            })
            self.assertIn(bad_res.status_code, [status.HTTP_400_BAD_REQUEST, status.HTTP_429_TOO_MANY_REQUESTS])

        # Even the previously valid OTP is now invalidated/locked out after max attempts
        after_max = self.client.post(reverse('employee-verify-otp'), {
            'mobile_number': '+919876543210',
            'otp': '654321',
        })
        self.assertIn(after_max.status_code, [status.HTTP_400_BAD_REQUEST, status.HTTP_429_TOO_MANY_REQUESTS])

        # Replay prevention: used OTP cannot be reused once lockout clears
        cache.clear()
        OTPVerification.objects.create(
            mobile_number='+919876543210',
            otp_hash=hash_otp('778899', '+919876543210'),
            expires_at=timezone.now() + timedelta(minutes=5),
        )
        first_ok = self.client.post(reverse('employee-verify-otp'), {
            'mobile_number': '+919876543210',
            'otp': '778899',
        })
        self.assertEqual(first_ok.status_code, status.HTTP_200_OK)
        replay_res = self.client.post(reverse('employee-verify-otp'), {
            'mobile_number': '+919876543210',
            'otp': '778899',
        })
        self.assertEqual(replay_res.status_code, status.HTTP_400_BAD_REQUEST)

    # 7. Duplicate vote rejection, closed poll rejection, and anonymous ballot decoupling
    def test_07_voting_integrity_closed_poll_and_anonymity_decoupling(self):
        self._auth_as_employee(self.emp1)
        # Closed poll rejected
        res_closed = self.client.post(f'/api/v1/polls/{self.closed_poll.id}/vote/', {'option_ids': [self.closed_opt.id]})
        self.assertEqual(res_closed.status_code, status.HTTP_400_BAD_REQUEST)

        # Anonymous vote recorded with VoteSelection.vote == None
        res_anon = self.client.post(f'/api/v1/polls/{self.anon_poll.id}/vote/', {'option_ids': [self.anon_opt1.id]})
        self.assertEqual(res_anon.status_code, status.HTTP_201_CREATED)
        self.assertEqual(AnonymousParticipation.objects.filter(poll=self.anon_poll, employee=self.emp1).count(), 1)
        self.assertEqual(Vote.objects.filter(poll=self.anon_poll).count(), 0)
        self.assertTrue(VoteSelection.objects.filter(poll=self.anon_poll, vote__isnull=True).exists())

        # Duplicate anonymous vote rejected
        res_dup = self.client.post(f'/api/v1/polls/{self.anon_poll.id}/vote/', {'option_ids': [self.anon_opt2.id]})
        self.assertEqual(res_dup.status_code, status.HTTP_400_BAD_REQUEST)

        # Admin-only results rejected for employee
        res_secret = self.client.get(f'/api/v1/polls/{self.active_poll.id}/results/')
        self.assertEqual(res_secret.status_code, status.HTTP_403_FORBIDDEN)

    # 8. AES-256-GCM encryption, ciphertext tampering, AAD binding, and HMAC blind index
    def test_08_aes_gcm_encryption_tamper_and_hmac_lookup(self):
        envelope = encrypt_for_field(
            '+919876543210', model_name='Employee', field_name='mobile_number', context_id='101'
        )
        self.assertTrue(envelope.startswith('enc:v'))
        self.assertEqual(
            decrypt_for_field(envelope, model_name='Employee', field_name='mobile_number', context_id='101'),
            '+919876543210',
        )

        # Wrong AAD context fails authentication tag
        with self.assertRaises(DecryptionError):
            decrypt_for_field(envelope, model_name='Employee', field_name='mobile_number', context_id='999')

        # Single-character ciphertext tamper fails GCM authentication
        tampered = envelope[:-2] + ('A' if envelope[-2] != 'A' else 'B') + envelope[-1]
        with self.assertRaises(DecryptionError):
            decrypt_for_field(tampered, model_name='Employee', field_name='mobile_number', context_id='101')

        # Lookup HMAC is deterministic & keyed per domain
        h1 = compute_lookup_hmac('+919876543210', domain='employee.mobile')
        h2 = compute_lookup_hmac('+919876543210', domain='employee.email')
        self.assertNotEqual(h1, h2)
        self.assertEqual(resolve_employee_mobile(self.emp1), '+919876543210')

    # 9. Key rotation from v1 -> v2 preserves old-key decrypt & HMAC lookup
    def test_09_encryption_key_rotation_migration(self):
        k1_b64 = generate_encryption_key_b64()
        k2_b64 = generate_encryption_key_b64()
        hmac_b64 = generate_hmac_key_b64()
        key_ring_env = f'1:{k1_b64},2:{k2_b64}'
        with patch.dict(os.environ, {
            'SECURITY_ENCRYPTION_KEYS': key_ring_env,
            'SECURITY_ACTIVE_KEY_VERSION': '1',
            'SECURITY_HMAC_KEY': hmac_b64,
        }, clear=False):
            get_key_manager(force_reload=True)
            emp = Employee.objects.create(
                employee_id='ROT001',
                full_name='Key Rotator',
                mobile_number='+919811223344',
                email='rotate@sgone.local',
                department=self.dept_eng,
                is_active=True,
            )
            self.assertEqual(emp.encryption_key_version, 1)
            old_hmac = emp.mobile_hmac

        with patch.dict(os.environ, {
            'SECURITY_ENCRYPTION_KEYS': key_ring_env,
            'SECURITY_ACTIVE_KEY_VERSION': '2',
            'SECURITY_HMAC_KEY': hmac_b64,
        }, clear=False):
            get_key_manager(force_reload=True)
            out = io.StringIO()
            call_command('protect_pii', '--batch-size', '20', '--reencrypt', stdout=out)
            emp.refresh_from_db()
            self.assertEqual(emp.encryption_key_version, 2)
            self.assertTrue(emp.mobile_encrypted.startswith('enc:v2:'))
            self.assertEqual(resolve_employee_mobile(emp), '+919811223344')
            self.assertEqual(emp.mobile_hmac, old_hmac)

    # 10. Export query-param token rejection, Excel formula neutralization & malicious upload block
    def test_10_export_token_rejection_formula_sanitization_and_malicious_upload(self):
        tokens = self._auth_as_admin(self.super_admin)

        # ?token= query parameter must be blocked even when authenticated
        res_qtoken = self.client.get(f"/api/v1/reports/export/?format=excel&token={tokens['access']}")
        self.assertEqual(res_qtoken.status_code, status.HTTP_400_BAD_REQUEST)

        # Report Excel sanitizes dangerous formula options
        res_report = self.client.get(f'/api/v1/reports/export/?poll_id={self.active_poll.id}&format=excel')
        self.assertEqual(res_report.status_code, status.HTTP_200_OK)
        wb = openpyxl.load_workbook(io.BytesIO(res_report.content))
        ws = wb.active
        exported_texts = [cell.value for row in ws.iter_rows() for cell in row if cell.value is not None]
        self.assertIn("'=CMD|\"/C calc\"!A0", exported_texts)
        self.assertEqual(sanitize_spreadsheet_cell('\t=1+1'), "'\t=1+1")

        # Non-.xlsx or spoofed ZIP binary is rejected
        bad_file = SimpleUploadedFile('evil.xlsx', b'NOT_A_REAL_XLSX_EXE_PAYLOAD', content_type='application/octet-stream')
        res_bad = self.client.post('/api/v1/employees/bulk-import/', {'file': bad_file}, format='multipart')
        self.assertEqual(res_bad.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertTrue(SecurityAlert.objects.filter(event_type='BULK_IMPORT_REJECTED').exists())

        # ZIP with missing [Content_Types].xml is rejected
        buf = io.BytesIO()
        with zipfile.ZipFile(buf, 'w') as zf:
            zf.writestr('random.txt', 'hello')
        fake_zip = SimpleUploadedFile('spoof.xlsx', buf.getvalue(), content_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
        res_spoof = self.client.post('/api/v1/employees/bulk-import/', {'file': fake_zip}, format='multipart')
        self.assertEqual(res_spoof.status_code, status.HTTP_400_BAD_REQUEST)

    # 11. Brute-force admin login lockout & SQLi payload safe handling
    def test_11_brute_force_lockout_and_sqli_safety(self):
        self.client.credentials()
        for _ in range(4):
            r = self.client.post(reverse('admin-login'), {
                'username': "sec_super_admin",
                'password': 'WrongPassword!',
            })
            self.assertEqual(r.status_code, status.HTTP_401_UNAUTHORIZED)

        fifth = self.client.post(reverse('admin-login'), {
            'username': 'sec_super_admin',
            'password': 'WrongPassword!',
        })
        self.assertEqual(fifth.status_code, status.HTTP_429_TOO_MANY_REQUESTS)

        locked_res = self.client.post(reverse('admin-login'), {
            'username': 'sec_super_admin',
            'password': 'SuperStrongPassword!2026',
        })
        self.assertEqual(locked_res.status_code, status.HTTP_429_TOO_MANY_REQUESTS)

        # SQL injection payload in employee search returns cleanly without error or bypass
        self._auth_as_admin(self.super_admin)
        sqli_res = self.client.get("/api/v1/employees/?search=' OR '1'='1")
        self.assertEqual(sqli_res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(sqli_res.data['results'] if 'results' in sqli_res.data else sqli_res.data), 0)

    # 12. Session revocation, Logout, Logout-All, and HttpOnly cookie attributes
    def test_12_session_revocation_logout_all_and_httponly_cookies(self):
        login_res = self.client.post(reverse('admin-login'), {
            'username': 'sec_super_admin',
            'password': 'SuperStrongPassword!2026',
        })
        self.assertEqual(login_res.status_code, status.HTTP_200_OK)
        access_cookie = login_res.cookies.get(settings.AUTH_COOKIE_ACCESS)
        self.assertIsNotNone(access_cookie)
        self.assertTrue(access_cookie['httponly'])

        jwt_token = login_res.data['access']
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {jwt_token}')
        self.assertEqual(self.client.get('/api/v1/auth/me/').status_code, status.HTTP_200_OK)

        # Logout revokes current UserSession immediately
        logout_res = self.client.post('/api/v1/auth/logout/', {'refresh': login_res.data['refresh']})
        self.assertEqual(logout_res.status_code, status.HTTP_200_OK)

        # Reusing revoked JWT must fail immediately with 401
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {jwt_token}')
        self.assertEqual(self.client.get('/api/v1/auth/me/').status_code, status.HTTP_401_UNAUTHORIZED)

        # Logout-all revokes multiple sessions for same employee
        t1 = create_jwt_for_employee(self.emp1)
        t2 = create_jwt_for_employee(self.emp1)
        self.assertEqual(UserSession.objects.filter(user_type='employee', employee=self.emp1, is_revoked=False).count(), 2)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {t1['access']}")
        la_res = self.client.post('/api/v1/auth/logout-all/', {})
        self.assertEqual(la_res.status_code, status.HTTP_200_OK)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {t2['access']}")
        self.assertEqual(self.client.get('/api/v1/auth/me/').status_code, status.HTTP_401_UNAUTHORIZED)

    # 13. Admin TOTP MFA setup, login challenge, replay protection & disable
    def test_13_admin_totp_mfa_flow_and_replay_protection(self):
        self._auth_as_admin(self.super_admin)
        setup_res = self.client.post('/api/v1/auth/admin/mfa/setup/', {})
        self.assertEqual(setup_res.status_code, status.HTTP_200_OK)
        secret = setup_res.data['secret']
        self.assertIn('otpauth://totp/', setup_res.data['provisioning_uri'])

        import time as _time
        base_ts = int(_time.time())
        code = current_totp_code(secret, timestamp=base_ts - 30)
        verify_res = self.client.post('/api/v1/auth/admin/mfa/verify/', {'otp_code': code})
        self.assertEqual(verify_res.status_code, status.HTTP_200_OK)
        self.assertTrue(verify_res.data['mfa_enabled'])

        # Same TOTP code in the exact same time step must be rejected on immediate replay login
        self.client.credentials()
        challenge_res = self.client.post(reverse('admin-login'), {
            'username': 'sec_super_admin',
            'password': 'SuperStrongPassword!2026',
        })
        self.assertEqual(challenge_res.status_code, status.HTTP_200_OK)
        self.assertTrue(challenge_res.data['mfa_required'])

        replay_login = self.client.post(reverse('admin-login'), {
            'username': 'sec_super_admin',
            'password': 'SuperStrongPassword!2026',
            'otp_code': code,
        })
        self.assertEqual(replay_login.status_code, status.HTTP_401_UNAUTHORIZED)

        # Next valid step succeeds and allows disabling MFA cleanly
        next_step_code = current_totp_code(secret, timestamp=base_ts)
        ok_login = self.client.post(reverse('admin-login'), {
            'username': 'sec_super_admin',
            'password': 'SuperStrongPassword!2026',
            'otp_code': next_step_code,
        })
        self.assertEqual(ok_login.status_code, status.HTTP_200_OK)
        self.assertIn('access', ok_login.data)

        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {ok_login.data['access']}")
        disable_code = current_totp_code(secret, timestamp=base_ts + 30)
        disable_res = self.client.post('/api/v1/auth/admin/mfa/disable/', {
            'password': 'SuperStrongPassword!2026',
            'otp_code': disable_code,
        })
        self.assertEqual(disable_res.status_code, status.HTTP_200_OK)
        self.assertFalse(disable_res.data['mfa_enabled'])

    # 14. Audit log HMAC chain tamper detection, PII scrubbing, security headers, retention purge
    def test_14_audit_chain_tamper_pii_scrub_headers_and_purge(self):
        self._auth_as_admin(self.super_admin)
        me_res = self.client.get('/api/v1/auth/me/')
        self.assertEqual(me_res['X-Content-Type-Options'], 'nosniff')
        self.assertEqual(me_res['X-Frame-Options'], 'DENY')
        self.assertIn('no-store', me_res['Cache-Control'])

        # Secret/PII scrubbing
        scrubbed = sanitize_audit_details({
            'password': 'leaked',
            'otp_code': '123456',
            'mobile': '+919876543210',
            'poll_id': 5,
        })
        self.assertEqual(scrubbed['password'], '[REDACTED]')
        self.assertEqual(scrubbed['otp_code'], '[REDACTED]')
        self.assertEqual(scrubbed['mobile'], '[REDACTED]')
        self.assertEqual(scrubbed['poll_id'], 5)

        # Generate audited events, then verify HMAC chain detects DB row tampering
        exp_res = self.client.get('/api/v1/reports/export/?format=excel')
        self.assertEqual(exp_res.status_code, status.HTTP_200_OK)
        ok, count, broken = verify_audit_log_chain()
        self.assertTrue(ok)
        self.assertGreater(count, 0)
        first_log = AuditLog.objects.order_by('id').first()
        self.assertIsNotNone(first_log)
        AuditLog.objects.filter(id=first_log.id).update(action='TAMPERED_ACTION')
        ok_after, _, broken_after = verify_audit_log_chain()
        self.assertFalse(ok_after)
        self.assertEqual(broken_after, first_log.id)

        # Retention purge removes old expired OTP rows cleanly
        old_otp = OTPVerification.objects.create(
            mobile_number='+919876543210',
            otp_hash='dummy',
            expires_at=timezone.now() - timedelta(hours=48),
        )
        OTPVerification.objects.filter(id=old_otp.id).update(created_at=timezone.now() - timedelta(hours=48))
        out = io.StringIO()
        call_command('purge_expired_data', '--otp-hours', '24', stdout=out)
        self.assertFalse(OTPVerification.objects.filter(id=old_otp.id).exists())

    # 15. Super Admin creation (CLI + API), RBAC isolation, role update & self-lockout protection
    def test_15_super_admin_creation_cli_api_rbac_and_safeguards(self):
        # Poll admin and employee cannot access /api/v1/admin-accounts/
        self._auth_as_employee(self.emp1)
        self.assertEqual(self.client.get('/api/v1/admin-accounts/').status_code, status.HTTP_403_FORBIDDEN)
        self._auth_as_admin(self.poll_admin)
        self.assertEqual(self.client.get('/api/v1/admin-accounts/').status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(
            self.client.post('/api/v1/admin-accounts/', {
                'full_name': 'Rogue Super',
                'email': 'roguesuper@sgone.local',
                'password': 'StrongRoguePassword!2026',
                'admin_role': 'super_admin',
            }).status_code,
            status.HTTP_403_FORBIDDEN,
        )

        # CLI create_super_admin creates Super Admin with Argon2id + encrypted phone
        cli_out = io.StringIO()
        call_command(
            'create_super_admin',
            '--username', 'cli_superadmin',
            '--email', 'cli.super@sgone.local',
            '--full-name', 'CLI Super Owner',
            '--mobile', '+919877665544',
            '--password', 'CliSuperStrong!2026',
            stdout=cli_out,
        )
        cli_admin = AdminUser.objects.get(username='cli_superadmin')
        self.assertEqual(cli_admin.admin_role, 'super_admin')
        self.assertTrue(cli_admin.is_superuser)
        self.assertTrue(cli_admin.password.startswith('argon2$'))
        self.assertTrue(cli_admin.phone_encrypted.startswith('enc:v'))

        # Authenticated Super Admin creates a new Super Admin via API
        self._auth_as_admin(self.super_admin)
        api_create = self.client.post('/api/v1/admin-accounts/', {
            'full_name': 'API Super Admin',
            'username': 'api_superadmin',
            'email': 'api.super@sgone.local',
            'mobile_number': '+919877665500',
            'designation': 'Security Lead',
            'password': 'ApiSuperStrong!2026',
            'admin_role': 'super_admin',
        })
        self.assertEqual(api_create.status_code, status.HTTP_201_CREATED)
        self.assertEqual(api_create.data['admin_role'], 'super_admin')
        self.assertEqual(api_create.data['phone_masked'], '******5500')

        # Cannot self-demote or self-deactivate
        self.assertEqual(
            self.client.patch(f'/api/v1/admin-accounts/{self.super_admin.id}/role/', {'admin_role': 'poll_admin'}).status_code,
            status.HTTP_400_BAD_REQUEST,
        )
        self.assertEqual(
            self.client.patch(f'/api/v1/admin-accounts/{self.super_admin.id}/status/', {'is_active': False}).status_code,
            status.HTTP_400_BAD_REQUEST,
        )

        # Deactivating another admin revokes active sessions immediately
        new_id = api_create.data['id']
        new_admin_obj = AdminUser.objects.get(id=new_id)
        new_tokens = create_jwt_for_admin(new_admin_obj)
        deact_res = self.client.patch(f'/api/v1/admin-accounts/{new_id}/status/', {'is_active': False})
        self.assertEqual(deact_res.status_code, status.HTTP_200_OK)
        self.assertFalse(deact_res.data['is_active'])

        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {new_tokens['access']}")
        self.assertEqual(self.client.get('/api/v1/auth/me/').status_code, status.HTTP_401_UNAUTHORIZED)
