from django.contrib.auth import get_user_model
from rest_framework import parsers, permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from orderflow.permissions import (
    IsBusinessMember,
    IsBusinessOwnerOrAdmin,
    IsPlatformAdmin,
    get_request_business,
)
from subscriptions.limits import check_staff_limit
from .models import Business, BusinessMembership, PlatformReport
from .serializers import (
    BusinessMembershipSerializer,
    BusinessSerializer,
    InviteStaffSerializer,
    PlatformReportSerializer,
)

User = get_user_model()


class BusinessViewSet(viewsets.ModelViewSet):
    serializer_class = BusinessSerializer
    permission_classes = [IsBusinessMember]
    search_fields = ["name", "slug", "email", "instagram_handle"]
    filterset_fields = ["is_active", "is_suspended"]

    def get_queryset(self):
        user = self.request.user
        if user.role == "PLATFORM_ADMIN":
            return Business.objects.all().select_related("owner", "subscription__plan")
        return Business.objects.filter(
            memberships__user=user, memberships__is_active=True
        ).select_related("owner", "subscription__plan").distinct()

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
            if "logo" in request.FILES:
                business.logo = request.FILES["logo"]
                business.save(update_fields=["logo", "updated_at"])
            serializer = self.get_serializer(
                business, data=request.data, partial=True, context={"request": request}
            )
            serializer.is_valid(raise_exception=True)
            serializer.save()
            return Response(self.get_serializer(business, context={"request": request}).data)
        return Response(self.get_serializer(business, context={"request": request}).data)

    @action(detail=False, methods=["get"], url_path="staff")
    def staff(self, request):
        business = get_request_business(request)
        if not business:
            return Response([], status=status.HTTP_200_OK)
        members = business.memberships.select_related("user").all()
        return Response(BusinessMembershipSerializer(members, many=True).data)

    @action(
        detail=False,
        methods=["post"],
        url_path="invite-staff",
        permission_classes=[IsBusinessOwnerOrAdmin],
    )
    def invite_staff(self, request):
        business = get_request_business(request)
        if not business:
            return Response({"detail": "No active business."}, status=status.HTTP_400_BAD_REQUEST)
        check_staff_limit(business)
        serializer = InviteStaffSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        email = serializer.validated_data["email"].lower()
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
                role=User.Role.BUSINESS_STAFF,
            )
        membership, _ = BusinessMembership.objects.update_or_create(
            business=business,
            user=user,
            defaults={"role": BusinessMembership.Role.STAFF, "is_active": True},
        )
        return Response(
            BusinessMembershipSerializer(membership).data,
            status=status.HTTP_201_CREATED,
        )

    @action(
        detail=False,
        methods=["delete"],
        url_path=r"staff/(?P<membership_id>[^/.]+)",
        permission_classes=[IsBusinessOwnerOrAdmin],
    )
    def remove_staff(self, request, membership_id=None):
        business = get_request_business(request)
        membership = BusinessMembership.objects.filter(
            id=membership_id, business=business
        ).first()
        if not membership:
            return Response({"detail": "Staff member not found."}, status=status.HTTP_404_NOT_FOUND)
        if membership.role == BusinessMembership.Role.OWNER:
            return Response(
                {"detail": "Cannot remove the business owner."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        membership.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)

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
