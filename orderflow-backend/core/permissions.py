from rest_framework import permissions
from rest_framework.exceptions import PermissionDenied
from businesses.models import Business, BusinessMembership

# Canonical permission codes used across OrderFlow NG modules
ALL_BUSINESS_PERMISSIONS = [
    "settings.manage",
    "subscriptions.manage",
    "employees.manage",
    "products.view",
    "products.manage",
    "inventory.adjust",
    "orders.view",
    "orders.create",
    "orders.manage",
    "customers.view",
    "customers.manage",
    "payments.view",
    "payments.confirm",
    "deliveries.view",
    "deliveries.assign",
    "deliveries.update",
    "expenses.manage",
    "reports.view",
    "support.create",
]

ROLE_PERMISSION_MAP: dict[str, set[str]] = {
    "OWNER": set(ALL_BUSINESS_PERMISSIONS),
    "MANAGER": {
        "products.view",
        "products.manage",
        "inventory.adjust",
        "orders.view",
        "orders.create",
        "orders.manage",
        "customers.view",
        "customers.manage",
        "payments.view",
        "payments.confirm",
        "deliveries.view",
        "deliveries.assign",
        "deliveries.update",
        "reports.view",
        "support.create",
    },
    "SALES": {
        "products.view",
        "orders.view",
        "orders.create",
        "customers.view",
        "customers.manage",
        "payments.view",
    },
    # Legacy alias mapped to SALES + operational viewing
    "STAFF": {
        "products.view",
        "orders.view",
        "orders.create",
        "customers.view",
        "customers.manage",
        "payments.view",
    },
    "INVENTORY": {
        "products.view",
        "products.manage",
        "inventory.adjust",
    },
    "DELIVERY": {
        "deliveries.view",
        "deliveries.update",
        "orders.view",
    },
}


def is_platform_super_admin(user) -> bool:
    return bool(
        user
        and user.is_authenticated
        and (
            getattr(user, "role", "") in ("PLATFORM_ADMIN", "SUPER_ADMIN")
            or getattr(user, "is_superuser", False)
            or getattr(user, "is_platform_admin", False)
        )
    )


def get_user_business(user, business_id=None):
    """
    Resolve the active Business for a user while enforcing strict multi-tenant isolation.
    - Platform Super Admins can optionally target any business via `business_id` or `X-Business-ID`.
    - Workspace members (Owner, Manager, Sales, Inventory, Delivery) can only access
      active businesses where they hold an active membership.
    """
    if not user or not user.is_authenticated:
        return None

    if is_platform_super_admin(user):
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


def get_user_membership(user, business):
    if not user or not user.is_authenticated or not business:
        return None
    return BusinessMembership.objects.filter(
        user=user, business=business, is_active=True
    ).first()


def get_membership_permissions(role: str) -> list[str]:
    return sorted(ROLE_PERMISSION_MAP.get((role or "").upper(), set()))


def user_has_business_permission(user, business, perm_code: str) -> bool:
    if is_platform_super_admin(user):
        return True
    membership = get_user_membership(user, business)
    if not membership:
        return False
    if business.is_suspended:
        return False
    allowed = ROLE_PERMISSION_MAP.get(membership.role, set())
    return perm_code in allowed


def HasBusinessPermission(perm_code: str):
    """
    Factory returning a DRF permission class enforcing a specific capability code
    (e.g. `HasBusinessPermission("orders.create")`) within the active workspace.
    """

    class _DynamicBusinessPermission(permissions.BasePermission):
        required_permission = perm_code

        def has_permission(self, request, view):
            if not request.user or not request.user.is_authenticated:
                return False
            if is_platform_super_admin(request.user):
                return True
            business = get_request_business(request)
            if not business:
                return False
            return user_has_business_permission(request.user, business, perm_code)

    _DynamicBusinessPermission.__name__ = f"HasPerm_{perm_code.replace('.', '_')}"
    return _DynamicBusinessPermission


class IsPlatformAdmin(permissions.BasePermission):
    def has_permission(self, request, view):
        return is_platform_super_admin(request.user)


class IsBusinessMember(permissions.BasePermission):
    """Allows Platform Super Admins and any active Business workspace member."""

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        if is_platform_super_admin(request.user):
            return True
        return BusinessMembership.objects.filter(
            user=request.user, is_active=True
        ).exists()


class IsBusinessOwnerOrAdmin(permissions.BasePermission):
    """Restricts workspace administration & billing to Business Owners or Super Admins."""

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        if is_platform_super_admin(request.user):
            return True
        business = get_request_business(request)
        if not business:
            return request.user.role == "BUSINESS_OWNER"
        return BusinessMembership.objects.filter(
            user=request.user,
            business=business,
            role=BusinessMembership.Role.OWNER,
            is_active=True,
        ).exists()


class TenantScopedMixin:
    """
    Mixin for DRF ViewSets that guarantees every query and write
    is strictly isolated to the authenticated user's active Business workspace.
    """

    business_field = "business"

    def get_business(self):
        return get_request_business(self.request)

    def get_queryset(self):
        qs = super().get_queryset()
        user = self.request.user
        if not user.is_authenticated:
            return qs.none()
        if is_platform_super_admin(user):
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
            raise PermissionDenied("No active business workspace found for this user.")
        if business.is_suspended and not is_platform_super_admin(self.request.user):
            raise PermissionDenied("This business workspace is currently suspended.")
        serializer.save(**{self.business_field: business})
