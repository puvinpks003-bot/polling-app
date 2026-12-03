import os
import secrets
import sys
from pathlib import Path
from datetime import timedelta
from django.core.exceptions import ImproperlyConfigured
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent

# Load both root .env and backend .env
load_dotenv(BASE_DIR.parent / '.env')
load_dotenv(BASE_DIR / '.env')
load_dotenv()

# Deployment indicator:
# - VERCEL is automatically set by the Vercel hosting platform
# - PRODUCTION or DEPLOYED can be set on custom production servers
# - USE_PROD_DB can be manually provided only if an engineer explicitly needs prod DB access
DATABASE_URL = os.getenv('DATABASE_URL')

IS_PRODUCTION_DEPLOYMENT = bool(
    os.getenv('VERCEL')
    or os.getenv('PRODUCTION', '').lower() in ('true', '1')
    or os.getenv('ENVIRONMENT', '').lower() == 'production'
    or (os.getenv('USE_PROD_DB', '').lower() in ('true', '1') and DATABASE_URL)
)

_env_secret_key = os.getenv('SECRET_KEY', '').strip()
if IS_PRODUCTION_DEPLOYMENT and not _env_secret_key and 'test' not in sys.argv:
    raise ImproperlyConfigured("SECRET_KEY environment variable must be configured in production.")
SECRET_KEY = _env_secret_key or ('dev-only-' + secrets.token_urlsafe(32) if 'test' not in sys.argv else 'test-suite-ephemeral-signing-key-32b')

DEBUG = (os.getenv('DEBUG', 'True' if not IS_PRODUCTION_DEPLOYMENT else 'False').lower() == 'true') and not IS_PRODUCTION_DEPLOYMENT

_env_hosts = os.getenv('ALLOWED_HOSTS', '').strip()
if _env_hosts:
    ALLOWED_HOSTS = [h.strip() for h in _env_hosts.split(',') if h.strip()]
elif IS_PRODUCTION_DEPLOYMENT:
    ALLOWED_HOSTS = [h for h in [os.getenv('VERCEL_URL', ''), 'localhost', '127.0.0.1'] if h]
else:
    ALLOWED_HOSTS = ['localhost', '127.0.0.1', '[::1]', '*']

INSTALLED_APPS = [
    'django.contrib.admin',
    'django.contrib.auth',
    'django.contrib.contenttypes',
    'django.contrib.sessions',
    'django.contrib.messages',
    'django.contrib.staticfiles',

    # Third-party
    'rest_framework',
    'rest_framework_simplejwt',
    'corsheaders',

    # Internal apps
    'core',
]

AUTH_USER_MODEL = 'core.AdminUser'

MIDDLEWARE = [
    'django.middleware.security.SecurityMiddleware',
    'django.middleware.gzip.GZipMiddleware',
    'corsheaders.middleware.CorsMiddleware',
    'django.contrib.sessions.middleware.SessionMiddleware',
    'django.middleware.common.CommonMiddleware',
    'django.middleware.csrf.CsrfViewMiddleware',
    'django.contrib.auth.middleware.AuthenticationMiddleware',
    'django.contrib.messages.middleware.MessageMiddleware',
    'django.middleware.clickjacking.XFrameOptionsMiddleware',
    'security.middleware.SecurityHeadersAndRequestGuardMiddleware',
]

ROOT_URLCONF = 'config.urls'

TEMPLATES = [
    {
        'BACKEND': 'django.template.backends.django.DjangoTemplates',
        'DIRS': [BASE_DIR / 'templates'],
        'APP_DIRS': True,
        'OPTIONS': {
            'context_processors': [
                'django.template.context_processors.request',
                'django.contrib.auth.context_processors.auth',
                'django.contrib.messages.context_processors.messages',
            ],
        },
    },
]

WSGI_APPLICATION = 'config.wsgi.application'

# ==============================================================================
# Database Configuration & Strict Local vs Production Separation
# ==============================================================================
if IS_PRODUCTION_DEPLOYMENT and 'test' not in sys.argv and not DATABASE_URL:
    raise ImproperlyConfigured("DATABASE_URL environment variable must be set in production (hardcoded credentials disabled).")

if 'test' in sys.argv or os.getenv('FORCE_SQLITE') or not IS_PRODUCTION_DEPLOYMENT or not DATABASE_URL:
    # --------------------------------------------------------------------------
    # LOCAL DEVELOPMENT: Isolated local SQLite database (backend/db.sqlite3)
    # Guaranteed to NEVER touch or disturb the production database!
    # --------------------------------------------------------------------------
    DATABASES = {
        'default': {
            'ENGINE': 'django.db.backends.sqlite3',
            'NAME': BASE_DIR / 'db.sqlite3',
        }
    }
    print("[Database Configuration] Mode: LOCAL (SQLite -> backend/db.sqlite3)")
else:
    # --------------------------------------------------------------------------
    # PRODUCTION DEPLOYMENT: Cloud PostgreSQL (from secure DATABASE_URL)
    # --------------------------------------------------------------------------
    try:
        import dj_database_url
        DATABASES = {
            'default': dj_database_url.config(
                default=DATABASE_URL,
                conn_max_age=600,
                conn_health_checks=True,
            )
        }
    except ImportError:
        from urllib.parse import urlparse
        u = urlparse(DATABASE_URL)
        DATABASES = {
            'default': {
                'ENGINE': 'django.db.backends.postgresql',
                'NAME': u.path.lstrip('/'),
                'USER': u.username,
                'PASSWORD': u.password,
                'HOST': u.hostname,
                'PORT': u.port or 5432,
                'CONN_MAX_AGE': 600,
                'OPTIONS': {'sslmode': 'require'} if 'sslmode=require' in DATABASE_URL else {},
            }
        }
    print("[Database Configuration] Mode: PRODUCTION (PostgreSQL via secure DATABASE_URL)")

PASSWORD_HASHERS = [
    'django.contrib.auth.hashers.Argon2PasswordHasher',
    'django.contrib.auth.hashers.PBKDF2PasswordHasher',
    'django.contrib.auth.hashers.PBKDF2SHA1PasswordHasher',
    'django.contrib.auth.hashers.BCryptSHA256PasswordHasher',
]

AUTH_PASSWORD_VALIDATORS = [
    {'NAME': 'django.contrib.auth.password_validation.UserAttributeSimilarityValidator'},
    {'NAME': 'django.contrib.auth.password_validation.MinimumLengthValidator', 'OPTIONS': {'min_length': 10}},
    {'NAME': 'django.contrib.auth.password_validation.CommonPasswordValidator'},
    {'NAME': 'django.contrib.auth.password_validation.NumericPasswordValidator'},
]

LANGUAGE_CODE = 'en-us'
TIME_ZONE = 'Asia/Kolkata'
USE_I18N = True
USE_TZ = True

STATIC_URL = '/static/'
STATIC_ROOT = BASE_DIR / 'staticfiles'

MEDIA_URL = '/media/'
MEDIA_ROOT = BASE_DIR / 'media'

DEFAULT_AUTO_FIELD = 'django.db.models.BigAutoField'

# Cache backend (Redis when REDIS_URL + USE_REDIS_CACHE configured, else LocMemCache for rate limits)
if os.getenv('USE_REDIS_CACHE', '').lower() == 'true' and os.getenv('REDIS_URL'):
    CACHES = {
        'default': {
            'BACKEND': 'django.core.cache.backends.redis.RedisCache',
            'LOCATION': os.getenv('REDIS_URL'),
        }
    }
else:
    CACHES = {
        'default': {
            'BACKEND': 'django.core.cache.backends.locmem.LocMemCache',
            'LOCATION': 'sgone-security-cache',
        }
    }

# Request Size & Proxy Hardening
DATA_UPLOAD_MAX_MEMORY_SIZE = 6 * 1024 * 1024
FILE_UPLOAD_MAX_MEMORY_SIZE = 5 * 1024 * 1024
MAX_API_REQUEST_BYTES = 6 * 1024 * 1024
TRUSTED_PROXY_COUNT = int(os.getenv('TRUSTED_PROXY_COUNT', '1' if IS_PRODUCTION_DEPLOYMENT else '0'))

# REST Framework Configuration
_IS_TEST_RUN = 'test' in sys.argv
REST_FRAMEWORK = {
    'DEFAULT_AUTHENTICATION_CLASSES': (
        'core.auth.CompanyPulseJWTAuthentication',
        'rest_framework.authentication.SessionAuthentication',
    ),
    'DEFAULT_PERMISSION_CLASSES': (
        'rest_framework.permissions.IsAuthenticated',
    ),
    'DEFAULT_THROTTLE_CLASSES': (
        'security.rate_limit.AuthenticatedUserRateThrottle',
        'security.rate_limit.IPScopedThrottle',
    ),
    'DEFAULT_THROTTLE_RATES': {
        'ip_default': os.getenv('THROTTLE_IP_DEFAULT', '1000/minute' if _IS_TEST_RUN else '240/minute'),
        'user_api': os.getenv('THROTTLE_USER_API', '1000/minute' if _IS_TEST_RUN else '300/minute'),
        'login_attempt': os.getenv('THROTTLE_LOGIN', '500/minute' if _IS_TEST_RUN else '15/minute'),
        'otp_verify': os.getenv('THROTTLE_OTP', '500/minute' if _IS_TEST_RUN else '10/minute'),
        'sensitive_export': os.getenv('THROTTLE_EXPORT', '500/hour' if _IS_TEST_RUN else '20/hour'),
    },
    'DEFAULT_PAGINATION_CLASS': 'rest_framework.pagination.PageNumberPagination',
    'PAGE_SIZE': 50,
    'DATETIME_FORMAT': '%Y-%m-%dT%H:%M:%S%z',
}

# SimpleJWT Configuration
SIMPLE_JWT = {
    'ACCESS_TOKEN_LIFETIME': timedelta(minutes=int(os.getenv('JWT_ACCESS_MINUTES', '120'))),
    'REFRESH_TOKEN_LIFETIME': timedelta(days=int(os.getenv('JWT_REFRESH_DAYS', '7'))),
    'ROTATE_REFRESH_TOKENS': True,
    'BLACKLIST_AFTER_ROTATION': False,
    'SIGNING_KEY': SECRET_KEY,
    'AUTH_HEADER_TYPES': ('Bearer',),
    'USER_ID_FIELD': 'id',
    'USER_ID_CLAIM': 'user_id',
}

# Cookies, Session & HTTPS Security Headers
AUTH_COOKIE_ACCESS = 'sgone_access'
AUTH_COOKIE_REFRESH = 'sgone_refresh'
AUTH_COOKIE_SECURE = IS_PRODUCTION_DEPLOYMENT or os.getenv('COOKIE_SECURE', 'False').lower() == 'true'
AUTH_COOKIE_SAMESITE = 'Lax'

SESSION_COOKIE_HTTPONLY = True
SESSION_COOKIE_SAMESITE = 'Lax'
SESSION_COOKIE_SECURE = AUTH_COOKIE_SECURE
CSRF_COOKIE_SAMESITE = 'Lax'
CSRF_COOKIE_SECURE = AUTH_COOKIE_SECURE

if IS_PRODUCTION_DEPLOYMENT and 'test' not in sys.argv:
    SECURE_SSL_REDIRECT = os.getenv('SECURE_SSL_REDIRECT', 'True').lower() == 'true'
    SECURE_HSTS_SECONDS = 31536000
    SECURE_HSTS_INCLUDE_SUBDOMAINS = True
    SECURE_HSTS_PRELOAD = True
    SECURE_PROXY_SSL_HEADER = ('HTTP_X_FORWARDED_PROTO', 'https')
    SECURE_CONTENT_TYPE_NOSNIFF = True
    X_FRAME_OPTIONS = 'DENY'

# CORS Configuration (Strictly restricted in production unless explicitly listed)
_cors_env = [o.strip() for o in os.getenv('CORS_ALLOWED_ORIGINS', '').split(',') if o.strip()]
CORS_ALLOW_ALL_ORIGINS = DEBUG and not IS_PRODUCTION_DEPLOYMENT and not _cors_env
CORS_ALLOWED_ORIGINS = _cors_env or [
    'http://localhost:5173',
    'http://127.0.0.1:5173',
]
if os.getenv('FRONTEND_URL'):
    CORS_ALLOWED_ORIGINS.append(os.getenv('FRONTEND_URL').strip())
CORS_ALLOW_CREDENTIALS = True
CSRF_TRUSTED_ORIGINS = [
    'http://localhost:5173',
    'http://127.0.0.1:5173',
    'https://*.vercel.app',
]
if os.getenv('FRONTEND_URL'):
    CSRF_TRUSTED_ORIGINS.append(os.getenv('FRONTEND_URL').strip())

# WhiteNoise for serving static files in production if installed
try:
    import whitenoise
    MIDDLEWARE.insert(1, 'whitenoise.middleware.WhiteNoiseMiddleware')
    STATICFILES_STORAGE = 'whitenoise.storage.CompressedManifestStaticFilesStorage'
except ImportError:
    pass

# OTP & Brute-force Configuration
ENABLE_OTP_VERIFICATION = os.getenv('ENABLE_OTP_VERIFICATION', 'False').lower() == 'true'
OTP_DEV_MODE = (
    os.getenv('OTP_DEV_MODE', 'True' if (DEBUG or _IS_TEST_RUN) else 'False').lower() == 'true'
    and not IS_PRODUCTION_DEPLOYMENT
)
OTP_EXPIRY_MINUTES = int(os.getenv('OTP_EXPIRY_MINUTES', 5))
OTP_MAX_ATTEMPTS = int(os.getenv('OTP_MAX_ATTEMPTS', 3))
OTP_COOLDOWN_SECONDS = int(os.getenv('OTP_COOLDOWN_SECONDS', 60))
LOGIN_MAX_FAILED_ATTEMPTS = int(os.getenv('LOGIN_MAX_FAILED_ATTEMPTS', 5))
LOGIN_LOCKOUT_SECONDS = int(os.getenv('LOGIN_LOCKOUT_SECONDS', 900))

# Celery / Redis
CELERY_BROKER_URL = os.getenv('REDIS_URL', 'redis://localhost:6379/0')
CELERY_RESULT_BACKEND = os.getenv('REDIS_URL', 'redis://localhost:6379/0')
CELERY_ACCEPT_CONTENT = ['json']
CELERY_TASK_SERIALIZER = 'json'
