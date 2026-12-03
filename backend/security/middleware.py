"""
Security response headers & API payload hardening middleware.
"""

from __future__ import annotations

from django.conf import settings
from django.http import JsonResponse


class SecurityHeadersAndRequestGuardMiddleware:
    """
    Adds strict security headers (CSP, Referrer-Policy, Permissions-Policy, X-Content-Type-Options,
    Cache-Control: no-store on API responses) and enforces request body size limits.
    """

    def __init__(self, get_response):
        self.get_response = get_response
        self.max_body_bytes = int(getattr(settings, 'MAX_API_REQUEST_BYTES', 6 * 1024 * 1024))

    def __call__(self, request):
        content_length = request.META.get('CONTENT_LENGTH')
        if content_length:
            try:
                if int(content_length) > self.max_body_bytes:
                    return JsonResponse(
                        {'error': 'Request payload exceeds maximum allowed size.'},
                        status=413,
                    )
            except (TypeError, ValueError):
                pass

        response = self.get_response(request)

        response.setdefault('X-Content-Type-Options', 'nosniff')
        response.setdefault('X-Frame-Options', 'DENY')
        response.setdefault('Referrer-Policy', 'strict-origin-when-cross-origin')
        response.setdefault('Permissions-Policy', 'camera=(), microphone=(), geolocation=()')

        csp = getattr(
            settings,
            'SECURITY_CONTENT_SECURITY_POLICY',
            "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; "
            "img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; frame-ancestors 'none';",
        )
        if csp:
            response.setdefault('Content-Security-Policy', csp)

        if request.path.startswith('/api/') or request.path.startswith('/v1/'):
            response['Cache-Control'] = 'no-store, no-cache, must-revalidate, private'
            response['Pragma'] = 'no-cache'

        return response
