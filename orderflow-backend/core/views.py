from rest_framework import viewsets
from rest_framework.response import Response
from rest_framework.views import APIView
from .audit import log_audit
from .models import AuditLog, PlatformSetting
from .permissions import (
    ALL_BUSINESS_PERMISSIONS,
    IsBusinessOwnerOrAdmin,
    IsPlatformAdmin,
    ROLE_PERMISSION_MAP,
    get_membership_permissions,
    get_request_business,
    get_user_membership,
    is_platform_super_admin,
)
from .serializers import AuditLogSerializer, PlatformSettingSerializer


class AuditLogViewSet(viewsets.ReadOnlyModelViewSet):
    """Read-only audit log viewer for Business Owners (scoped) and Super Admins (all)."""

    serializer_class = AuditLogSerializer
    permission_classes = [IsBusinessOwnerOrAdmin]
    filterset_fields = ["action", "object_type"]
    search_fields = ["actor_email", "action", "object_id"]

    def get_queryset(self):
        user = self.request.user
        if is_platform_super_admin(user):
            biz_id = self.request.headers.get("X-Business-ID") or self.request.query_params.get("business_id")
            qs = AuditLog.objects.select_related("business", "actor").all()
            return qs.filter(business_id=biz_id) if biz_id else qs
        business = get_request_business(self.request)
        if not business:
            return AuditLog.objects.none()
        return AuditLog.objects.filter(business=business).select_related("business", "actor")


class PlatformSettingViewSet(viewsets.ModelViewSet):
    queryset = PlatformSetting.objects.all()
    serializer_class = PlatformSettingSerializer
    permission_classes = [IsPlatformAdmin]

    def perform_create(self, serializer):
        obj = serializer.save(updated_by=self.request.user)
        log_audit("platform_setting.created", request=self.request, obj=obj, metadata={"key": obj.key})

    def perform_update(self, serializer):
        obj = serializer.save(updated_by=self.request.user)
        log_audit("platform_setting.updated", request=self.request, obj=obj, metadata={"key": obj.key})


class RolePermissionsMatrixView(APIView):
    """Returns the active user's workspace role, permissions, and full role matrix."""

    def get(self, request):
        business = get_request_business(request)
        membership = get_user_membership(request.user, business)
        is_super = is_platform_super_admin(request.user)
        active_role = "PLATFORM_ADMIN" if is_super else (membership.role if membership else request.user.role)
        granted = (
            ALL_BUSINESS_PERMISSIONS
            if is_super
            else (get_membership_permissions(membership.role) if membership else [])
        )
        return Response(
            {
                "is_platform_admin": is_super,
                "business_id": str(business.id) if business else None,
                "role": active_role,
                "permissions": granted,
                "matrix": {role: sorted(perms) for role, perms in ROLE_PERMISSION_MAP.items()},
            }
        )
