import os
import sys
from pathlib import Path
from datetime import timedelta
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent

# Load both root .env and backend .env
load_dotenv(BASE_DIR.parent / '.env')
load_dotenv(BASE_DIR / '.env')
load_dotenv()

SECRET_KEY = os.getenv('SECRET_KEY', 'companypulse-super-secret-key-prod-2026')
DEBUG = os.getenv('DEBUG', 'False' if os.getenv('VERCEL') else 'True').lower() == 'true'

ALLOWED_HOSTS = os.getenv('ALLOWED_HOSTS', '*').split(',')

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

# Database configuration: support DATABASE_URL, PostgreSQL with SQLite fallback
# ==============================================================================
# Database Configuration & Strict Local vs Production Separation
# ==============================================================================
# Load DATABASE_URL strictly from environment (no hardcoded credentials in source).
# On Vercel, set DATABASE_URL as a sensitive project environment variable.
DATABASE_URL = os.getenv('DATABASE_URL')

# Deployment indicator:
# - VERCEL is automatically set by the Vercel hosting platform
# - PRODUCTION or DEPLOYED can be set on custom production servers
# - USE_PROD_DB can be manually provided only if an engineer explicitly needs prod DB access
IS_PRODUCTION_DEPLOYMENT = bool(
    os.getenv('VERCEL')
    or os.getenv('PRODUCTION', '').lower() in ('true', '1')
    or os.getenv('ENVIRONMENT', '').lower() == 'production'
    or (os.getenv('USE_PROD_DB', '').lower() in ('true', '1') and DATABASE_URL)
)

if os.getenv('VERCEL') and not DATABASE_URL and 'test' not in sys.argv and not os.getenv('FORCE_SQLITE'):
    raise RuntimeError(
        'DATABASE_URL environment variable is required on Vercel. '
        'Configure it as a sensitive env var in Vercel Project Settings.'
    )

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

AUTH_PASSWORD_VALIDATORS = [
    {'NAME': 'django.contrib.auth.password_validation.UserAttributeSimilarityValidator'},
    {'NAME': 'django.contrib.auth.password_validation.MinimumLengthValidator', 'OPTIONS': {'min_length': 8}},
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

# REST Framework Configuration
REST_FRAMEWORK = {
    'DEFAULT_AUTHENTICATION_CLASSES': (
        'core.auth.CompanyPulseJWTAuthentication',
        'rest_framework.authentication.SessionAuthentication',
    ),
    'DEFAULT_PERMISSION_CLASSES': (
        'rest_framework.permissions.IsAuthenticated',
    ),
    'DEFAULT_PAGINATION_CLASS': 'rest_framework.pagination.PageNumberPagination',
    'PAGE_SIZE': 50,
    'DATETIME_FORMAT': '%Y-%m-%dT%H:%M:%S%z',
}

# Session & SimpleJWT Configuration (24-hour login session by default)
JWT_ACCESS_TOKEN_HOURS = int(os.getenv('JWT_ACCESS_TOKEN_HOURS', 24))
JWT_REFRESH_TOKEN_HOURS = int(os.getenv('JWT_REFRESH_TOKEN_HOURS', 24))
SESSION_COOKIE_AGE = JWT_ACCESS_TOKEN_HOURS * 3600

SIMPLE_JWT = {
    'ACCESS_TOKEN_LIFETIME': timedelta(hours=JWT_ACCESS_TOKEN_HOURS),
    'REFRESH_TOKEN_LIFETIME': timedelta(hours=JWT_REFRESH_TOKEN_HOURS),
    'ROTATE_REFRESH_TOKENS': False,
    'BLACKLIST_AFTER_ROTATION': False,
    'SIGNING_KEY': SECRET_KEY,
    'AUTH_HEADER_TYPES': ('Bearer',),
    'USER_ID_FIELD': 'id',
    'USER_ID_CLAIM': 'user_id',
}

# CORS Configuration
CORS_ALLOW_ALL_ORIGINS = True
CORS_ALLOW_CREDENTIALS = True
CSRF_TRUSTED_ORIGINS = [
    'http://localhost:5173',
    'http://127.0.0.1:5173',
    'https://*.vercel.app',
]
if os.getenv('FRONTEND_URL'):
    CSRF_TRUSTED_ORIGINS.append(os.getenv('FRONTEND_URL'))

# WhiteNoise for serving static files in production if installed
try:
    import whitenoise
    MIDDLEWARE.insert(1, 'whitenoise.middleware.WhiteNoiseMiddleware')
    STATICFILES_STORAGE = 'whitenoise.storage.CompressedManifestStaticFilesStorage'
except ImportError:
    pass

# OTP Configuration
ENABLE_OTP_VERIFICATION = os.getenv('ENABLE_OTP_VERIFICATION', 'False').lower() == 'true'
OTP_DEV_MODE = os.getenv('OTP_DEV_MODE', 'True').lower() == 'true'
OTP_EXPIRY_MINUTES = int(os.getenv('OTP_EXPIRY_MINUTES', 5))
OTP_MAX_ATTEMPTS = int(os.getenv('OTP_MAX_ATTEMPTS', 3))
OTP_COOLDOWN_SECONDS = int(os.getenv('OTP_COOLDOWN_SECONDS', 60))

# Celery / Redis
CELERY_BROKER_URL = os.getenv('REDIS_URL', 'redis://localhost:6379/0')
CELERY_RESULT_BACKEND = os.getenv('REDIS_URL', 'redis://localhost:6379/0')
CELERY_ACCEPT_CONTENT = ['json']
CELERY_TASK_SERIALIZER = 'json'
