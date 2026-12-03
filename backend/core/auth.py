import hashlib
import hmac
import logging
from datetime import timedelta

from django.conf import settings
from django.utils import timezone
from rest_framework import exceptions, permissions
from rest_framework_simplejwt.authentication import JWTAuthentication
from rest_framework_simplejwt.exceptions import InvalidToken, TokenError
from rest_framework_simplejwt.tokens import RefreshToken

from security.field_protection import mask_mobile
from security.key_management import get_key_manager
from security.rate_limit import get_client_ip, get_user_agent_summary

from .models import AdminUser, Employee, OTPVerification, UserSession

logger = logging.getLogger(__name__)


def normalize_mobile(mobile: str) -> str:
    """Normalize mobile number by removing whitespace, hyphens, and parenthesis."""
    if not mobile:
        return ''
    cleaned = ''.join(c for c in mobile.strip() if c.isdigit() or c == '+')
    if cleaned and not cleaned.startswith('+') and len(cleaned) == 10:
        cleaned = '+91' + cleaned
    return cleaned


def normalize_name(name: str) -> str:
    """Normalize name for case-insensitive and spacing comparison."""
    if not name:
        return ''
    return ' '.join(name.strip().split()).lower()


def hash_otp(otp: str, mobile: str) -> str:
    """Compute domain-separated HMAC-SHA-256 keyed OTP digest (never plaintext or bare SHA-256)."""
    km = get_key_manager()
    hmac_key = km.get_hmac_key()
    msg = f"otp:{mobile}:{otp}".encode('utf-8')
    return hmac.new(hmac_key, msg, hashlib.sha256).hexdigest()


def verify_otp_hash(otp: str, mobile: str, expected_digest: str) -> bool:
    """Constant-time verification of an OTP digest."""
    if not otp or not expected_digest:
        return False
    candidate = hash_otp(otp, mobile)
    return hmac.compare_digest(candidate, expected_digest)


def generate_secure_otp() -> str:
    """Generate cryptographically secure 6-digit OTP."""
    import secrets
    digits = "0123456789"
    return "".join(secrets.choice(digits) for _ in range(6))


def send_sms_gateway(mobile: str, otp: str):
    """
    SMS Gateway integration hook.
    SECURITY: Never log plaintext OTP codes or full unmasked mobile numbers in application logs.
    """
    masked = mask_mobile(mobile)
    logger.info(f"[SMS Gateway] Dispatched verification code to {masked}")


def _create_user_session(*, user_type: str, user_obj, request=None) -> UserSession:
    refresh_days = int(settings.SIMPLE_JWT.get('REFRESH_TOKEN_LIFETIME', timedelta(days=7)).total_seconds())
    expires_at = timezone.now() + timedelta(seconds=refresh_days)
    ip_addr = get_client_ip(request) if request is not None else None
    ua = get_user_agent_summary(request) if request is not None else ''
    return UserSession.objects.create(
        user_type=user_type,
        admin=user_obj if user_type == 'admin' else None,
        employee=user_obj if user_type == 'employee' else None,
        device_info=ua,
        ip_address=ip_addr,
        expires_at=expires_at,
    )


def create_jwt_for_admin(admin: AdminUser, request=None):
    session = _create_user_session(user_type='admin', user_obj=admin, request=request)
    refresh = RefreshToken.for_user(admin)
    refresh['role'] = 'admin'
    refresh['admin_role'] = getattr(admin, 'admin_role', 'poll_admin')
    refresh['is_super_admin'] = bool(admin.is_superuser or admin.is_super_admin)
    refresh['username'] = admin.username
    refresh['email'] = admin.email
    refresh['full_name'] = admin.get_full_name() or admin.username
    refresh['sid'] = str(session.id)
    access_token = refresh.access_token
    access_token['sid'] = str(session.id)
    access_token['admin_role'] = refresh['admin_role']
    access_token['is_super_admin'] = refresh['is_super_admin']

    return {
        'refresh': str(refresh),
        'access': str(access_token),
        'session_id': str(session.id),
        'role': 'admin',
        'user': {
            'id': admin.id,
            'username': admin.username,
            'email': admin.email,
            'role': 'admin',
            'admin_role': refresh['admin_role'],
            'is_super_admin': refresh['is_super_admin'],
            'mfa_enabled': bool(getattr(admin, 'mfa_enabled', False)),
            'full_name': admin.get_full_name() or admin.username,
        }
    }


def create_jwt_for_employee(employee: Employee, request=None):
    session = _create_user_session(user_type='employee', user_obj=employee, request=request)
    refresh = RefreshToken()
    refresh['user_id'] = employee.id
    refresh['role'] = 'employee'
    refresh['employee_id'] = employee.employee_id
    refresh['full_name'] = employee.full_name
    refresh['department'] = employee.department.name if employee.department else None
    refresh['sid'] = str(session.id)
    access_token = refresh.access_token
    access_token['sid'] = str(session.id)

    return {
        'refresh': str(refresh),
        'access': str(access_token),
        'session_id': str(session.id),
        'role': 'employee',
        'employee': {
            'id': employee.id,
            'employee_id': employee.employee_id,
            'full_name': employee.full_name,
            'mobile_number': employee.mobile_number,
            'email': employee.email,
            'department': employee.department.name if employee.department else None,
            'department_id': employee.department.id if employee.department else None,
            'designation': employee.designation,
            'role': 'employee',
        }
    }


def set_auth_cookies(response, token_data: dict) -> None:
    """Attach HttpOnly, SameSite, Secure JWT cookies alongside response JSON."""
    access = token_data.get('access')
    refresh = token_data.get('refresh')
    secure_flag = bool(getattr(settings, 'AUTH_COOKIE_SECURE', False))
    samesite = getattr(settings, 'AUTH_COOKIE_SAMESITE', 'Lax')

    if access:
        access_max_age = int(settings.SIMPLE_JWT['ACCESS_TOKEN_LIFETIME'].total_seconds())
        response.set_cookie(
            settings.AUTH_COOKIE_ACCESS,
            access,
            max_age=access_max_age,
            httponly=True,
            secure=secure_flag,
            samesite=samesite,
            path='/',
        )
    if refresh:
        refresh_max_age = int(settings.SIMPLE_JWT['REFRESH_TOKEN_LIFETIME'].total_seconds())
        response.set_cookie(
            settings.AUTH_COOKIE_REFRESH,
            refresh,
            max_age=refresh_max_age,
            httponly=True,
            secure=secure_flag,
            samesite=samesite,
            path='/',
        )


def clear_auth_cookies(response) -> None:
    response.delete_cookie(getattr(settings, 'AUTH_COOKIE_ACCESS', 'sgone_access'), path='/')
    response.delete_cookie(getattr(settings, 'AUTH_COOKIE_REFRESH', 'sgone_refresh'), path='/')


class CompanyPulseJWTAuthentication(JWTAuthentication):
    """
    Custom JWT Authentication supporting both Bearer headers and HttpOnly cookies,
    and enforcing server-side UserSession revocation checks (`sid`).
    """

    def authenticate(self, request):
        header = self.get_header(request)
        raw_token = None
        if header is not None:
            raw_token = self.get_raw_token(header)
        elif hasattr(request, 'COOKIES'):
            cookie_val = request.COOKIES.get(getattr(settings, 'AUTH_COOKIE_ACCESS', 'sgone_access'))
            if cookie_val:
                raw_token = cookie_val.encode('utf-8')

        if raw_token is None:
            return None

        try:
            validated_token = self.get_validated_token(raw_token)
        except TokenError as exc:
            raise InvalidToken(exc.args[0]) from exc

        user = self.get_user(validated_token)
        request._auth_session_id = validated_token.get('sid')
        return user, validated_token

    def get_user(self, validated_token):
        sid = validated_token.get('sid')
        if sid:
            session = UserSession.objects.filter(id=sid).first()
            if not session or session.is_revoked or session.expires_at <= timezone.now():
                raise exceptions.AuthenticationFailed('Session has expired or been revoked.')

        role = validated_token.get('role')

        if role == 'admin':
            try:
                user_id = validated_token[settings.SIMPLE_JWT['USER_ID_CLAIM']]
                admin = AdminUser.objects.get(**{settings.SIMPLE_JWT['USER_ID_FIELD']: user_id})
                if not admin.is_active:
                    raise exceptions.AuthenticationFailed('Admin account is inactive')
                admin.role = 'admin'
                return admin
            except AdminUser.DoesNotExist:
                raise exceptions.AuthenticationFailed('Admin user not found')

        elif role == 'employee':
            try:
                user_id = validated_token.get('user_id')
                employee = Employee.objects.select_related('department').get(id=user_id)
                if not employee.is_active:
                    raise exceptions.AuthenticationFailed('Employee account is inactive')
                employee.role = 'employee'
                return employee
            except Employee.DoesNotExist:
                raise exceptions.AuthenticationFailed('Employee not found')

        return super().get_user(validated_token)


class IsAdminRole(permissions.BasePermission):
    """Allows access only to authenticated Admin users."""
    def has_permission(self, request, view):
        user = request.user
        return bool(
            user and
            user.is_authenticated and
            (getattr(user, 'role', None) == 'admin' or isinstance(user, AdminUser) or getattr(user, 'is_staff', False))
        )


class IsSuperAdminRole(permissions.BasePermission):
    """Restricts high-risk operations (security config, key rotation, admin role grants) to Super Admins."""
    def has_permission(self, request, view):
        user = request.user
        if not (user and user.is_authenticated and (getattr(user, 'role', None) == 'admin' or isinstance(user, AdminUser))):
            return False
        return bool(
            getattr(user, 'is_superuser', False)
            or getattr(user, 'is_super_admin', False)
            or getattr(user, 'admin_role', '') == 'super_admin'
        )


class IsEmployeeRole(permissions.BasePermission):
    """Allows access only to authenticated Employee users."""
    def has_permission(self, request, view):
        return bool(
            request.user and
            request.user.is_authenticated and
            getattr(request.user, 'role', None) == 'employee'
        )


class IsAdminOrReadOnly(permissions.BasePermission):
    def has_permission(self, request, view):
        if request.method in permissions.SAFE_METHODS:
            return bool(request.user and request.user.is_authenticated)
        return bool(
            request.user and
            request.user.is_authenticated and
            getattr(request.user, 'role', None) == 'admin'
        )
