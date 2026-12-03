import hmac
import io
import re
import openpyxl
import zoneinfo
from datetime import timedelta
from django.db import transaction
from django.db.models import Count, Max, Q, F
from django.utils import timezone
from django.http import HttpResponse
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import views, viewsets, status, permissions
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response
from rest_framework.decorators import action
from django.conf import settings

from .models import (
    AdminUser, Employee, Department, PollCategory, Poll,
    PollOption, PollTarget, Vote, VoteSelection,
    AnonymousParticipation, OTPVerification, Notification,
    PollComment, AuditLog, UserSession, SecurityAlert
)
from .serializers import (
    AdminAccountSerializer, DepartmentSerializer, EmployeeSerializer, PollCategorySerializer,
    PollSerializer, PollOptionSerializer, PollCommentSerializer,
    NotificationSerializer, AuditLogSerializer,
    UserSessionSerializer, SecurityAlertSerializer,
    get_eligible_employees_queryset, is_employee_eligible_for_poll
)
from .auth import (
    normalize_mobile, normalize_name, hash_otp, verify_otp_hash,
    generate_secure_otp, send_sms_gateway,
    create_jwt_for_admin, create_jwt_for_employee,
    set_auth_cookies, clear_auth_cookies,
    IsAdminRole, IsSuperAdminRole, IsEmployeeRole
)
from security.audit import record_security_event, verify_audit_log_chain
from security.decryption import decrypt_for_field
from security.encryption import encrypt_for_field
from security.field_protection import (
    compute_lookup_hmac, mask_mobile, resolve_employee_email, resolve_employee_mobile
)
from security.mfa import generate_totp_secret, build_totp_uri, verify_totp_code
from security.rate_limit import (
    LoginAttemptThrottle, OTPVerifyThrottle, SensitiveExportThrottle,
    clear_failed_attempts, get_client_ip, is_locked_out, record_failed_attempt
)
from security.upload_export import (
    FileSecurityError, MAX_BULK_IMPORT_ROWS, sanitize_spreadsheet_cell, validate_uploaded_excel
)


# ==========================================
# AUTHENTICATION VIEWS
# ==========================================

class AdminLoginView(views.APIView):
    permission_classes = [permissions.AllowAny]
    throttle_classes = [LoginAttemptThrottle]

    def post(self, request):
        username_or_email = request.data.get('username', '').strip()
        password = request.data.get('password', '')
        otp_code = (request.data.get('otp_code') or request.data.get('mfa_code') or '').strip()

        if not username_or_email or not password:
            return Response(
                {'error': 'Username/email and password are required.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        ip_addr = get_client_ip(request)
        lock_ident = f"{ip_addr}:{username_or_email.lower()}"
        locked, wait_secs = is_locked_out('admin_login', lock_ident)
        if locked:
            return Response(
                {'error': f'Too many failed login attempts. Try again in {wait_secs} seconds.'},
                status=status.HTTP_429_TOO_MANY_REQUESTS
            )

        admin = AdminUser.objects.filter(
            Q(username__iexact=username_or_email) | Q(email__iexact=username_or_email)
        ).first()

        if not admin or not admin.check_password(password):
            attempts, newly_locked = record_failed_attempt(
                'admin_login',
                lock_ident,
                max_attempts=getattr(settings, 'LOGIN_MAX_FAILED_ATTEMPTS', 5),
                lockout_seconds=getattr(settings, 'LOGIN_LOCKOUT_SECONDS', 900),
            )
            record_security_event(
                action='ADMIN_LOGIN_FAILED',
                user_type='admin',
                actor_name=username_or_email[:80],
                target_model='AdminUser',
                status_flag='failure',
                details={'attempts': attempts, 'locked_out': newly_locked},
                request=request,
                alert_severity='high' if newly_locked else None,
                alert_title=f'Repeated failed admin logins for {username_or_email[:40]}' if newly_locked else None,
            )
            if newly_locked:
                return Response(
                    {'error': 'Too many failed login attempts. Account temporarily locked.'},
                    status=status.HTTP_429_TOO_MANY_REQUESTS
                )
            return Response(
                {'error': 'Invalid administrator credentials.'},
                status=status.HTTP_401_UNAUTHORIZED
            )

        if not admin.is_active or not admin.is_staff:
            record_security_event(
                action='ADMIN_LOGIN_RESTRICTED',
                user_type='admin',
                actor_id=str(admin.id),
                actor_name=admin.username,
                status_flag='failure',
                request=request,
                alert_severity='medium',
                alert_title=f'Inactive or non-staff admin login attempt ({admin.username})',
            )
            return Response(
                {'error': 'Unauthorized admin account or access restricted.'},
                status=status.HTTP_403_FORBIDDEN
            )

        # Enforce TOTP MFA when enabled on this administrator account
        if getattr(admin, 'mfa_enabled', False):
            if not otp_code:
                return Response(
                    {'mfa_required': True, 'message': 'Multi-factor authenticator code is required.'},
                    status=status.HTTP_200_OK
                )
            secret = decrypt_for_field(
                admin.mfa_secret_encrypted,
                model_name='AdminUser',
                field_name='mfa_secret',
                context_id=str(admin.id),
            )
            matched_step = verify_totp_code(secret, otp_code, last_verified_step=admin.mfa_last_step)
            if matched_step is None:
                attempts, newly_locked = record_failed_attempt(
                    'admin_login',
                    lock_ident,
                    max_attempts=getattr(settings, 'LOGIN_MAX_FAILED_ATTEMPTS', 5),
                    lockout_seconds=getattr(settings, 'LOGIN_LOCKOUT_SECONDS', 900),
                )
                record_security_event(
                    action='ADMIN_MFA_FAILED',
                    user_type='admin',
                    actor_id=str(admin.id),
                    actor_name=admin.username,
                    status_flag='failure',
                    details={'attempts': attempts},
                    request=request,
                    alert_severity='high' if newly_locked else 'medium',
                    alert_title=f'Invalid MFA verification code for {admin.username}',
                )
                return Response({'error': 'Invalid or expired MFA verification code.'}, status=status.HTTP_401_UNAUTHORIZED)
            admin.mfa_last_step = matched_step
            admin.save(update_fields=['mfa_last_step'])

        clear_failed_attempts('admin_login', lock_ident)
        token_data = create_jwt_for_admin(admin, request=request)
        record_security_event(
            action='ADMIN_LOGIN',
            user_type='admin',
            actor_id=str(admin.id),
            actor_name=admin.username,
            target_model='UserSession',
            target_id=token_data.get('session_id', ''),
            status_flag='success',
            details={'admin_role': admin.admin_role, 'mfa_verified': bool(admin.mfa_enabled)},
            request=request,
        )

        response = Response(token_data, status=status.HTTP_200_OK)
        set_auth_cookies(response, token_data)
        return response


class AdminSignupView(views.APIView):
    """
    Restricted Admin creation endpoint: requires either an authenticated Super Admin
    OR a configured server-side ADMIN_SIGNUP_SECRET invite code.
    """
    permission_classes = [permissions.AllowAny]
    throttle_classes = [LoginAttemptThrottle]

    def post(self, request):
        import os
        is_super = IsSuperAdminRole().has_permission(request, self)
        invite_secret = (os.getenv('ADMIN_SIGNUP_SECRET') or '').strip()
        provided_invite = (
            request.data.get('invite_secret')
            or request.data.get('invite_code')
            or request.META.get('HTTP_X_ADMIN_INVITE_CODE')
            or ''
        ).strip()

        invite_valid = bool(invite_secret and provided_invite and hmac.compare_digest(provided_invite, invite_secret))
        if not (is_super or invite_valid):
            record_security_event(
                action='UNAUTHORIZED_ADMIN_SIGNUP',
                user_type='system',
                actor_name=str(request.data.get('name_or_id', '') or 'anonymous')[:80],
                status_flag='failure',
                details={'reason': 'missing_super_admin_or_valid_invite'},
                request=request,
                alert_severity='high',
                alert_title='Blocked unauthorized Admin signup attempt',
            )
            return Response(
                {'error': 'Administrator registration is restricted. A Super Admin session or valid invitation secret is required.'},
                status=status.HTTP_403_FORBIDDEN,
            )

        name_or_id = request.data.get('name_or_id', '').strip()
        mobile_number = request.data.get('mobile_number', '').strip()
        designation = request.data.get('designation', '').strip()
        email = request.data.get('email', '').strip()
        raw_password = request.data.get('password', '')
        requested_role = (request.data.get('admin_role') or 'poll_admin').strip()
        if requested_role not in ('super_admin', 'poll_admin'):
            requested_role = 'poll_admin'
        if not is_super:
            requested_role = 'poll_admin'

        if not name_or_id:
            return Response(
                {'error': 'Full Name or Employee ID is required.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        if not mobile_number:
            return Response(
                {'error': 'Mobile number is required.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        digits = re.sub(r'\D', '', mobile_number)
        if len(digits) < 10:
            return Response(
                {'error': 'Please provide a valid 10-digit mobile number.'},
                status=status.HTTP_400_BAD_REQUEST
            )
        norm_mobile = f"+91{digits[-10:]}"

        if not designation:
            return Response(
                {'error': 'Designation is required.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        if not raw_password:
            return Response(
                {'error': 'A strong administrator password is required.'},
                status=status.HTTP_400_BAD_REQUEST
            )
        try:
            validate_password(raw_password)
        except DjangoValidationError as exc:
            return Response({'error': ' '.join(exc.messages)}, status=status.HTTP_400_BAD_REQUEST)

        clean_user_slug = re.sub(r'[^a-zA-Z0-9_]', '_', name_or_id).lower().strip('_')
        if not clean_user_slug:
            clean_user_slug = f"admin_{digits[-6:]}"

        if email:
            email_match = AdminUser.objects.filter(email__iexact=email).first()
            if email_match:
                return Response(
                    {'error': 'This email address is already registered to another administrator.'},
                    status=status.HTTP_400_BAD_REQUEST
                )
            final_email = email.lower()
        else:
            final_email = f"{clean_user_slug}_{digits[-4:]}@companypulse.admin"

        phone_digest = compute_lookup_hmac(norm_mobile, domain='admin.phone')
        if AdminUser.objects.filter(Q(phone_hmac=phone_digest) | Q(phone_number=norm_mobile)).exists():
            return Response(
                {'error': 'An administrator account with this mobile number already exists.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        base_username = clean_user_slug
        username = base_username
        counter = 1
        while AdminUser.objects.filter(username__iexact=username).exists():
            username = f"{base_username}_{digits[-4:]}_{counter}"
            counter += 1

        if not email:
            mail_counter = 1
            while AdminUser.objects.filter(email__iexact=final_email).exists():
                final_email = f"{clean_user_slug}_{digits[-4:]}_{mail_counter}@companypulse.admin"
                mail_counter += 1

        admin = AdminUser(
            username=username,
            first_name=name_or_id,
            email=final_email,
            phone_number=norm_mobile,
            department=designation,
            is_staff=True,
            is_superuser=(requested_role == 'super_admin'),
            is_super_admin=(requested_role == 'super_admin'),
            admin_role=requested_role,
            is_active=True
        )
        admin.set_password(raw_password)
        admin.save()

        token_data = create_jwt_for_admin(admin, request=request)
        token_data['message'] = f'Administrator {name_or_id} registered successfully!'

        record_security_event(
            action='ADMIN_SIGNUP',
            user_type='admin',
            actor_id=str(admin.id),
            actor_name=admin.username,
            target_model='AdminUser',
            target_id=str(admin.id),
            status_flag='success',
            details={'designation': designation, 'admin_role': requested_role},
            request=request,
        )

        response = Response(token_data, status=status.HTTP_201_CREATED)
        set_auth_cookies(response, token_data)
        return response


class EmployeeRequestOTPView(views.APIView):
    permission_classes = [permissions.AllowAny]
    throttle_classes = [LoginAttemptThrottle]

    def post(self, request):
        full_name = request.data.get('full_name', '').strip()
        mobile_number = request.data.get('mobile_number', '').strip()

        if not full_name or not mobile_number:
            return Response(
                {'error': 'Full name and registered mobile number are required.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        norm_name = normalize_name(full_name)
        norm_mobile = normalize_mobile(mobile_number)
        ip_addr = get_client_ip(request)
        lock_ident = f"{ip_addr}:{norm_mobile}"
        locked, wait_secs = is_locked_out('emp_login', lock_ident)
        if locked:
            return Response(
                {'error': f'Too many failed login attempts. Try again in {wait_secs} seconds.'},
                status=status.HTTP_429_TOO_MANY_REQUESTS
            )

        # Lookup active employee via keyed HMAC blind index (with legacy fallback)
        mobile_hmac = compute_lookup_hmac(norm_mobile, domain='employee.mobile')
        candidates = Employee.objects.filter(is_active=True).filter(
            Q(mobile_hmac=mobile_hmac) | Q(mobile_number=norm_mobile)
        )

        employee = None
        for emp in candidates:
            emp_norm_name = normalize_name(emp.full_name)
            emp_norm_id = emp.employee_id.strip().lower() if emp.employee_id else ''
            dec_email = resolve_employee_email(emp) or ''
            emp_norm_email = dec_email.strip().lower()
            dec_mobile = resolve_employee_mobile(emp) or emp.mobile_number
            emp_norm_mobile = normalize_mobile(dec_mobile)

            name_matches = (
                emp_norm_name == norm_name
                or emp_norm_id == norm_name
                or (emp_norm_email and emp_norm_email == norm_name)
            )
            mobile_matches = (
                emp_norm_mobile == norm_mobile
                or (len(norm_mobile) >= 10 and emp_norm_mobile.endswith(norm_mobile[-10:]))
            )
            if name_matches and mobile_matches:
                employee = emp
                break

        if not employee:
            attempts, newly_locked = record_failed_attempt(
                'emp_login',
                lock_ident,
                max_attempts=getattr(settings, 'LOGIN_MAX_FAILED_ATTEMPTS', 5),
                lockout_seconds=getattr(settings, 'LOGIN_LOCKOUT_SECONDS', 900),
            )
            record_security_event(
                action='EMPLOYEE_LOGIN_FAILED',
                user_type='employee',
                actor_name=norm_name[:60],
                target_model='Employee',
                status_flag='failure',
                details={'attempts': attempts, 'locked_out': newly_locked},
                request=request,
                alert_severity='high' if newly_locked else None,
                alert_title='Repeated failed employee login attempts detected' if newly_locked else None,
            )
            if newly_locked:
                return Response(
                    {'error': 'Too many failed attempts. Login temporarily locked.'},
                    status=status.HTTP_429_TOO_MANY_REQUESTS
                )
            return Response(
                {'error': 'No active employee found matching the provided name and mobile number. Please contact your administrator.'},
                status=status.HTTP_404_NOT_FOUND
            )

        clear_failed_attempts('emp_login', lock_ident)
        now = timezone.now()

        # Check if OTP verification is disabled (direct Employee Identification login)
        if not getattr(settings, 'ENABLE_OTP_VERIFICATION', False):
            token_data = create_jwt_for_employee(employee, request=request)
            token_data['otp_required'] = False
            token_data['message'] = f'Welcome, {employee.full_name}!'

            record_security_event(
                action='EMPLOYEE_LOGIN',
                user_type='employee',
                actor_id=employee.employee_id,
                actor_name=employee.full_name,
                target_model='UserSession',
                target_id=token_data.get('session_id', ''),
                status_flag='success',
                details={'method': 'employee_identification'},
                request=request,
            )

            # Never emit dev_otp in production
            if getattr(settings, 'OTP_DEV_MODE', False) and not getattr(settings, 'IS_PRODUCTION_DEPLOYMENT', False):
                otp = generate_secure_otp()
                hashed = hash_otp(otp, norm_mobile)
                OTPVerification.objects.filter(mobile_number=norm_mobile, is_verified=False).delete()
                OTPVerification.objects.create(
                    mobile_number=norm_mobile,
                    otp_hash=hashed,
                    expires_at=now + timedelta(minutes=settings.OTP_EXPIRY_MINUTES),
                    attempts=0
                )
                token_data['dev_otp'] = otp

            response = Response(token_data, status=status.HTTP_200_OK)
            set_auth_cookies(response, token_data)
            return response

        # Cooldown check
        cooldown_window = now - timedelta(seconds=settings.OTP_COOLDOWN_SECONDS)
        recent_otp = OTPVerification.objects.filter(
            mobile_number=norm_mobile,
            created_at__gte=cooldown_window
        ).first()

        if recent_otp:
            return Response(
                {'error': f'Please wait {settings.OTP_COOLDOWN_SECONDS} seconds before requesting a new code.'},
                status=status.HTTP_429_TOO_MANY_REQUESTS
            )

        OTPVerification.objects.filter(mobile_number=norm_mobile, is_verified=False).delete()
        otp = generate_secure_otp()
        hashed = hash_otp(otp, norm_mobile)
        expires_at = now + timedelta(minutes=settings.OTP_EXPIRY_MINUTES)

        OTPVerification.objects.create(
            mobile_number=norm_mobile,
            otp_hash=hashed,
            expires_at=expires_at,
            attempts=0
        )

        send_sms_gateway(norm_mobile, otp)

        response_payload = {
            'message': 'A verification code has been dispatched to your registered mobile number.',
            'expires_in_minutes': settings.OTP_EXPIRY_MINUTES,
        }
        if getattr(settings, 'OTP_DEV_MODE', False) and not getattr(settings, 'IS_PRODUCTION_DEPLOYMENT', False):
            response_payload['dev_otp'] = otp

        return Response(response_payload, status=status.HTTP_200_OK)


class EmployeeVerifyOTPView(views.APIView):
    permission_classes = [permissions.AllowAny]
    throttle_classes = [OTPVerifyThrottle]

    def post(self, request):
        mobile_number = request.data.get('mobile_number', '').strip()
        otp = request.data.get('otp', '').strip()

        if not mobile_number or not otp:
            return Response(
                {'error': 'Mobile number and verification OTP are required.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        norm_mobile = normalize_mobile(mobile_number)
        ip_addr = get_client_ip(request)
        lock_ident = f"{ip_addr}:{norm_mobile}"
        locked, wait_secs = is_locked_out('otp_verify', lock_ident)
        if locked:
            return Response(
                {'error': f'Too many invalid OTP attempts. Try again in {wait_secs} seconds.'},
                status=status.HTTP_429_TOO_MANY_REQUESTS
            )

        now = timezone.now()
        otp_record = OTPVerification.objects.filter(
            mobile_number=norm_mobile,
            is_verified=False
        ).order_by('-created_at').first()

        if not otp_record:
            return Response(
                {'error': 'No active verification code found for this number. Please request a new code.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        if otp_record.expires_at < now:
            otp_record.delete()
            return Response(
                {'error': 'The verification code has expired. Please request a new code.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        if otp_record.attempts >= settings.OTP_MAX_ATTEMPTS:
            otp_record.delete()
            return Response(
                {'error': 'Maximum verification attempts exceeded. Please request a new code.'},
                status=status.HTTP_429_TOO_MANY_REQUESTS
            )

        if not verify_otp_hash(otp, norm_mobile, otp_record.otp_hash):
            otp_record.attempts += 1
            otp_record.save(update_fields=['attempts'])
            attempts, newly_locked = record_failed_attempt(
                'otp_verify',
                lock_ident,
                max_attempts=getattr(settings, 'LOGIN_MAX_FAILED_ATTEMPTS', 5),
                lockout_seconds=getattr(settings, 'LOGIN_LOCKOUT_SECONDS', 900),
            )
            record_security_event(
                action='OTP_VERIFY_FAILED',
                user_type='employee',
                status_flag='failure',
                details={'attempts': otp_record.attempts, 'locked_out': newly_locked},
                request=request,
                alert_severity='high' if newly_locked else None,
                alert_title='Repeated OTP verification failures detected' if newly_locked else None,
            )
            remaining = settings.OTP_MAX_ATTEMPTS - otp_record.attempts
            return Response(
                {'error': f'Invalid verification code. {max(0, remaining)} attempt(s) remaining.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        # Replay prevention: invalidate one-time OTP immediately
        with transaction.atomic():
            updated = OTPVerification.objects.filter(id=otp_record.id, is_verified=False).update(is_verified=True)
            if updated == 0:
                return Response(
                    {'error': 'This verification code has already been used.'},
                    status=status.HTTP_400_BAD_REQUEST
                )
            OTPVerification.objects.filter(mobile_number=norm_mobile).exclude(id=otp_record.id).delete()

        clear_failed_attempts('otp_verify', lock_ident)

        mobile_hmac = compute_lookup_hmac(norm_mobile, domain='employee.mobile')
        employee = Employee.objects.filter(is_active=True).filter(
            Q(mobile_hmac=mobile_hmac) | Q(mobile_number=norm_mobile)
        ).first()

        if not employee:
            return Response(
                {'error': 'Employee record not found or currently inactive.'},
                status=status.HTTP_404_NOT_FOUND
            )

        token_data = create_jwt_for_employee(employee, request=request)
        record_security_event(
            action='EMPLOYEE_LOGIN',
            user_type='employee',
            actor_id=employee.employee_id,
            actor_name=employee.full_name,
            target_model='UserSession',
            target_id=token_data.get('session_id', ''),
            status_flag='success',
            details={'method': 'otp_verified'},
            request=request,
        )

        response = Response(token_data, status=status.HTTP_200_OK)
        set_auth_cookies(response, token_data)
        return response


class LogoutView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        sid = getattr(request, '_auth_session_id', None)
        user = request.user
        role = getattr(user, 'role', 'system')
        if sid:
            UserSession.objects.filter(id=sid, is_revoked=False).update(
                is_revoked=True,
                revoked_at=timezone.now(),
                revoke_reason='user_logout',
            )
        record_security_event(
            action='USER_LOGOUT',
            user_type=role if role in ('admin', 'employee') else 'system',
            actor_id=str(getattr(user, 'employee_id', '') or getattr(user, 'id', '')),
            actor_name=getattr(user, 'full_name', '') or getattr(user, 'username', ''),
            target_model='UserSession',
            target_id=str(sid or ''),
            status_flag='success',
            request=request,
        )
        response = Response({'message': 'Logged out cleanly and session revoked.'}, status=status.HTTP_200_OK)
        clear_auth_cookies(response)
        return response


class LogoutAllView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        user = request.user
        role = getattr(user, 'role', None)
        now = timezone.now()
        revoked_count = 0
        if role == 'admin':
            revoked_count = UserSession.objects.filter(admin=user, is_revoked=False).update(
                is_revoked=True, revoked_at=now, revoke_reason='logout_all_devices'
            )
        elif role == 'employee':
            revoked_count = UserSession.objects.filter(employee=user, is_revoked=False).update(
                is_revoked=True, revoked_at=now, revoke_reason='logout_all_devices'
            )

        record_security_event(
            action='LOGOUT_ALL_DEVICES',
            user_type=role if role in ('admin', 'employee') else 'system',
            actor_id=str(getattr(user, 'employee_id', '') or getattr(user, 'id', '')),
            actor_name=getattr(user, 'full_name', '') or getattr(user, 'username', ''),
            target_model='UserSession',
            status_flag='success',
            details={'revoked_count': revoked_count},
            request=request,
        )
        response = Response(
            {'message': f'Revoked {revoked_count} active session(s).', 'revoked_count': revoked_count},
            status=status.HTTP_200_OK,
        )
        clear_auth_cookies(response)
        return response


class UserSessionViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = UserSessionSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        role = getattr(user, 'role', None)
        if role == 'admin':
            return UserSession.objects.filter(admin=user)
        if role == 'employee':
            return UserSession.objects.filter(employee=user)
        return UserSession.objects.none()

    @action(detail=True, methods=['post'])
    def revoke(self, request, pk=None):
        session = self.get_object()
        if not session.is_revoked:
            session.is_revoked = True
            session.revoked_at = timezone.now()
            session.revoke_reason = 'manual_revoke'
            session.save(update_fields=['is_revoked', 'revoked_at', 'revoke_reason'])
            user = request.user
            role = getattr(user, 'role', 'system')
            record_security_event(
                action='REVOKE_SESSION',
                user_type=role if role in ('admin', 'employee') else 'system',
                actor_id=str(getattr(user, 'employee_id', '') or getattr(user, 'id', '')),
                actor_name=getattr(user, 'full_name', '') or getattr(user, 'username', ''),
                target_model='UserSession',
                target_id=str(session.id),
                status_flag='success',
                request=request,
            )
        return Response({'message': 'Session revoked successfully.'}, status=status.HTTP_200_OK)


class AdminMFASetupView(views.APIView):
    permission_classes = [IsAdminRole]

    def post(self, request):
        admin = request.user
        secret = generate_totp_secret()
        encrypted_secret = encrypt_for_field(
            secret,
            model_name='AdminUser',
            field_name='mfa_secret',
            context_id=str(admin.id),
        )
        admin.mfa_secret_encrypted = encrypted_secret or ''
        admin.save(update_fields=['mfa_secret_encrypted'])
        uri = build_totp_uri(secret, admin.email or admin.username)
        record_security_event(
            action='ADMIN_MFA_SETUP_INIT',
            user_type='admin',
            actor_id=str(admin.id),
            actor_name=admin.username,
            status_flag='success',
            request=request,
        )
        return Response({
            'secret': secret,
            'otpauth_uri': uri,
            'provisioning_uri': uri,
            'mfa_enabled': bool(admin.mfa_enabled),
        })


class AdminMFAVerifyView(views.APIView):
    permission_classes = [IsAdminRole]

    def post(self, request):
        admin = request.user
        code = (request.data.get('code') or request.data.get('otp_code') or '').strip()
        if not admin.mfa_secret_encrypted:
            return Response({'error': 'Initialize MFA setup before verifying.'}, status=status.HTTP_400_BAD_REQUEST)
        secret = decrypt_for_field(
            admin.mfa_secret_encrypted,
            model_name='AdminUser',
            field_name='mfa_secret',
            context_id=str(admin.id),
        )
        step = verify_totp_code(secret, code, last_verified_step=admin.mfa_last_step)
        if step is None:
            return Response({'error': 'Invalid verification code.'}, status=status.HTTP_400_BAD_REQUEST)
        admin.mfa_enabled = True
        admin.mfa_last_step = step
        admin.save(update_fields=['mfa_enabled', 'mfa_last_step'])
        record_security_event(
            action='ADMIN_MFA_ENABLED',
            user_type='admin',
            actor_id=str(admin.id),
            actor_name=admin.username,
            status_flag='success',
            request=request,
        )
        return Response({'message': 'Multi-factor authentication enabled.', 'mfa_enabled': True})


class AdminMFADisableView(views.APIView):
    permission_classes = [IsAdminRole]

    def post(self, request):
        admin = request.user
        password = request.data.get('password', '')
        code = (request.data.get('code') or request.data.get('otp_code') or '').strip()
        if not password or not admin.check_password(password):
            return Response({'error': 'Valid administrator password is required.'}, status=status.HTTP_403_FORBIDDEN)
        if admin.mfa_enabled and admin.mfa_secret_encrypted:
            secret = decrypt_for_field(
                admin.mfa_secret_encrypted,
                model_name='AdminUser',
                field_name='mfa_secret',
                context_id=str(admin.id),
            )
            if verify_totp_code(secret, code, last_verified_step=admin.mfa_last_step) is None:
                return Response({'error': 'Valid MFA code is required to disable MFA.'}, status=status.HTTP_400_BAD_REQUEST)
        admin.mfa_enabled = False
        admin.mfa_secret_encrypted = ''
        admin.mfa_last_step = None
        admin.save(update_fields=['mfa_enabled', 'mfa_secret_encrypted', 'mfa_last_step'])
        record_security_event(
            action='ADMIN_MFA_DISABLED',
            user_type='admin',
            actor_id=str(admin.id),
            actor_name=admin.username,
            status_flag='success',
            request=request,
            alert_severity='medium',
            alert_title=f'MFA disabled for administrator {admin.username}',
        )
        return Response({'message': 'Multi-factor authentication disabled.', 'mfa_enabled': False})


class CurrentUserView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        user = request.user
        role = getattr(user, 'role', None)

        if role == 'admin':
            return Response({
                'role': 'admin',
                'user': {
                    'id': user.id,
                    'username': user.username,
                    'email': user.email,
                    'full_name': user.get_full_name() or user.username,
                    'is_staff': user.is_staff,
                    'admin_role': getattr(user, 'admin_role', 'poll_admin'),
                    'is_super_admin': getattr(user, 'admin_role', None) == 'super_admin' or bool(user.is_superuser),
                    'mfa_enabled': bool(getattr(user, 'mfa_enabled', False)),
                }
            })
        elif role == 'employee':
            return Response({
                'role': 'employee',
                'employee': {
                    'id': user.id,
                    'employee_id': user.employee_id,
                    'full_name': user.full_name,
                    'mobile_number': resolve_employee_mobile(user),
                    'mobile_masked': mask_mobile(resolve_employee_mobile(user)),
                    'email': resolve_employee_email(user),
                    'department': user.department.name if user.department else None,
                    'department_id': user.department.id if user.department else None,
                    'designation': user.designation,
                    'joining_date': str(user.joining_date),
                }
            })
        return Response({'error': 'Unknown identity'}, status=status.HTTP_400_BAD_REQUEST)


# ==========================================
# EMPLOYEE MANAGEMENT VIEWS (Admin only)
# ==========================================

class EmployeeViewSet(viewsets.ModelViewSet):
    queryset = Employee.objects.select_related('department').all()
    serializer_class = EmployeeSerializer
    permission_classes = [IsAdminRole]

    def get_queryset(self):
        qs = super().get_queryset()
        dept_id = self.request.query_params.get('department')
        status_param = (self.request.query_params.get('is_active') or '').strip().lower()
        search = self.request.query_params.get('search', '').strip()

        if dept_id:
            qs = qs.filter(department_id=dept_id)
        if status_param in ['true', 'false', '1', '0']:
            qs = qs.filter(is_active=status_param in ['true', '1'])
        if search:
            norm_search_mobile = normalize_mobile(search) if re.search(r'\d{7,}', search) else None
            q_filter = (
                Q(full_name__icontains=search) |
                Q(employee_id__icontains=search) |
                Q(mobile_number__icontains=search) |
                Q(email__icontains=search) |
                Q(designation__icontains=search)
            )
            if norm_search_mobile:
                m_hmac = compute_lookup_hmac(norm_search_mobile, domain='employee.mobile')
                if m_hmac:
                    q_filter |= Q(mobile_hmac=m_hmac)
            if '@' in search:
                e_hmac = compute_lookup_hmac(search.lower(), domain='employee.email')
                if e_hmac:
                    q_filter |= Q(email_hmac=e_hmac)
            qs = qs.filter(q_filter)
        return qs

    def perform_create(self, serializer):
        mobile = normalize_mobile(serializer.validated_data.get('mobile_number', ''))
        serializer.validated_data['mobile_number'] = mobile
        instance = serializer.save()
        record_security_event(
            action='CREATE_EMPLOYEE',
            user_type='admin',
            actor_id=str(self.request.user.id),
            actor_name=self.request.user.username,
            target_model='Employee',
            target_id=instance.employee_id,
            details={'full_name': instance.full_name, 'mobile_masked': mask_mobile(mobile)},
            request=self.request,
        )

    def perform_update(self, serializer):
        if 'mobile_number' in serializer.validated_data:
            serializer.validated_data['mobile_number'] = normalize_mobile(serializer.validated_data['mobile_number'])
        instance = serializer.save()
        record_security_event(
            action='UPDATE_EMPLOYEE',
            user_type='admin',
            actor_id=str(self.request.user.id),
            actor_name=self.request.user.username,
            target_model='Employee',
            target_id=instance.employee_id,
            details={'full_name': instance.full_name},
            request=self.request,
        )

    @action(detail=True, methods=['patch'])
    def status(self, request, pk=None):
        employee = self.get_object()
        new_status = request.data.get('is_active')
        if new_status is None:
            new_status = not employee.is_active
        employee.is_active = bool(new_status)
        employee.save(update_fields=['is_active', 'updated_at'])

        record_security_event(
            action='TOGGLE_EMPLOYEE_STATUS',
            user_type='admin',
            actor_id=str(request.user.id),
            actor_name=request.user.username,
            target_model='Employee',
            target_id=employee.employee_id,
            details={'is_active': employee.is_active},
            request=request,
        )
        return Response(EmployeeSerializer(employee).data)

    @action(detail=False, methods=['post'], url_path='bulk-import')
    def bulk_import(self, request):
        file = request.FILES.get('file')
        if not file:
            return Response({'error': 'No file uploaded'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            validate_uploaded_excel(file)
            wb = openpyxl.load_workbook(file, read_only=True, data_only=True)
            sheet = wb.active
            rows = []
            for idx, row in enumerate(sheet.iter_rows(values_only=True)):
                if idx > MAX_BULK_IMPORT_ROWS:
                    return Response(
                        {'error': f'Excel file exceeds the maximum allowed limit of {MAX_BULK_IMPORT_ROWS} rows.'},
                        status=status.HTTP_400_BAD_REQUEST
                    )
                rows.append(row)

            if len(rows) < 2:
                return Response({'error': 'Excel file contains no data rows.'}, status=status.HTTP_400_BAD_REQUEST)

            headers = [str(h).strip().lower().replace(' ', '_') if h else '' for h in rows[0]]
            created_count = 0
            errors = []

            dept_cache = {d.name.lower(): d for d in Department.objects.all()}

            for idx, row in enumerate(rows[1:], start=2):
                data = dict(zip(headers, row))
                emp_id = str(data.get('employee_id', '') or '').strip()
                name = str(data.get('full_name', '') or data.get('name', '') or '').strip()
                mobile = str(data.get('mobile_number', '') or data.get('mobile', '') or '').strip()
                email = str(data.get('email', '') or '').strip() or None
                dept_name = str(data.get('department', '') or '').strip()
                designation = str(data.get('designation', '') or '').strip()

                if not emp_id or not name or not mobile:
                    errors.append(f"Row {idx}: Employee ID, Name, and Mobile Number are required.")
                    continue

                norm_mobile = normalize_mobile(mobile)
                mobile_hmac = compute_lookup_hmac(norm_mobile, domain='employee.mobile')

                # Check unique employee_id
                if Employee.objects.filter(employee_id__iexact=emp_id).exists():
                    errors.append(f"Row {idx}: Employee ID '{emp_id}' already exists.")
                    continue

                # Check unique mobile via HMAC or plaintext fallback
                mobile_q = Q(mobile_hmac=mobile_hmac) if mobile_hmac else Q(mobile_number=norm_mobile)
                if mobile_hmac:
                    mobile_q |= Q(mobile_number=norm_mobile)
                if Employee.objects.filter(mobile_q).exists():
                    errors.append(f"Row {idx}: Mobile number '{mask_mobile(norm_mobile)}' already exists.")
                    continue

                # Resolve department
                dept = None
                if dept_name:
                    dept = dept_cache.get(dept_name.lower())
                    if not dept:
                        dept = Department.objects.create(name=dept_name, code=dept_name[:3].upper())
                        dept_cache[dept_name.lower()] = dept

                Employee.objects.create(
                    employee_id=emp_id,
                    full_name=name,
                    mobile_number=norm_mobile,
                    email=email,
                    department=dept,
                    designation=designation,
                    is_active=True
                )
                created_count += 1

            record_security_event(
                action='BULK_IMPORT_EMPLOYEES',
                user_type='admin',
                actor_id=str(request.user.id),
                actor_name=request.user.username,
                target_model='Employee',
                details={'created_count': created_count, 'error_count': len(errors)},
                request=request,
            )

            return Response({
                'message': f'Successfully imported {created_count} employee(s).',
                'created_count': created_count,
                'errors': errors
            })

        except FileSecurityError as e:
            record_security_event(
                action='BULK_IMPORT_REJECTED',
                user_type='admin',
                actor_id=str(request.user.id),
                actor_name=request.user.username,
                target_model='Employee',
                status_flag='blocked',
                details={'reason': str(e)},
                request=request,
                alert_severity='medium',
                alert_title='Malicious or invalid Excel upload rejected',
            )
            return Response({'error': str(e)}, status=status.HTTP_400_BAD_REQUEST)
        except Exception:
            return Response({'error': 'Failed to process uploaded Excel file.'}, status=status.HTTP_400_BAD_REQUEST)

    @action(detail=False, methods=['get'], url_path='export', throttle_classes=[SensitiveExportThrottle])
    def export_excel(self, request):
        qs = self.get_queryset()
        wb = openpyxl.Workbook()
        ws = wb.active
        ws.title = "Employees"

        headers = ['Employee ID', 'Full Name', 'Mobile Number', 'Email', 'Department', 'Designation', 'Status', 'Joining Date (DD-MM-YYYY)']
        ws.append(headers)

        reveal_pii = (request.query_params.get('reveal_pii') or '').lower() == 'true'
        is_super = getattr(request.user, 'admin_role', None) == 'super_admin' or bool(getattr(request.user, 'is_superuser', False))
        include_raw_pii = reveal_pii and is_super

        for emp in qs:
            joining_str = emp.joining_date.strftime('%d-%m-%Y') if emp.joining_date else '—'
            resolved_mobile = resolve_employee_mobile(emp)
            resolved_email = resolve_employee_email(emp) or ''
            mobile_val = resolved_mobile.replace('+91', '').replace('+', '') if include_raw_pii else mask_mobile(resolved_mobile)
            ws.append([
                sanitize_spreadsheet_cell(emp.employee_id),
                sanitize_spreadsheet_cell(emp.full_name),
                sanitize_spreadsheet_cell(mobile_val),
                sanitize_spreadsheet_cell(resolved_email if include_raw_pii else ('***' if resolved_email else '')),
                sanitize_spreadsheet_cell(emp.department.name if emp.department else ''),
                sanitize_spreadsheet_cell(emp.designation),
                'Active' if emp.is_active else 'Inactive',
                joining_str
            ])

        record_security_event(
            action='EXPORT_EMPLOYEES_EXCEL',
            user_type='admin',
            actor_id=str(request.user.id),
            actor_name=request.user.username,
            target_model='Employee',
            details={'row_count': qs.count(), 'reveal_pii': include_raw_pii},
            request=request,
            alert_severity='high' if include_raw_pii else 'medium',
            alert_title=f'Employee directory exported by {request.user.username}',
        )

        buffer = io.BytesIO()
        wb.save(buffer)
        buffer.seek(0)

        response = HttpResponse(
            buffer.getvalue(),
            content_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        )
        response['Content-Disposition'] = 'attachment; filename="SG_ONE_Employees.xlsx"'
        return response


# ==========================================
# DEPARTMENT MANAGEMENT
# ==========================================

class DepartmentViewSet(viewsets.ModelViewSet):
    queryset = Department.objects.annotate(employee_count=Count('employees', filter=Q(employees__is_active=True))).order_by('name')
    serializer_class = DepartmentSerializer

    def get_permissions(self):
        if self.action in ['list', 'retrieve']:
            return [permissions.IsAuthenticated()]
        return [IsAdminRole()]

    def perform_create(self, serializer):
        dept = serializer.save()
        AuditLog.objects.create(
            action='CREATE_DEPARTMENT',
            user_type='admin',
            actor_name=self.request.user.username,
            target_model='Department',
            target_id=str(dept.id),
            details={'name': dept.name, 'code': dept.code}
        )


# ==========================================
# POLL CATEGORIES
# ==========================================

class PollCategoryViewSet(viewsets.ModelViewSet):
    queryset = PollCategory.objects.all()
    serializer_class = PollCategorySerializer

    def get_permissions(self):
        if self.action in ['list', 'retrieve']:
            return [permissions.IsAuthenticated()]
        return [IsAdminRole()]

    def create(self, request, *args, **kwargs):
        name = request.data.get('name', '').strip()
        if not name:
            return Response({'error': 'Category name is required.'}, status=status.HTTP_400_BAD_REQUEST)

        # Check if already exists case-insensitively to prevent duplicates
        existing = PollCategory.objects.filter(name__iexact=name).first()
        if existing:
            serializer = self.get_serializer(existing)
            return Response(serializer.data, status=status.HTTP_200_OK)

        return super().create(request, *args, **kwargs)


# ==========================================
# POLL MANAGEMENT & VOTING
# ==========================================

class PollViewSet(viewsets.ModelViewSet):
    serializer_class = PollSerializer

    def get_permissions(self):
        if self.action == 'vote':
            return [IsEmployeeRole()]
        if self.action in ['list', 'retrieve', 'results']:
            return [permissions.IsAuthenticated()]
        return [IsAdminRole()]

    def get_queryset(self):
        user = self.request.user
        role = getattr(user, 'role', None)

        # Update dynamic statuses for active/scheduled polls
        now = timezone.now()
        Poll.objects.filter(status='active', end_datetime__lte=now).update(status='closed')
        Poll.objects.filter(status='scheduled', start_datetime__lte=now, end_datetime__gt=now).update(status='active')

        qs = Poll.objects.prefetch_related('options', 'targets', 'category').all()

        if role == 'admin':
            status_param = self.request.query_params.get('status')
            category_param = self.request.query_params.get('category')
            search = self.request.query_params.get('search')
            if status_param:
                qs = qs.filter(status=status_param)
            if category_param:
                qs = qs.filter(category_id=category_param)
            if search:
                qs = qs.filter(Q(title__icontains=search) | Q(description__icontains=search))
            return qs

        elif role == 'employee':
            emp = user
            dept_id = emp.department_id

            # Filter polls targeted to all, employee's department, specifically shared, or all except restricted employees
            excluded_poll_ids = PollTarget.objects.filter(employee_id=emp.id).values('poll_id')
            qs = qs.filter(
                status__in=['active', 'closed']
            ).filter(
                Q(target_audience='all') |
                Q(target_audience='department', targets__department_id=dept_id) |
                Q(target_audience='selected_employees', targets__employee_id=emp.id) |
                (Q(target_audience='excluded_employees') & ~Q(id__in=excluded_poll_ids))
            ).distinct()

            filter_type = self.request.query_params.get('filter')  # 'active', 'pending', 'voted', 'completed'
            if filter_type == 'active':
                qs = qs.filter(status='active')
            elif filter_type == 'closed':
                qs = qs.filter(status='closed')

            return qs

        return qs.none()

    def _sync_poll_notifications(self, poll, skip_existing=False):
        """Send poll notifications strictly to eligible employees and prune newly restricted ones."""
        eligible_employees = list(get_eligible_employees_queryset(poll))
        eligible_ids = [emp.id for emp in eligible_employees]
        poll_link = f"/employee/polls/{poll.id}"

        # Remove stale notifications for employees who are no longer eligible
        Notification.objects.filter(link=poll_link).exclude(recipient_employee_id__in=eligible_ids).delete()

        existing_emp_ids = set()
        if skip_existing and eligible_ids:
            existing_emp_ids = set(
                Notification.objects.filter(
                    link=poll_link,
                    recipient_employee_id__in=eligible_ids,
                ).values_list('recipient_employee_id', flat=True)
            )

        kolkata_tz = zoneinfo.ZoneInfo('Asia/Kolkata')
        deadline_ist = poll.end_datetime.astimezone(kolkata_tz).strftime('%d-%m-%Y %I:%M %p IST') if poll.end_datetime else 'N/A'
        notifs = [
            Notification(
                recipient_employee=emp,
                title=f"New Poll: {poll.title}",
                message=f"You are invited to vote in '{poll.title}'. Deadline: {deadline_ist}.",
                notification_type='poll_new',
                link=poll_link
            )
            for emp in eligible_employees
            if emp.id not in existing_emp_ids
        ]
        if notifs:
            Notification.objects.bulk_create(notifs, ignore_conflicts=True)
        return len(eligible_employees)

    def perform_update(self, serializer):
        poll = serializer.save()
        if poll.status == 'active':
            self._sync_poll_notifications(poll, skip_existing=True)

    @action(detail=True, methods=['post'])
    def publish(self, request, pk=None):
        poll = self.get_object()
        now = timezone.now()

        if poll.status == 'closed':
            return Response(
                {'error': 'Closed polls cannot be published directly. Reopen the poll with a new deadline instead.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        if not poll.end_datetime or poll.end_datetime <= now:
            return Response(
                {'error': 'Cannot activate or publish this poll because its end date and time has already passed.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        force_active = bool(request.data.get('force_active', False))
        if not force_active and poll.start_datetime and poll.start_datetime >= poll.end_datetime:
            return Response(
                {'error': 'Start date and time must be earlier than end date and time.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        update_fields = ['status', 'updated_at']
        if force_active or poll.start_datetime <= now:
            if force_active and poll.start_datetime > now:
                poll.start_datetime = now
                update_fields.append('start_datetime')
            poll.status = 'active'
        else:
            poll.status = 'scheduled'
        poll.save(update_fields=update_fields)

        eligible_count = self._sync_poll_notifications(poll, skip_existing=False)

        AuditLog.objects.create(
            action='PUBLISH_POLL',
            user_type='admin',
            actor_name=request.user.username,
            target_model='Poll',
            target_id=str(poll.id),
            details={'title': poll.title, 'status': poll.status, 'eligible_count': eligible_count}
        )

        return Response(PollSerializer(poll, context={'request': request}).data)

    @action(detail=True, methods=['post'])
    def close(self, request, pk=None):
        poll = self.get_object()
        if poll.status == 'closed':
            return Response(
                {'error': 'This poll is already closed.'},
                status=status.HTTP_400_BAD_REQUEST
            )
        if poll.status not in ('active', 'scheduled'):
            return Response(
                {'error': 'Only active or scheduled polls can be closed early.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        now = timezone.now()
        poll.status = 'closed'
        update_fields = ['status', 'updated_at']
        if poll.end_datetime and poll.end_datetime > now and (not poll.start_datetime or poll.start_datetime <= now):
            poll.end_datetime = now
            update_fields.append('end_datetime')
        poll.save(update_fields=update_fields)

        AuditLog.objects.create(
            action='CLOSE_POLL',
            user_type='admin',
            actor_name=request.user.username,
            target_model='Poll',
            target_id=str(poll.id),
            details={'title': poll.title, 'closed_early': True}
        )
        return Response(PollSerializer(poll, context={'request': request}).data)

    @action(detail=True, methods=['post'], permission_classes=[IsAdminRole])
    def reopen(self, request, pk=None):
        poll = self.get_object()
        new_end_str = request.data.get('end_datetime')
        if new_end_str:
            poll.end_datetime = new_end_str
        else:
            poll.end_datetime = timezone.now() + timedelta(days=7)
        poll.status = 'active'
        poll.save(update_fields=['status', 'end_datetime', 'updated_at'])

        AuditLog.objects.create(
            action='REOPEN_POLL',
            user_type='admin',
            actor_name=request.user.username,
            target_model='Poll',
            target_id=str(poll.id),
            details={'title': poll.title, 'new_end': str(poll.end_datetime)}
        )
        return Response(PollSerializer(poll, context={'request': request}).data)

    @action(detail=True, methods=['post'])
    def duplicate(self, request, pk=None):
        original = self.get_object()
        new_poll = Poll.objects.create(
            title=f"{original.title} (Copy)",
            description=original.description,
            category=original.category,
            start_datetime=timezone.now(),
            end_datetime=timezone.now() + timedelta(days=7),
            voting_type=original.voting_type,
            target_audience=original.target_audience,
            anonymous_voting=original.anonymous_voting,
            allow_comments=original.allow_comments,
            results_visibility=original.results_visibility,
            status='draft',
            created_by=request.user if getattr(request.user, 'role', None) == 'admin' else None
        )

        for opt in original.options.all():
            PollOption.objects.create(poll=new_poll, text=opt.text, order=opt.order)

        for target in original.targets.all():
            PollTarget.objects.create(
                poll=new_poll,
                department=target.department,
                employee=target.employee
            )

        return Response(PollSerializer(new_poll, context={'request': request}).data, status=status.HTTP_201_CREATED)

    def perform_destroy(self, instance):
        title = instance.title
        status_val = instance.status
        instance_id = instance.id
        instance.delete()
        if hasattr(self.request, 'user') and getattr(self.request.user, 'role', None) == 'admin':
            AuditLog.objects.create(
                action='DELETE_POLL',
                user_type='admin',
                actor_name=self.request.user.username,
                target_model='Poll',
                target_id=str(instance_id),
                details={'title': title, 'status': status_val}
            )

    @action(detail=True, methods=['post'], permission_classes=[IsEmployeeRole])
    def vote(self, request, pk=None):
        """
        Record employee vote with strict atomic transaction and duplicate prevention.
        Handles both anonymous and non-anonymous voting securely.
        """
        poll = self.get_object()
        employee = request.user
        now = timezone.now()

        # 1. Status validation
        if poll.status != 'active' or poll.end_datetime <= now or poll.start_datetime > now:
            if poll.status == 'active' and poll.end_datetime <= now:
                poll.status = 'closed'
                poll.save(update_fields=['status', 'updated_at'])
            return Response(
                {'error': 'This poll has closed as the voting deadline has expired. Submissions are no longer accepted.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        # 2. Eligibility validation
        if not is_employee_eligible_for_poll(poll, employee):
            return Response({'error': 'You are not eligible to vote in this poll.'}, status=status.HTTP_403_FORBIDDEN)

        # 3. Input payload validation
        selected_option_ids = request.data.get('option_ids', [])
        if not selected_option_ids and request.data.get('option_id'):
            selected_option_ids = [request.data.get('option_id')]

        rating_value = request.data.get('rating_value')

        if not selected_option_ids and not rating_value:
            return Response({'error': 'Please select an option to submit your vote.'}, status=status.HTTP_400_BAD_REQUEST)

        # Voting type limits
        if poll.voting_type in ['single_choice', 'yes_no'] and len(selected_option_ids) != 1:
            return Response({'error': 'Please select exactly one option.'}, status=status.HTTP_400_BAD_REQUEST)

        if poll.voting_type == 'rating':
            if rating_value is None or not (1 <= int(rating_value) <= 10):
                return Response({'error': 'Please provide a rating value between 1 and 10.'}, status=status.HTTP_400_BAD_REQUEST)

        # Validate that selected options belong to this poll
        valid_options = list(poll.options.filter(id__in=selected_option_ids))
        if len(valid_options) != len(selected_option_ids):
            return Response({'error': 'One or more selected options are invalid for this poll.'}, status=status.HTTP_400_BAD_REQUEST)

        # 4. Atomic vote submission
        try:
            with transaction.atomic():
                # Duplicate check within transaction
                if poll.anonymous_voting:
                    if AnonymousParticipation.objects.filter(poll=poll, employee=employee).exists():
                        return Response({'error': 'You have already voted in this poll.'}, status=status.HTTP_400_BAD_REQUEST)

                    # Create participation record (separate from selection!)
                    AnonymousParticipation.objects.create(poll=poll, employee=employee)

                    # Create selections with NO reference to employee or vote record
                    for opt in valid_options:
                        VoteSelection.objects.create(
                            poll=poll,
                            vote=None,
                            option=opt,
                            rating_value=rating_value if poll.voting_type == 'rating' else None
                        )
                else:
                    if Vote.objects.filter(poll=poll, employee=employee).exists():
                        return Response({'error': 'You have already voted in this poll.'}, status=status.HTTP_400_BAD_REQUEST)

                    vote_record = Vote.objects.create(
                        poll=poll,
                        employee=employee,
                        ip_address=get_client_ip(request)
                    )

                    for opt in valid_options:
                        VoteSelection.objects.create(
                            poll=poll,
                            vote=vote_record,
                            option=opt,
                            rating_value=rating_value if poll.voting_type == 'rating' else None
                        )

            # Notification for employee
            Notification.objects.create(
                recipient_employee=employee,
                title="Vote Recorded Successfully",
                message=f"Your vote for '{poll.title}' was successfully recorded.",
                notification_type='vote_confirmed',
                link=f"/employee/polls/{poll.id}"
            )

            # Audit log (never record ballot choice/selection)
            record_security_event(
                action='CAST_VOTE',
                user_type='employee',
                actor_id=employee.employee_id,
                actor_name=employee.full_name,
                target_model='Poll',
                target_id=str(poll.id),
                details={'anonymous': poll.anonymous_voting},
                request=request,
            )

            return Response({
                'message': 'Your vote has been submitted successfully!',
                'poll_id': poll.id,
                'has_voted': True
            }, status=status.HTTP_201_CREATED)

        except Exception as e:
            return Response({'error': f'Failed to record vote: {str(e)}'}, status=status.HTTP_400_BAD_REQUEST)

    @action(detail=True, methods=['get'])
    def results(self, request, pk=None):
        """
        Return option-wise vote counts, percentage, winner, and participation statistics.
        Enforces visibility rules and anonymous identity privacy.
        """
        poll = self.get_object()
        user = request.user
        role = getattr(user, 'role', None)

        if role == 'admin':
            pass
        elif role == 'employee':
            vis = poll.results_visibility
            is_closed = (poll.status == 'closed') or (poll.end_datetime and timezone.now() >= poll.end_datetime)
            if vis == 'admin_only':
                return Response(
                    {'error': 'Poll results are confidential and restricted to administrators only.'},
                    status=status.HTTP_403_FORBIDDEN
                )
            elif vis == 'always':
                pass
            elif vis == 'after_closing':
                if not is_closed:
                    return Response(
                        {'error': 'Poll results will be visible only after the voting period concludes.'},
                        status=status.HTTP_403_FORBIDDEN
                    )
            elif vis == 'after_voting':
                if poll.anonymous_voting:
                    voted = AnonymousParticipation.objects.filter(poll=poll, employee=user).exists()
                else:
                    voted = Vote.objects.filter(poll=poll, employee=user).exists()
                if not (voted or is_closed):
                    return Response(
                        {'error': 'Poll results will be visible after submitting your vote.'},
                        status=status.HTTP_403_FORBIDDEN
                    )
        else:
            return Response({'error': 'Unauthorized'}, status=status.HTTP_401_UNAUTHORIZED)

        # Calculate votes per option
        total_selections = VoteSelection.objects.filter(poll=poll).count()
        options_data = []

        for opt in poll.options.all():
            v_count = VoteSelection.objects.filter(poll=poll, option=opt).count()
            pct = round((v_count / total_selections * 100), 1) if total_selections > 0 else 0.0
            options_data.append({
                'id': opt.id,
                'text': opt.text,
                'order': opt.order,
                'vote_count': v_count,
                'percentage': pct
            })

        max_votes = max((o['vote_count'] for o in options_data), default=0)
        leaders = [o for o in options_data if o['vote_count'] == max_votes and max_votes > 0]
        is_tie = len(leaders) > 1
        winner = leaders[0] if len(leaders) == 1 else None

        # Participation counts
        if poll.anonymous_voting:
            participants_count = AnonymousParticipation.objects.filter(poll=poll).count()
        else:
            participants_count = Vote.objects.filter(poll=poll).count()

        eligible_count = PollSerializer(poll).get_eligible_count(poll)
        participation_rate = round((participants_count / eligible_count * 100), 1) if eligible_count > 0 else 0.0

        # Department-wise breakdown (if non-anonymous and admin)
        department_breakdown = []
        if role == 'admin' and not poll.anonymous_voting:
            dept_counts = (
                Vote.objects.filter(poll=poll)
                .values('employee__department__name')
                .annotate(count=Count('id'))
                .order_by('-count')
            )
            department_breakdown = [
                {'department': item['employee__department__name'] or 'Unassigned', 'count': item['count']}
                for item in dept_counts
            ]

        # Rating poll statistics
        rating_stats = None
        if poll.voting_type == 'rating':
            ratings = VoteSelection.objects.filter(poll=poll, rating_value__isnull=False).values_list('rating_value', flat=True)
            if ratings:
                avg_rating = round(sum(ratings) / len(ratings), 2)
                rating_stats = {
                    'average_rating': avg_rating,
                    'total_ratings': len(ratings),
                    'distribution': {i: list(ratings).count(i) for i in range(1, 11)}
                }

        # Voters & Remaining Voters lists for Admin inspection
        voters = []
        remaining_voters = []
        kolkata_tz = zoneinfo.ZoneInfo('Asia/Kolkata')
        if role == 'admin':
            reveal_pii_req = (request.query_params.get('reveal_pii') or '').lower() == 'true'
            is_super = getattr(user, 'admin_role', None) == 'super_admin' or bool(getattr(user, 'is_superuser', False))
            show_raw_mobile = reveal_pii_req and is_super
            if reveal_pii_req and not is_super:
                return Response(
                    {'error': 'Only a Super Admin may reveal unmasked employee PII in poll results.'},
                    status=status.HTTP_403_FORBIDDEN,
                )
            if show_raw_mobile:
                record_security_event(
                    action='REVEAL_VOTER_PII',
                    user_type='admin',
                    actor_id=str(user.id),
                    actor_name=user.username,
                    target_model='Poll',
                    target_id=str(poll.id),
                    details={'poll_title': poll.title},
                    request=request,
                    alert_severity='medium',
                    alert_title=f'Admin {user.username} revealed unmasked voter phone numbers on poll #{poll.id}',
                )

            def _fmt_emp_mobile(emp_obj):
                resolved = resolve_employee_mobile(emp_obj)
                if show_raw_mobile:
                    return (resolved or '').replace('+91', '').replace('+', '')
                return mask_mobile(resolved)

            if not poll.anonymous_voting:
                votes = Vote.objects.filter(poll=poll).select_related('employee', 'employee__department').prefetch_related('selections__option')
                for v in votes:
                    selected_opts = [s.option.text for s in v.selections.all() if s.option]
                    if poll.voting_type == 'rating':
                        ratings = [str(s.rating_value) for s in v.selections.all() if s.rating_value is not None]
                        if ratings:
                            selected_opts = [f"Rating: {r}/10" for r in ratings]
                    
                    v_dt = v.created_at
                    if timezone.is_aware(v_dt):
                        v_dt = v_dt.astimezone(kolkata_tz)
                    else:
                        v_dt = timezone.make_aware(v_dt, zoneinfo.ZoneInfo('UTC')).astimezone(kolkata_tz)

                    voters.append({
                        'vote_id': v.id,
                        'employee_pk': v.employee.id,
                        'employee_id': v.employee.employee_id,
                        'employee_name': v.employee.full_name,
                        'mobile_number': _fmt_emp_mobile(v.employee),
                        'department': v.employee.department.name if v.employee.department else '—',
                        'selections': selected_opts,
                        'voted_at': v_dt.strftime('%d-%m-%Y %I:%M:%S %p'),
                    })
            else:
                anons = AnonymousParticipation.objects.filter(poll=poll).select_related('employee', 'employee__department')
                for ap in anons:
                    ap_dt = ap.voted_at
                    if timezone.is_aware(ap_dt):
                        ap_dt = ap_dt.astimezone(kolkata_tz)
                    else:
                        ap_dt = timezone.make_aware(ap_dt, zoneinfo.ZoneInfo('UTC')).astimezone(kolkata_tz)

                    voters.append({
                        'employee_pk': ap.employee.id,
                        'employee_id': ap.employee.employee_id,
                        'employee_name': ap.employee.full_name,
                        'mobile_number': _fmt_emp_mobile(ap.employee),
                        'department': ap.employee.department.name if ap.employee.department else '—',
                        'selections': ['Confidential (Anonymous Ballot)'],
                        'voted_at': ap_dt.strftime('%d-%m-%Y %I:%M:%S %p'),
                    })

            # Remaining eligible voters who have not yet voted
            eligible_qs = get_eligible_employees_queryset(poll)

            if poll.anonymous_voting:
                voted_emp_ids = set(AnonymousParticipation.objects.filter(poll=poll).values_list('employee_id', flat=True))
            else:
                voted_emp_ids = set(Vote.objects.filter(poll=poll).values_list('employee_id', flat=True))

            remaining_emps = list(eligible_qs.exclude(id__in=voted_emp_ids).order_by('employee_id'))
            rem_emp_codes = [e.employee_id for e in remaining_emps if e.employee_id]
            login_map = {}
            if rem_emp_codes:
                login_logs = (
                    AuditLog.objects.filter(
                        action='EMPLOYEE_LOGIN',
                        user_type='employee',
                        actor_id__in=rem_emp_codes
                    )
                    .values('actor_id')
                    .annotate(last_login=Max('timestamp'))
                )
                for entry in login_logs:
                    login_map[(entry['actor_id'] or '').upper()] = entry['last_login']

            for emp in remaining_emps:
                ll_dt = login_map.get((emp.employee_id or '').upper())
                if ll_dt:
                    if timezone.is_aware(ll_dt):
                        ll_dt = ll_dt.astimezone(kolkata_tz)
                    else:
                        ll_dt = timezone.make_aware(ll_dt, zoneinfo.ZoneInfo('UTC')).astimezone(kolkata_tz)
                    last_login_str = ll_dt.strftime('%d-%m-%Y %I:%M:%S %p')
                else:
                    last_login_str = None

                remaining_voters.append({
                    'employee_pk': emp.id,
                    'employee_id': emp.employee_id,
                    'employee_name': emp.full_name,
                    'mobile_number': _fmt_emp_mobile(emp),
                    'is_active': emp.is_active,
                    'status': 'Active' if emp.is_active else 'Inactive',
                    'last_login': last_login_str,
                })

        return Response({
            'poll_id': poll.id,
            'title': poll.title,
            'anonymous_voting': poll.anonymous_voting,
            'voting_type': poll.voting_type,
            'total_participants': participants_count,
            'total_eligible': eligible_count,
            'participation_rate': participation_rate,
            'total_selections': total_selections,
            'options': options_data,
            'winner': winner,
            'leaders': leaders,
            'is_tie': is_tie,
            'department_breakdown': department_breakdown,
            'rating_stats': rating_stats,
            'voters': voters,
            'remaining_voters': remaining_voters,
        })

    @action(detail=True, methods=['post'], url_path='reset-vote', permission_classes=[IsAdminRole])
    def reset_vote(self, request, pk=None):
        """
        Admin resets a specific employee's vote for this poll.
        Deletes prior records (Vote and VoteSelections, or AnonymousParticipation)
        so the employee can re-submit their vote.
        """
        poll = self.get_object()
        employee_id = request.data.get('employee_id')
        if not employee_id:
            return Response({'error': 'employee_id is required.'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            employee = Employee.objects.get(id=employee_id)
        except Employee.DoesNotExist:
            return Response({'error': 'Employee not found.'}, status=status.HTTP_404_NOT_FOUND)

        with transaction.atomic():
            deleted_count = 0
            if poll.anonymous_voting:
                anon_recs = AnonymousParticipation.objects.filter(poll=poll, employee=employee)
                deleted_count = anon_recs.count()
                anon_recs.delete()
            else:
                votes = Vote.objects.filter(poll=poll, employee=employee)
                deleted_count = votes.count()
                for v in votes:
                    v.selections.all().delete()
                votes.delete()

            # Create notification for employee
            Notification.objects.create(
                recipient_employee=employee,
                title="Vote Reset: Re-submission Enabled",
                message=f"The administrator has reset your previous vote on '{poll.title}'. You are now eligible to re-submit your vote.",
                notification_type='system',
                link=f"/employee/polls/{poll.id}"
            )

            # Audit log
            record_security_event(
                action='ADMIN_RESET_VOTE',
                user_type='admin',
                actor_id=str(request.user.id),
                actor_name=request.user.username,
                target_model='Poll',
                target_id=str(poll.id),
                details={
                    'employee_id': employee.employee_id,
                    'employee_name': employee.full_name,
                    'poll_title': poll.title,
                },
                request=request,
            )

        return Response({
            'message': f"Vote for {employee.full_name} has been reset. The employee can now re-submit their vote.",
            'employee_id': employee.id,
            'deleted_count': deleted_count
        }, status=status.HTTP_200_OK)


# ==========================================
# COMMENTS & VOTING HISTORY
# ==========================================

class PollCommentViewSet(viewsets.ModelViewSet):
    serializer_class = PollCommentSerializer
    permission_classes = [permissions.IsAuthenticated]
    http_method_names = ['get', 'post', 'delete', 'head', 'options']

    def get_queryset(self):
        poll_id = self.request.query_params.get('poll')
        user = self.request.user
        role = getattr(user, 'role', None)

        if self.action == 'destroy' and not poll_id:
            if role == 'admin':
                return PollComment.objects.all()
            if role == 'employee':
                return PollComment.objects.filter(employee=user)
            return PollComment.objects.none()

        if not poll_id:
            return PollComment.objects.none()
        if role == 'employee':
            poll = Poll.objects.filter(id=poll_id).first()
            if not poll or not is_employee_eligible_for_poll(poll, user):
                return PollComment.objects.none()
        return PollComment.objects.filter(poll_id=poll_id)

    def perform_create(self, serializer):
        user = self.request.user
        poll_id = self.request.data.get('poll')
        poll = Poll.objects.get(id=poll_id)

        if getattr(user, 'role', None) == 'employee' and not is_employee_eligible_for_poll(poll, user):
            raise PermissionDenied('You do not have access to comment on this poll.')

        is_anon = self.request.data.get('is_anonymous', False) or poll.anonymous_voting

        author_name = "Anonymous Employee" if is_anon else (
            user.full_name if getattr(user, 'role', None) == 'employee' else user.username
        )

        serializer.save(
            poll=poll,
            employee=user if (getattr(user, 'role', None) == 'employee' and not is_anon) else None,
            author_name=author_name,
            is_anonymous=is_anon
        )

    def perform_destroy(self, instance):
        user = self.request.user
        role = getattr(user, 'role', None)
        if role != 'admin' and instance.employee_id != getattr(user, 'id', None):
            raise PermissionDenied('You can only delete your own comments.')
        comment_id = instance.id
        poll_id = instance.poll_id
        instance.delete()
        record_security_event(
            action='DELETE_POLL_COMMENT',
            user_type=role or 'employee',
            actor_id=str(getattr(user, 'id', '')),
            actor_name=getattr(user, 'username', None) or getattr(user, 'full_name', ''),
            target_model='PollComment',
            target_id=str(comment_id),
            details={'poll_id': poll_id},
            request=self.request,
        )


class VotingHistoryView(views.APIView):
    permission_classes = [IsEmployeeRole]

    def get(self, request):
        employee = request.user

        # Get poll IDs voted in (both regular and anonymous)
        regular_poll_ids = set(Vote.objects.filter(employee=employee).values_list('poll_id', flat=True))
        anon_poll_ids = set(AnonymousParticipation.objects.filter(employee=employee).values_list('poll_id', flat=True))
        voted_ids = regular_poll_ids.union(anon_poll_ids)

        voted_polls = Poll.objects.filter(id__in=voted_ids).select_related('category')
        serializer = PollSerializer(voted_polls, many=True, context={'request': request})
        return Response(serializer.data)


# ==========================================
# ANALYTICS & DASHBOARD
# ==========================================

class DashboardAnalyticsView(views.APIView):
    permission_classes = [IsAdminRole]

    def get(self, request):
        total_employees = Employee.objects.count()
        active_employees = Employee.objects.filter(is_active=True).count()
        inactive_employees = total_employees - active_employees

        total_polls = Poll.objects.count()
        active_polls = Poll.objects.filter(status='active').count()
        scheduled_polls = Poll.objects.filter(status='scheduled').count()
        draft_polls = Poll.objects.filter(status='draft').count()
        closed_polls = Poll.objects.filter(status='closed').count()

        # Total votes across regular & anonymous
        regular_votes = Vote.objects.count()
        anon_votes = AnonymousParticipation.objects.count()
        total_votes = regular_votes + anon_votes

        # Overall participation percentage
        # Calculation: (total votes cast / (total active employees * total non-draft polls))
        eligible_vote_opportunities = active_employees * (active_polls + closed_polls)
        overall_participation = round((total_votes / eligible_vote_opportunities * 100), 1) if eligible_vote_opportunities > 0 else 0.0

        # Department participation breakdown
        dept_data = []
        for dept in Department.objects.annotate(emp_count=Count('employees', filter=Q(employees__is_active=True))):
            d_votes = Vote.objects.filter(employee__department=dept).count()
            dept_data.append({
                'id': dept.id,
                'name': dept.name,
                'code': dept.code,
                'employee_count': dept.emp_count,
                'vote_count': d_votes,
            })

        # Recent 5 polls
        recent_polls = PollSerializer(Poll.objects.all()[:5], many=True, context={'request': request}).data

        # Category distribution
        categories = [
            {'name': c.name, 'color': c.color, 'count': c.polls.count()}
            for c in PollCategory.objects.all()
        ]

        return Response({
            'total_employees': total_employees,
            'active_employees': active_employees,
            'inactive_employees': inactive_employees,
            'total_polls': total_polls,
            'active_polls': active_polls,
            'scheduled_polls': scheduled_polls,
            'draft_polls': draft_polls,
            'closed_polls': closed_polls,
            'poll_status_counts': [
                {'status': 'Active Polls', 'key': 'active', 'count': active_polls},
                {'status': 'Scheduled Polls', 'key': 'scheduled', 'count': scheduled_polls},
                {'status': 'Draft Polls', 'key': 'draft', 'count': draft_polls},
                {'status': 'Closed Polls', 'key': 'closed', 'count': closed_polls},
            ],
            'total_votes': total_votes,
            'overall_participation': overall_participation,
            'department_analytics': dept_data,
            'recent_polls': recent_polls,
            'categories': categories,
        })


class ExportReportView(views.APIView):
    permission_classes = [IsAdminRole]
    throttle_classes = [SensitiveExportThrottle]

    def perform_content_negotiation(self, request, force=False):
        # Prevent DRF from 404ing on ?format=pdf or ?format=excel
        from rest_framework.renderers import BaseRenderer
        class AnyRenderer(BaseRenderer):
            media_type = '*/*'
            format = 'any'
            def render(self, data, accepted_media_type=None, renderer_context=None):
                return data
        return (AnyRenderer(), '*/*')

    def get(self, request):
        if request.query_params.get('token'):
            record_security_event(
                action='EXPORT_QUERY_TOKEN_REJECTED',
                user_type='admin',
                actor_id=str(getattr(request.user, 'id', '')),
                actor_name=getattr(request.user, 'username', ''),
                target_model='ExportReport',
                status_flag='blocked',
                request=request,
                alert_severity='medium',
                alert_title='Attempted report download with deprecated URL query token',
            )
            return Response(
                {'error': 'Authentication tokens in URL query parameters are prohibited. Use the Authorization header or HttpOnly session cookie.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        poll_id = request.query_params.get('poll_id')
        format_type = request.query_params.get('format', 'excel').lower()
        if format_type not in ('pdf', 'excel'):
            return Response({'error': 'Invalid export format.'}, status=status.HTTP_400_BAD_REQUEST)

        kolkata_tz = zoneinfo.ZoneInfo('Asia/Kolkata')
        now_ist = timezone.now().astimezone(kolkata_tz).strftime('%d-%m-%Y %I:%M:%S %p IST')

        # -----------------------------------------------
        # PDF FORMAT EXPORT (using ReportLab)
        # -----------------------------------------------
        if format_type == 'pdf':
            try:
                from reportlab.lib.pagesizes import letter
                from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle
                from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
                from reportlab.lib import colors

                pdf_buffer = io.BytesIO()
                doc = SimpleDocTemplate(
                    pdf_buffer,
                    pagesize=letter,
                    rightMargin=36,
                    leftMargin=36,
                    topMargin=36,
                    bottomMargin=36
                )
                styles = getSampleStyleSheet()
                elements = []

                title_style = ParagraphStyle(
                    'TitleStyle',
                    parent=styles['Heading1'],
                    fontSize=18,
                    textColor=colors.HexColor('#0f172a'),
                    spaceAfter=8
                )
                meta_style = ParagraphStyle(
                    'MetaStyle',
                    parent=styles['Normal'],
                    fontSize=10,
                    textColor=colors.HexColor('#334155'),
                    spaceAfter=4
                )

                if poll_id:
                    try:
                        poll = Poll.objects.get(id=poll_id)
                        elements.append(Paragraph(f"Poll Results Report: {poll.title}", title_style))
                        elements.append(Paragraph(f"<b>Category:</b> {poll.category.name if poll.category else 'N/A'}", meta_style))
                        elements.append(Paragraph(f"<b>Voting Type:</b> {poll.get_voting_type_display()} | <b>Anonymous:</b> {'Yes' if poll.anonymous_voting else 'No'}", meta_style))
                        start_ist = poll.start_datetime.astimezone(kolkata_tz).strftime('%d-%m-%Y %I:%M %p IST') if poll.start_datetime else '—'
                        end_ist = poll.end_datetime.astimezone(kolkata_tz).strftime('%d-%m-%Y %I:%M %p IST') if poll.end_datetime else '—'
                        elements.append(Paragraph(f"<b>Voting Period:</b> {start_ist} to {end_ist}", meta_style))
                        elements.append(Paragraph(f"<b>Report Generated:</b> {now_ist}", meta_style))
                        elements.append(Spacer(1, 14))

                        table_data = [["Option", "Vote Count", "Percentage"]]
                        total_selections = VoteSelection.objects.filter(poll=poll).count()
                        for opt in poll.options.all():
                            cnt = VoteSelection.objects.filter(poll=poll, option=opt).count()
                            pct = round((cnt / total_selections * 100), 1) if total_selections > 0 else 0.0
                            table_data.append([opt.text, str(cnt), f"{pct}%"])

                        t = Table(table_data, colWidths=[320, 100, 100])
                        t.setStyle(TableStyle([
                            ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#2563eb')),
                            ('TEXTCOLOR', (0, 0), (-1, 0), colors.whitesmoke),
                            ('ALIGN', (0, 0), (-1, -1), 'LEFT'),
                            ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
                            ('FONTSIZE', (0, 0), (-1, 0), 10),
                            ('BOTTOMPADDING', (0, 0), (-1, 0), 7),
                            ('BACKGROUND', (0, 1), (-1, -1), colors.HexColor('#f8fafc')),
                            ('GRID', (0, 0), (-1, -1), 0.5, colors.HexColor('#cbd5e1')),
                            ('FONTSIZE', (0, 1), (-1, -1), 9),
                        ]))
                        elements.append(t)
                    except Poll.DoesNotExist:
                        return Response({'error': 'Poll not found'}, status=status.HTTP_404_NOT_FOUND)
                else:
                    elements.append(Paragraph("SG ONE - System-Wide Polling Overview", title_style))
                    elements.append(Paragraph(f"<b>Report Generated:</b> {now_ist}", meta_style))
                    elements.append(Spacer(1, 14))

                    table_data = [
                        ["Metric", "Value"],
                        ["Total Registered Employees", str(Employee.objects.count())],
                        ["Active Employees", str(Employee.objects.filter(is_active=True).count())],
                        ["Total Polls Created", str(Poll.objects.count())],
                        ["Active Polls", str(Poll.objects.filter(status='active').count())],
                        ["Total Votes Recorded", str(Vote.objects.count() + AnonymousParticipation.objects.count())]
                    ]
                    t = Table(table_data, colWidths=[320, 200])
                    t.setStyle(TableStyle([
                        ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#2563eb')),
                        ('TEXTCOLOR', (0, 0), (-1, 0), colors.whitesmoke),
                        ('ALIGN', (0, 0), (-1, -1), 'LEFT'),
                        ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
                        ('FONTSIZE', (0, 0), (-1, 0), 10),
                        ('BOTTOMPADDING', (0, 0), (-1, 0), 7),
                        ('BACKGROUND', (0, 1), (-1, -1), colors.HexColor('#f8fafc')),
                        ('GRID', (0, 0), (-1, -1), 0.5, colors.HexColor('#cbd5e1')),
                        ('FONTSIZE', (0, 1), (-1, -1), 9),
                    ]))
                    elements.append(t)

                doc.build(elements)
                pdf_buffer.seek(0)
                record_security_event(
                    action='EXPORT_REPORT',
                    user_type='admin',
                    actor_id=str(request.user.id),
                    actor_name=request.user.username,
                    target_model='Poll' if poll_id else 'System',
                    target_id=str(poll_id or ''),
                    details={'format': 'pdf', 'scope': 'poll' if poll_id else 'system_overview'},
                    request=request,
                    alert_severity='medium' if not poll_id else None,
                    alert_title=f'System-wide PDF report exported by {request.user.username}' if not poll_id else None,
                )
                response = HttpResponse(pdf_buffer.getvalue(), content_type='application/pdf')
                safe_poll_id = re.sub(r'[^0-9]', '', str(poll_id or ''))
                filename = f"Poll_{safe_poll_id}_Results.pdf" if safe_poll_id else "SG_ONE_System_Report.pdf"
                response['Content-Disposition'] = f'attachment; filename="{filename}"'
                return response
            except Exception:
                return Response({'error': 'Failed to generate PDF report.'}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

        # -----------------------------------------------
        # EXCEL FORMAT EXPORT (using openpyxl)
        # -----------------------------------------------
        wb = openpyxl.Workbook()
        ws = wb.active

        if poll_id:
            try:
                poll = Poll.objects.get(id=poll_id)
                ws.title = "Poll Results"

                ws.append(["Poll Title", sanitize_spreadsheet_cell(poll.title)])
                ws.append(["Category", sanitize_spreadsheet_cell(poll.category.name if poll.category else "N/A")])
                ws.append(["Voting Type", poll.get_voting_type_display()])
                ws.append(["Anonymous", "Yes" if poll.anonymous_voting else "No"])
                ws.append(["Status", poll.get_status_display()])
                start_ist = poll.start_datetime.astimezone(kolkata_tz).strftime('%d-%m-%Y %I:%M:%S %p IST') if poll.start_datetime else '—'
                end_ist = poll.end_datetime.astimezone(kolkata_tz).strftime('%d-%m-%Y %I:%M:%S %p IST') if poll.end_datetime else '—'
                ws.append(["Start Time (IST)", start_ist])
                ws.append(["Closing Time (IST)", end_ist])
                ws.append(["Report Generated At (IST)", now_ist])
                ws.append([])

                ws.append(["Option", "Vote Count", "Percentage"])
                total_selections = VoteSelection.objects.filter(poll=poll).count()
                for opt in poll.options.all():
                    cnt = VoteSelection.objects.filter(poll=poll, option=opt).count()
                    pct = round((cnt / total_selections * 100), 1) if total_selections > 0 else 0.0
                    ws.append([sanitize_spreadsheet_cell(opt.text), cnt, f"{pct}%"])

            except Poll.DoesNotExist:
                return Response({'error': 'Poll not found'}, status=status.HTTP_404_NOT_FOUND)
        else:
            ws.title = "SG ONE Overview"
            ws.append(["Metric", "Value"])
            ws.append(["Total Employees", Employee.objects.count()])
            ws.append(["Active Employees", Employee.objects.filter(is_active=True).count()])
            ws.append(["Total Polls", Poll.objects.count()])
            ws.append(["Active Polls", Poll.objects.filter(status='active').count()])
            ws.append(["Total Votes Recorded", Vote.objects.count() + AnonymousParticipation.objects.count()])

        record_security_event(
            action='EXPORT_REPORT',
            user_type='admin',
            actor_id=str(request.user.id),
            actor_name=request.user.username,
            target_model='Poll' if poll_id else 'System',
            target_id=str(poll_id or ''),
            details={'format': 'excel', 'scope': 'poll' if poll_id else 'system_overview'},
            request=request,
            alert_severity='medium' if not poll_id else None,
            alert_title=f'System-wide Excel report exported by {request.user.username}' if not poll_id else None,
        )

        buffer = io.BytesIO()
        wb.save(buffer)
        buffer.seek(0)

        response = HttpResponse(
            buffer.getvalue(),
            content_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        )
        safe_poll_id = re.sub(r'[^0-9]', '', str(poll_id or ''))
        filename = f"Poll_{safe_poll_id}_Results.xlsx" if safe_poll_id else "SG_ONE_System_Report.xlsx"
        response['Content-Disposition'] = f'attachment; filename="{filename}"'
        return response


# ==========================================
# NOTIFICATIONS
# ==========================================

class NotificationViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = NotificationSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        role = getattr(user, 'role', None)
        if role == 'admin':
            return Notification.objects.filter(recipient_admin=user)
        elif role == 'employee':
            return Notification.objects.filter(recipient_employee=user)
        return Notification.objects.none()

    @action(detail=True, methods=['post'])
    def mark_read(self, request, pk=None):
        notif = self.get_object()
        notif.is_read = True
        notif.save(update_fields=['is_read'])
        return Response({'success': True})

    @action(detail=False, methods=['post'], url_path='mark-all-read')
    def mark_all_read(self, request):
        qs = self.get_queryset().filter(is_read=False)
        qs.update(is_read=True)
        return Response({'success': True, 'marked_count': qs.count()})


# ==========================================
# AUDIT LOGS & SECURITY ALERTS
# ==========================================

class AuditLogViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = AuditLog.objects.all()
    serializer_class = AuditLogSerializer
    permission_classes = [IsAdminRole]

    def get_queryset(self):
        qs = super().get_queryset()
        action_filter = (self.request.query_params.get('action') or '').strip()
        user_type = (self.request.query_params.get('user_type') or '').strip()
        status_filter = (self.request.query_params.get('status') or '').strip()
        search = (self.request.query_params.get('search') or '').strip()

        if action_filter:
            qs = qs.filter(action__icontains=action_filter)
        if user_type:
            qs = qs.filter(user_type=user_type)
        if status_filter:
            qs = qs.filter(status=status_filter)
        if search:
            qs = qs.filter(
                Q(actor_name__icontains=search) |
                Q(actor_id__icontains=search) |
                Q(action__icontains=search) |
                Q(target_id__icontains=search)
            )
        return qs

    @action(detail=False, methods=['post'], url_path='verify-chain', permission_classes=[IsSuperAdminRole])
    def verify_chain(self, request):
        is_valid, checked_count, broken_id = verify_audit_log_chain()
        return Response({
            'valid': is_valid,
            'checked_records': checked_count,
            'first_broken_id': broken_id,
        })


class SecurityAlertViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = SecurityAlert.objects.all()
    serializer_class = SecurityAlertSerializer
    permission_classes = [IsAdminRole]

    def get_queryset(self):
        qs = super().get_queryset()
        severity = (self.request.query_params.get('severity') or '').strip().lower()
        is_resolved = (self.request.query_params.get('is_resolved') or '').strip().lower()
        if severity:
            qs = qs.filter(severity=severity)
        if is_resolved in ('true', 'false', '1', '0'):
            qs = qs.filter(is_resolved=is_resolved in ('true', '1'))
        return qs

    @action(detail=True, methods=['post'], permission_classes=[IsSuperAdminRole])
    def resolve(self, request, pk=None):
        alert = self.get_object()
        alert.is_resolved = True
        alert.resolved_at = timezone.now()
        alert.save(update_fields=['is_resolved', 'resolved_at'])
        record_security_event(
            action='RESOLVE_SECURITY_ALERT',
            user_type='admin',
            actor_id=str(request.user.id),
            actor_name=request.user.username,
            target_model='SecurityAlert',
            target_id=str(alert.id),
            details={'title': alert.title, 'severity': alert.severity},
            request=request,
        )
        return Response(SecurityAlertSerializer(alert).data)


class AdminAccountViewSet(viewsets.ReadOnlyModelViewSet):
    """
    Super Admin lifecycle management for creating, promoting, demoting,
    and activating/deactivating AdminUser (Super Admin & Poll Admin) accounts.
    """
    queryset = AdminUser.objects.all().order_by('-created_at')
    serializer_class = AdminAccountSerializer
    permission_classes = [IsSuperAdminRole]
    http_method_names = ['get', 'post', 'patch', 'head', 'options']

    def _active_super_admin_count(self, exclude_id=None):
        qs = AdminUser.objects.filter(is_active=True).filter(
            Q(admin_role='super_admin') | Q(is_superuser=True) | Q(is_super_admin=True)
        )
        if exclude_id is not None:
            qs = qs.exclude(id=exclude_id)
        return qs.count()

    def create(self, request):
        username = (request.data.get('username') or '').strip()
        full_name = (request.data.get('full_name') or request.data.get('name_or_id') or '').strip()
        email = (request.data.get('email') or '').strip().lower()
        mobile_number = (request.data.get('mobile_number') or '').strip()
        designation = (request.data.get('designation') or request.data.get('department') or 'Administration').strip()
        password = request.data.get('password', '')
        admin_role = (request.data.get('admin_role') or 'poll_admin').strip()

        if admin_role not in ('super_admin', 'poll_admin'):
            return Response({'error': 'admin_role must be super_admin or poll_admin.'}, status=status.HTTP_400_BAD_REQUEST)

        if not full_name and not username:
            return Response({'error': 'Full name or username is required.'}, status=status.HTTP_400_BAD_REQUEST)

        if not username:
            slug = re.sub(r'[^a-zA-Z0-9_]', '_', full_name).lower().strip('_') or 'admin'
            username = slug
            suffix = 1
            while AdminUser.objects.filter(username__iexact=username).exists():
                username = f"{slug}_{suffix}"
                suffix += 1
        elif not re.match(r'^[a-zA-Z0-9_.-]{3,50}$', username):
            return Response(
                {'error': 'Username must be 3-50 characters using letters, numbers, _, ., or -.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        elif AdminUser.objects.filter(username__iexact=username).exists():
            return Response({'error': f"Username '{username}' already exists."}, status=status.HTTP_400_BAD_REQUEST)

        if not email or '@' not in email:
            return Response({'error': 'A valid email address is required.'}, status=status.HTTP_400_BAD_REQUEST)
        if AdminUser.objects.filter(email__iexact=email).exists():
            return Response({'error': 'This email address is already registered to another administrator.'}, status=status.HTTP_400_BAD_REQUEST)

        norm_mobile = None
        if mobile_number:
            digits = re.sub(r'\D', '', mobile_number)
            if len(digits) < 10:
                return Response({'error': 'Please provide a valid 10-digit mobile number.'}, status=status.HTTP_400_BAD_REQUEST)
            norm_mobile = f"+91{digits[-10:]}"
            phone_digest = compute_lookup_hmac(norm_mobile, domain='admin.phone')
            q_phone = Q(phone_number=norm_mobile)
            if phone_digest:
                q_phone |= Q(phone_hmac=phone_digest)
            if AdminUser.objects.filter(q_phone).exists():
                return Response({'error': 'An administrator account with this mobile number already exists.'}, status=status.HTTP_400_BAD_REQUEST)

        if not password:
            return Response({'error': 'Password is required.'}, status=status.HTTP_400_BAD_REQUEST)
        try:
            validate_password(password)
        except DjangoValidationError as exc:
            return Response({'error': ' '.join(exc.messages)}, status=status.HTTP_400_BAD_REQUEST)

        is_super = (admin_role == 'super_admin')
        admin = AdminUser(
            username=username,
            first_name=full_name or username,
            email=email,
            phone_number=norm_mobile,
            department=designation,
            is_staff=True,
            is_superuser=is_super,
            is_super_admin=is_super,
            admin_role=admin_role,
            is_active=True,
        )
        admin.set_password(password)
        admin.save()

        record_security_event(
            action='CREATE_ADMIN_ACCOUNT',
            user_type='admin',
            actor_id=str(request.user.id),
            actor_name=request.user.username,
            target_model='AdminUser',
            target_id=str(admin.id),
            status_flag='success',
            details={'created_username': admin.username, 'admin_role': admin_role},
            request=request,
            alert_severity='high' if is_super else 'medium',
            alert_title=f"New {admin_role.replace('_', ' ')} created: {admin.username}",
        )
        return Response(AdminAccountSerializer(admin).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=['patch'], url_path='role')
    def update_role(self, request, pk=None):
        target = self.get_object()
        next_role = (request.data.get('admin_role') or '').strip()
        if next_role not in ('super_admin', 'poll_admin'):
            return Response({'error': 'admin_role must be super_admin or poll_admin.'}, status=status.HTTP_400_BAD_REQUEST)

        if target.id == request.user.id and next_role != 'super_admin':
            return Response({'error': 'You cannot demote your own Super Admin account.'}, status=status.HTTP_400_BAD_REQUEST)

        was_super = (target.admin_role == 'super_admin' or target.is_superuser or target.is_super_admin)
        if was_super and next_role != 'super_admin' and self._active_super_admin_count(exclude_id=target.id) == 0:
            return Response(
                {'error': 'Cannot demote the last active Super Admin account.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        is_super = (next_role == 'super_admin')
        target.admin_role = next_role
        target.is_super_admin = is_super
        target.is_superuser = is_super
        target.save(update_fields=['admin_role', 'is_super_admin', 'is_superuser', 'updated_at'])

        record_security_event(
            action='UPDATE_ADMIN_ROLE',
            user_type='admin',
            actor_id=str(request.user.id),
            actor_name=request.user.username,
            target_model='AdminUser',
            target_id=str(target.id),
            status_flag='success',
            details={'target_username': target.username, 'new_role': next_role},
            request=request,
            alert_severity='high',
            alert_title=f"Administrator {target.username} role changed to {next_role}",
        )
        return Response(AdminAccountSerializer(target).data)

    @action(detail=True, methods=['patch'], url_path='status')
    def toggle_status(self, request, pk=None):
        target = self.get_object()
        next_active = request.data.get('is_active')
        if next_active is None:
            next_active = not target.is_active
        elif isinstance(next_active, str):
            next_active = next_active.strip().lower() in ('true', '1', 'yes')
        else:
            next_active = bool(next_active)

        if target.id == request.user.id and not next_active:
            return Response({'error': 'You cannot deactivate your own Super Admin account.'}, status=status.HTTP_400_BAD_REQUEST)

        is_super = (target.admin_role == 'super_admin' or target.is_superuser or target.is_super_admin)
        if is_super and not next_active and self._active_super_admin_count(exclude_id=target.id) == 0:
            return Response(
                {'error': 'Cannot deactivate the last active Super Admin account.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        target.is_active = next_active
        target.save(update_fields=['is_active', 'updated_at'])
        if not next_active:
            UserSession.objects.filter(admin=target, is_revoked=False).update(
                is_revoked=True,
                revoked_at=timezone.now(),
                revoke_reason='account_deactivated',
            )

        record_security_event(
            action='TOGGLE_ADMIN_STATUS',
            user_type='admin',
            actor_id=str(request.user.id),
            actor_name=request.user.username,
            target_model='AdminUser',
            target_id=str(target.id),
            status_flag='success',
            details={'target_username': target.username, 'is_active': next_active},
            request=request,
            alert_severity='medium',
            alert_title=f"Administrator {target.username} {'activated' if next_active else 'deactivated'}",
        )
        return Response(AdminAccountSerializer(target).data)
