from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import (
    AdminLoginView, AdminSignupView, AdminUserViewSet, EmployeeRequestOTPView, EmployeeVerifyOTPView,
    CompanyPulseTokenRefreshView, CurrentUserView,
    EmployeeViewSet, DepartmentViewSet, PollCategoryViewSet, PollViewSet,
    PollCommentViewSet, VotingHistoryView, DashboardAnalyticsView, ExportReportView,
    NotificationViewSet, AuditLogViewSet, PublicPosterWallView,
    NowShowingMovieViewSet, MovieShowtimeViewSet, DailyMovieSyncView
)

router = DefaultRouter()
router.register(r'admins', AdminUserViewSet, basename='admin-user')
router.register(r'employees', EmployeeViewSet, basename='employee')
router.register(r'departments', DepartmentViewSet, basename='department')
router.register(r'categories', PollCategoryViewSet, basename='category')
router.register(r'polls', PollViewSet, basename='poll')
router.register(r'comments', PollCommentViewSet, basename='comment')
router.register(r'notifications', NotificationViewSet, basename='notification')
router.register(r'audit-logs', AuditLogViewSet, basename='audit-log')
router.register(r'movies', NowShowingMovieViewSet, basename='now-showing-movie')
router.register(r'showtimes', MovieShowtimeViewSet, basename='movie-showtime')

urlpatterns = [
    # Auth endpoints
    path('auth/admin/login/', AdminLoginView.as_view(), name='admin-login'),
    path('auth/admin/signup/', AdminSignupView.as_view(), name='admin-signup'),
    path('auth/employee/request-otp/', EmployeeRequestOTPView.as_view(), name='employee-request-otp'),
    path('auth/employee/verify-otp/', EmployeeVerifyOTPView.as_view(), name='employee-verify-otp'),
    path('auth/token/refresh/', CompanyPulseTokenRefreshView.as_view(), name='token-refresh'),
    path('auth/me/', CurrentUserView.as_view(), name='current-user'),

    # Voting & Analytics
    path('voting/history/', VotingHistoryView.as_view(), name='voting-history'),
    path('analytics/dashboard/', DashboardAnalyticsView.as_view(), name='analytics-dashboard'),
    path('reports/export/', ExportReportView.as_view(), name='reports-export'),

    # Public login poster wall (strictly image URLs, zero PII)
    path('public/poster-wall/', PublicPosterWallView.as_view(), name='public-poster-wall'),

    # Daily automated movie sync (CRON_SECRET or admin JWT)
    path('movies/daily-sync/', DailyMovieSyncView.as_view(), name='daily-movie-sync'),

    # Router endpoints
    path('', include(router.urls)),
]
