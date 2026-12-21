from django.contrib.auth import get_user_model
from rest_framework import serializers
from .models import Business, BusinessMembership, PlatformReport

User = get_user_model()


class BusinessSerializer(serializers.ModelSerializer):
    owner_email = serializers.EmailField(source="owner.email", read_only=True)
    resolved_logo_url = serializers.SerializerMethodField()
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
            "description",
            "logo",
            "logo_url",
            "resolved_logo_url",
            "email",
            "phone",
            "whatsapp_number",
            "instagram_handle",
            "address",
            "currency",
            "tax_rate",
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

    class Meta:
        model = BusinessMembership
        fields = ["id", "business", "user", "user_email", "user_name", "role", "is_active", "created_at"]
        read_only_fields = ["id", "business", "user", "created_at"]

    def get_user_name(self, obj):
        return f"{obj.user.first_name} {obj.user.last_name}".strip() or obj.user.username


class InviteStaffSerializer(serializers.Serializer):
    email = serializers.EmailField()
    first_name = serializers.CharField(max_length=80, required=False, default="")
    last_name = serializers.CharField(max_length=80, required=False, default="")
    password = serializers.CharField(write_only=True, min_length=8, required=False, default="StaffPass123!")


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
