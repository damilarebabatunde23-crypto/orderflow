from django.urls import path
from rest_framework.routers import DefaultRouter
from .views import AuditLogViewSet, PlatformSettingViewSet, RolePermissionsMatrixView

router = DefaultRouter()
router.register("audit-logs", AuditLogViewSet, basename="audit-logs")
router.register("admin/settings", PlatformSettingViewSet, basename="platform-settings")

urlpatterns = [
    path("auth/permissions/", RolePermissionsMatrixView.as_view(), name="auth-permissions"),
] + router.urls
