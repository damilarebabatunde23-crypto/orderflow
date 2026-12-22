from decimal import Decimal
from django.contrib.auth import get_user_model
from django.db import transaction
from django.utils.text import slugify
from rest_framework import parsers, permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from core.audit import log_audit
from core.permissions import (
    HasBusinessPermission,
    IsBusinessMember,
    IsBusinessOwnerOrAdmin,
    IsPlatformAdmin,
    get_request_business,
    is_platform_super_admin,
)
from core.validators import validate_uploaded_image
from storefronts.models import StorefrontConfig
from subscriptions.limits import check_staff_limit
from .models import Business, BusinessMembership, PlatformReport
from .serializers import (
    BusinessMembershipSerializer,
    BusinessSerializer,
    InviteStaffSerializer,
    PlatformReportSerializer,
    UpdateStaffMembershipSerializer,
)

User = get_user_model()

MEMBERSHIP_TO_USER_ROLE = {
    BusinessMembership.Role.MANAGER: User.Role.BUSINESS_MANAGER,
    BusinessMembership.Role.SALES: User.Role.SALES_STAFF,
    BusinessMembership.Role.INVENTORY: User.Role.INVENTORY_STAFF,
    BusinessMembership.Role.DELIVERY: User.Role.DELIVERY_STAFF,
    BusinessMembership.Role.STAFF: User.Role.BUSINESS_STAFF,
}


def _sync_storefront_delivery_prefs(business: Business):
    prefs = business.delivery_preferences or {}
    if not isinstance(prefs, dict):
        return
    config, _ = StorefrontConfig.objects.get_or_create(business=business)
    changed = False
    if "default_within_city_fee" in prefs and prefs["default_within_city_fee"] not in ("", None):
        config.delivery_fee_flat = Decimal(str(prefs["default_within_city_fee"]))
        changed = True
    if "free_delivery_threshold" in prefs and prefs["free_delivery_threshold"] not in ("", None):
        config.free_delivery_threshold = Decimal(str(prefs["free_delivery_threshold"]))
        changed = True
    if changed:
        config.save(update_fields=["delivery_fee_flat", "free_delivery_threshold", "updated_at"])


class BusinessViewSet(viewsets.ModelViewSet):
    serializer_class = BusinessSerializer
    permission_classes = [IsBusinessMember]
    search_fields = ["name", "slug", "email", "instagram_handle", "state", "city"]
    filterset_fields = ["is_active", "is_suspended", "currency", "onboarding_completed"]

    def get_queryset(self):
        user = self.request.user
        if not user or not user.is_authenticated:
            return Business.objects.none()
        if is_platform_super_admin(user):
            return Business.objects.all().select_related("owner", "subscription__plan")
        return (
            Business.objects.filter(memberships__user=user, memberships__is_active=True)
            .select_related("owner", "subscription__plan")
            .distinct()
        )

    @action(detail=False, methods=["get"], url_path="check-slug")
    def check_slug(self, request):
        raw = (request.query_params.get("slug") or request.query_params.get("name") or "").strip()
        candidate = slugify(raw) or "my-store"
        current_business = get_request_business(request)

        qs = Business.objects.filter(slug__iexact=candidate)
        if current_business:
            qs = qs.exclude(pk=current_business.pk)
        available = not qs.exists()

        suggestion = candidate
        if not available:
            counter = 2
            while (
                Business.objects.filter(slug__iexact=f"{candidate}-{counter}")
                .exclude(pk=current_business.pk if current_business else None)
                .exists()
            ):
                counter += 1
            suggestion = f"{candidate}-{counter}"

        return Response(
            {
                "slug": candidate,
                "available": available,
                "suggestion": suggestion,
                "storefront_path": f"/store/{suggestion if not available else candidate}",
            }
        )

    @action(
        detail=False,
        methods=["get", "patch"],
        url_path="current",
        parser_classes=[parsers.MultiPartParser, parsers.FormParser, parsers.JSONParser],
    )
    def current(self, request):
        business = get_request_business(request)
        if not business:
            return Response(
                {"detail": "No active business found."},
                status=status.HTTP_404_NOT_FOUND,
            )
        if request.method == "PATCH":
            if not IsBusinessOwnerOrAdmin().has_permission(request, self):
                return Response(
                    {"detail": "Only the business owner can update workspace settings."},
                    status=status.HTTP_403_FORBIDDEN,
                )
            if "logo" in request.FILES:
                validate_uploaded_image(request.FILES["logo"])
                business.logo = request.FILES["logo"]
                business.save(update_fields=["logo", "updated_at"])
            payload = {k: v for k, v in request.data.items() if k != "logo"}
            serializer = self.get_serializer(
                business, data=payload, partial=True, context={"request": request}
            )
            serializer.is_valid(raise_exception=True)
            business = serializer.save()
            _sync_storefront_delivery_prefs(business)
            log_audit(
                "business.updated",
                request=request,
                business=business,
                obj=business,
            )
            return Response(self.get_serializer(business, context={"request": request}).data)
        return Response(self.get_serializer(business, context={"request": request}).data)

    @action(
        detail=False,
        methods=["post"],
        url_path="complete-onboarding",
        permission_classes=[IsBusinessOwnerOrAdmin],
        parser_classes=[parsers.MultiPartParser, parsers.FormParser, parsers.JSONParser],
    )
    @transaction.atomic
    def complete_onboarding(self, request):
        business = get_request_business(request)
        if not business:
            return Response(
                {"detail": "No active business workspace found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        if "logo" in request.FILES:
            validate_uploaded_image(request.FILES["logo"])
            business.logo = request.FILES["logo"]
            business.save(update_fields=["logo", "updated_at"])

        payload = {k: v for k, v in request.data.items() if k != "logo"}
        payload["onboarding_completed"] = True

        serializer = self.get_serializer(
            business, data=payload, partial=True, context={"request": request}
        )
        serializer.is_valid(raise_exception=True)
        business = serializer.save(onboarding_completed=True)
        _sync_storefront_delivery_prefs(business)

        log_audit(
            "business.onboarding_completed",
            request=request,
            business=business,
            obj=business,
            metadata={"slug": business.slug, "category": business.category, "state": business.state},
        )
        return Response(self.get_serializer(business, context={"request": request}).data)

    @action(detail=False, methods=["get"], url_path="staff")
    def staff(self, request):
        business = get_request_business(request)
        if not business:
            return Response([], status=status.HTTP_200_OK)
        members = business.memberships.select_related("user").order_by("created_at")
        return Response(BusinessMembershipSerializer(members, many=True).data)

    @action(
        detail=False,
        methods=["post"],
        url_path="invite-staff",
        permission_classes=[HasBusinessPermission("employees.manage")],
    )
    def invite_staff(self, request):
        business = get_request_business(request)
        if not business:
            return Response({"detail": "No active business."}, status=status.HTTP_400_BAD_REQUEST)
        check_staff_limit(business)
        serializer = InviteStaffSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        email = serializer.validated_data["email"].lower()
        target_role = serializer.validated_data.get("role", BusinessMembership.Role.SALES)
        user = User.objects.filter(email__iexact=email).first()
        if not user:
            base = email.split("@")[0][:24]
            username = base
            idx = 1
            while User.objects.filter(username=username).exists():
                username = f"{base}{idx}"
                idx += 1
            user = User.objects.create_user(
                username=username,
                email=email,
                password=serializer.validated_data["password"],
                first_name=serializer.validated_data.get("first_name", ""),
                last_name=serializer.validated_data.get("last_name", ""),
                phone=serializer.validated_data.get("phone", ""),
                role=MEMBERSHIP_TO_USER_ROLE.get(target_role, User.Role.SALES_STAFF),
            )
        elif user == business.owner:
            return Response(
                {"detail": "This email belongs to the workspace owner."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        membership, _ = BusinessMembership.objects.update_or_create(
            business=business,
            user=user,
            defaults={"role": target_role, "is_active": True},
        )
        log_audit(
            "employee.invited",
            request=request,
            business=business,
            obj=membership,
            metadata={"email": email, "role": target_role},
        )
        return Response(
            BusinessMembershipSerializer(membership).data,
            status=status.HTTP_201_CREATED,
        )

    @action(
        detail=False,
        methods=["patch", "delete"],
        url_path=r"staff/(?P<membership_id>[^/.]+)",
        permission_classes=[HasBusinessPermission("employees.manage")],
    )
    def manage_staff_member(self, request, membership_id=None):
        business = get_request_business(request)
        membership = (
            BusinessMembership.objects.select_related("user")
            .filter(id=membership_id, business=business)
            .first()
        )
        if not membership:
            return Response({"detail": "Employee record not found."}, status=status.HTTP_404_NOT_FOUND)
        if membership.role == BusinessMembership.Role.OWNER:
            return Response(
                {"detail": "Cannot modify or remove the business owner."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if request.method == "DELETE":
            removed_email = membership.user.email
            membership.delete()
            log_audit(
                "employee.removed",
                request=request,
                business=business,
                metadata={"email": removed_email, "membership_id": str(membership_id)},
            )
            return Response(status=status.HTTP_204_NO_CONTENT)

        serializer = UpdateStaffMembershipSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        if "role" in serializer.validated_data:
            new_role = serializer.validated_data["role"]
            membership.role = new_role
            mapped_user_role = MEMBERSHIP_TO_USER_ROLE.get(new_role)
            if mapped_user_role and not membership.user.is_platform_admin:
                membership.user.role = mapped_user_role
                membership.user.save(update_fields=["role", "updated_at"])
        if "is_active" in serializer.validated_data:
            membership.is_active = serializer.validated_data["is_active"]
        membership.save(update_fields=["role", "is_active"])

        log_audit(
            "employee.updated",
            request=request,
            business=business,
            obj=membership,
            metadata={"email": membership.user.email, "role": membership.role, "is_active": membership.is_active},
        )
        return Response(BusinessMembershipSerializer(membership).data)

    @action(
        detail=True,
        methods=["post"],
        url_path="toggle-suspend",
        permission_classes=[IsPlatformAdmin],
    )
    def toggle_suspend(self, request, pk=None):
        business = self.get_object()
        business.is_suspended = not business.is_suspended
        business.is_active = not business.is_suspended
        business.save(update_fields=["is_suspended", "is_active", "updated_at"])
        log_audit(
            "business.suspension_toggled",
            request=request,
            business=business,
            obj=business,
            metadata={"is_suspended": business.is_suspended},
        )
        return Response(self.get_serializer(business).data)


class PlatformReportViewSet(viewsets.ModelViewSet):
    queryset = PlatformReport.objects.select_related("business", "reporter").all()
    serializer_class = PlatformReportSerializer
    filterset_fields = ["status", "business"]
    search_fields = ["subject", "description", "reporter_email"]

    def get_permissions(self):
        if self.action == "create":
            return [permissions.AllowAny()]
        return [IsPlatformAdmin()]

    def perform_create(self, serializer):
        reporter = self.request.user if self.request.user.is_authenticated else None
        serializer.save(
            reporter=reporter,
            reporter_email=serializer.validated_data.get("reporter_email")
            or (reporter.email if reporter else ""),
        )
