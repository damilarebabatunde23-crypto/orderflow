from rest_framework import serializers
from .models import BusinessSubscription, SubscriptionPlan


class SubscriptionPlanSerializer(serializers.ModelSerializer):
    class Meta:
        model = SubscriptionPlan
        fields = [
            "id",
            "name",
            "slug",
            "description",
            "price_monthly",
            "max_products",
            "max_orders_per_month",
            "max_staff",
            "has_whatsapp_api",
            "has_pdf_reports",
            "is_active",
        ]


class BusinessSubscriptionSerializer(serializers.ModelSerializer):
    plan_detail = SubscriptionPlanSerializer(source="plan", read_only=True)
    business_name = serializers.CharField(source="business.name", read_only=True)

    class Meta:
        model = BusinessSubscription
        fields = [
            "id",
            "business",
            "business_name",
            "plan",
            "plan_detail",
            "status",
            "current_period_start",
            "current_period_end",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]
