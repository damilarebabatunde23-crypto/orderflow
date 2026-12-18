from rest_framework import permissions
from businesses.models import Business, BusinessMembership


def get_user_business(user, business_id=None):
    """
    Resolve the active Business for a user while enforcing strict multi-tenant isolation.
    - Platform Admins can optionally target any business via `business_id` or X-Business-ID header.
    - Business Owners & Staff can only access businesses they own or belong to.
    """
    if not user or not user.is_authenticated:
        return None

    if user.role == "PLATFORM_ADMIN":
        if business_id:
            return Business.objects.filter(id=business_id).first()
        return Business.objects.first()

    qs = Business.objects.filter(
        memberships__user=user,
        memberships__is_active=True,
    ).distinct()
    if business_id:
        return qs.filter(id=business_id).first()
    return qs.first()


def get_request_business(request):
    business_id = (
        request.headers.get("X-Business-ID")
        or request.query_params.get("business_id")
    )
    return get_user_business(request.user, business_id=business_id)


class IsPlatformAdmin(permissions.BasePermission):
    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and (request.user.role == "PLATFORM_ADMIN" or request.user.is_superuser)
        )


class IsBusinessMember(permissions.BasePermission):
    """Allows Platform Admins, Business Owners, and active Business Staff."""

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        if request.user.role == "PLATFORM_ADMIN":
            return True
        if request.user.role in ("BUSINESS_OWNER", "BUSINESS_STAFF"):
            return BusinessMembership.objects.filter(
                user=request.user, is_active=True
            ).exists()
        return False


class IsBusinessOwnerOrAdmin(permissions.BasePermission):
    """Restricts sensitive business configuration to Business Owners or Platform Admins."""

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        if request.user.role == "PLATFORM_ADMIN":
            return True
        return request.user.role == "BUSINESS_OWNER"


class TenantScopedMixin:
    """
    Mixin for DRF ViewSets that guarantees every query and creation
    is strictly scoped to the authenticated user's active Business.
    """

    business_field = "business"

    def get_business(self):
        return get_request_business(self.request)

    def get_queryset(self):
        qs = super().get_queryset()
        user = self.request.user
        if not user.is_authenticated:
            return qs.none()
        if user.role == "PLATFORM_ADMIN":
            business_id = (
                self.request.headers.get("X-Business-ID")
                or self.request.query_params.get("business_id")
            )
            if business_id:
                return qs.filter(**{f"{self.business_field}_id": business_id})
            return qs

        business = self.get_business()
        if not business:
            return qs.none()
        return qs.filter(**{self.business_field: business})

    def perform_create(self, serializer):
        business = self.get_business()
        if not business:
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied("No active business context found for this user.")
        serializer.save(**{self.business_field: business})
