from decimal import Decimal
from django.db.models import Sum
from rest_framework import serializers
from .models import Customer


class CustomerSerializer(serializers.ModelSerializer):
    total_orders = serializers.SerializerMethodField()
    total_spent = serializers.SerializerMethodField()
    outstanding_balance = serializers.SerializerMethodField()
    last_order_date = serializers.SerializerMethodField()
    purchase_frequency_label = serializers.SerializerMethodField()

    class Meta:
        model = Customer
        fields = [
            "id",
            "business",
            "full_name",
            "email",
            "phone",
            "whatsapp_number",
            "instagram_handle",
            "shipping_address",
            "notes",
            "total_orders",
            "total_spent",
            "outstanding_balance",
            "last_order_date",
            "purchase_frequency_label",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "business", "created_at", "updated_at"]

    def get_total_orders(self, obj):
        return obj.orders.exclude(status="CANCELLED").count()

    def get_total_spent(self, obj):
        agg = obj.orders.exclude(status="CANCELLED").aggregate(total=Sum("total_amount"))
        return str((agg["total"] or Decimal("0.00")).quantize(Decimal("0.01")))

    def get_outstanding_balance(self, obj):
        orders = obj.orders.exclude(status="CANCELLED")
        due = sum((o.balance_due for o in orders), Decimal("0.00"))
        return str(due.quantize(Decimal("0.01")))

    def get_last_order_date(self, obj):
        latest = obj.orders.order_by("-created_at").first()
        return latest.created_at if latest else None

    def get_purchase_frequency_label(self, obj):
        count = obj.orders.exclude(status="CANCELLED").count()
        if count >= 5:
            return "VIP Repeat"
        if count >= 2:
            return "Repeat Buyer"
        if count == 1:
            return "First-Time"
        return "Lead"
