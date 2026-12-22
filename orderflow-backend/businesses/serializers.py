import json
from django.contrib.auth import get_user_model
from django.utils.text import slugify
from rest_framework import serializers
from core.permissions import get_membership_permissions
from .models import Business, BusinessMembership, PlatformReport

User = get_user_model()


class JSONDictField(serializers.Field):
    """Accepts either a Python dict (JSON body) or a JSON-encoded string (multipart/form-data)."""

    def to_representation(self, value):
        return value if isinstance(value, dict) else {}

    def to_internal_value(self, data):
        if data is None or data == "":
            return {}
        if isinstance(data, dict):
            return data
        if isinstance(data, str):
            try:
                parsed = json.loads(data)
                if isinstance(parsed, dict):
                    return parsed
            except ValueError as exc:
                raise serializers.ValidationError("Must be valid JSON object.") from exc
        raise serializers.ValidationError("Must be an object.")


class BusinessSerializer(serializers.ModelSerializer):
    owner_email = serializers.EmailField(source="owner.email", read_only=True)
    resolved_logo_url = serializers.SerializerMethodField()
    social_links = JSONDictField(required=False)
    delivery_preferences = JSONDictField(required=False)
    staff_count = serializers.SerializerMethodField()
    order_count = serializers.SerializerMethodField()
    product_count = serializers.SerializerMethodField()
    subscription_plan = serializers.SerializerMethodField()
    subscription_status = serializers.SerializerMethodField()

    class Meta:
        model = Business
        fields = [
            "id",
            "owner",
            "owner_email",
            "name",
            "slug",
            "category",
            "description",
            "logo",
            "logo_url",
            "resolved_logo_url",
            "email",
            "phone",
            "whatsapp_number",
            "instagram_handle",
            "social_links",
            "address",
            "state",
            "city",
            "currency",
            "timezone",
            "delivery_preferences",
            "tax_rate",
            "onboarding_completed",
            "is_active",
            "is_suspended",
            "staff_count",
            "order_count",
            "product_count",
            "subscription_plan",
            "subscription_status",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "owner", "created_at", "updated_at"]

    def validate_slug(self, value):
        cleaned = slugify(value)
        if not cleaned or len(cleaned) < 2:
            raise serializers.ValidationError("Storefront slug must be at least 2 characters.")
        qs = Business.objects.filter(slug__iexact=cleaned)
        if self.instance:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError("This storefront URL slug is already taken.")
        return cleaned

    def get_resolved_logo_url(self, obj):
        if obj.logo:
            request = self.context.get("request")
            return request.build_absolute_uri(obj.logo.url) if request else obj.logo.url
        return obj.logo_url

    def get_staff_count(self, obj):
        return obj.memberships.filter(is_active=True).count()

    def get_order_count(self, obj):
        return obj.orders.count()

    def get_product_count(self, obj):
        return obj.products.count()

    def get_subscription_plan(self, obj):
        sub = getattr(obj, "subscription", None)
        return sub.plan.name if sub and sub.plan else "Starter"

    def get_subscription_status(self, obj):
        sub = getattr(obj, "subscription", None)
        return sub.status if sub else "TRIAL"


class BusinessMembershipSerializer(serializers.ModelSerializer):
    user_email = serializers.EmailField(source="user.email", read_only=True)
    user_name = serializers.SerializerMethodField()
    user_phone = serializers.CharField(source="user.phone", read_only=True)
    permissions = serializers.SerializerMethodField()

    class Meta:
        model = BusinessMembership
        fields = [
            "id",
            "business",
            "user",
            "user_email",
            "user_name",
            "user_phone",
            "role",
            "permissions",
            "is_active",
            "created_at",
        ]
        read_only_fields = ["id", "business", "user", "permissions", "created_at"]

    def get_user_name(self, obj):
        return f"{obj.user.first_name} {obj.user.last_name}".strip() or obj.user.username

    def get_permissions(self, obj):
        return get_membership_permissions(obj.role)


class InviteStaffSerializer(serializers.Serializer):
    email = serializers.EmailField()
    first_name = serializers.CharField(max_length=80, required=False, default="")
    last_name = serializers.CharField(max_length=80, required=False, default="")
    phone = serializers.CharField(max_length=32, required=False, default="", allow_blank=True)
    role = serializers.ChoiceField(
        choices=[
            BusinessMembership.Role.MANAGER,
            BusinessMembership.Role.SALES,
            BusinessMembership.Role.INVENTORY,
            BusinessMembership.Role.DELIVERY,
            BusinessMembership.Role.STAFF,
        ],
        required=False,
        default=BusinessMembership.Role.SALES,
    )
    password = serializers.CharField(write_only=True, min_length=8, required=False, default="StaffPass123!")


class UpdateStaffMembershipSerializer(serializers.Serializer):
    role = serializers.ChoiceField(
        choices=[
            BusinessMembership.Role.MANAGER,
            BusinessMembership.Role.SALES,
            BusinessMembership.Role.INVENTORY,
            BusinessMembership.Role.DELIVERY,
            BusinessMembership.Role.STAFF,
        ],
        required=False,
    )
    is_active = serializers.BooleanField(required=False)


class PlatformReportSerializer(serializers.ModelSerializer):
    business_name = serializers.CharField(source="business.name", read_only=True)

    class Meta:
        model = PlatformReport
        fields = [
            "id",
            "business",
            "business_name",
            "reporter",
            "reporter_email",
            "subject",
            "description",
            "status",
            "resolution_notes",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "reporter", "created_at", "updated_at"]
