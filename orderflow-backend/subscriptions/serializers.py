from rest_framework import serializers
from .models import BusinessSubscription, SubscriptionInvoice, SubscriptionPlan


class SubscriptionPlanSerializer(serializers.ModelSerializer):
    class Meta:
        model = SubscriptionPlan
        fields = [
            "id",
            "name",
            "slug",
            "description",
            "currency",
            "price_monthly",
            "price_annual",
            "trial_days",
            "grace_period_days",
            "max_products",
            "max_orders_per_month",
            "max_staff",
            "has_whatsapp_api",
            "has_pdf_reports",
            "has_analytics_bi",
            "has_custom_domain",
            "is_active",
        ]


class SubscriptionInvoiceSerializer(serializers.ModelSerializer):
    plan_name = serializers.CharField(source="plan.name", read_only=True)
    business_name = serializers.CharField(source="business.name", read_only=True)

    class Meta:
        model = SubscriptionInvoice
        fields = [
            "id",
            "business",
            "business_name",
            "subscription",
            "plan",
            "plan_name",
            "invoice_number",
            "amount",
            "currency",
            "billing_cycle",
            "status",
            "payment_reference",
            "billing_period_start",
            "billing_period_end",
            "paid_at",
            "created_at",
        ]
        read_only_fields = ["id", "invoice_number", "created_at"]


class BusinessSubscriptionSerializer(serializers.ModelSerializer):
    plan_detail = SubscriptionPlanSerializer(source="plan", read_only=True)
    business_name = serializers.CharField(source="business.name", read_only=True)
    is_in_grace_period = serializers.BooleanField(read_only=True)
    days_remaining = serializers.IntegerField(read_only=True)

    class Meta:
        model = BusinessSubscription
        fields = [
            "id",
            "business",
            "business_name",
            "plan",
            "plan_detail",
            "billing_cycle",
            "status",
            "current_period_start",
            "current_period_end",
            "trial_ends_at",
            "grace_period_ends_at",
            "cancel_at_period_end",
            "is_in_grace_period",
            "days_remaining",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "business", "created_at", "updated_at"]
