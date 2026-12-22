from decimal import Decimal
from django.db.models import Sum
from rest_framework import serializers
from .models import Customer, CustomerNote

NON_REVENUE_ORDER_STATUSES = ("CANCELLED", "RETURNED", "REFUNDED")


class CustomerNoteSerializer(serializers.ModelSerializer):
    author_email = serializers.EmailField(source="author.email", read_only=True, default="")
    author_name = serializers.SerializerMethodField()

    class Meta:
        model = CustomerNote
        fields = [
            "id",
            "customer",
            "author",
            "author_email",
            "author_name",
            "body",
            "created_at",
        ]
        read_only_fields = ["id", "customer", "author", "author_email", "author_name", "created_at"]

    def get_author_name(self, obj):
        if not obj.author:
            return "System"
        full = f"{obj.author.first_name} {obj.author.last_name}".strip()
        return full or obj.author.email


class CustomerSerializer(serializers.ModelSerializer):
    total_orders = serializers.SerializerMethodField()
    total_spent = serializers.SerializerMethodField()
    outstanding_balance = serializers.SerializerMethodField()
    last_order_date = serializers.SerializerMethodField()
    purchase_frequency_label = serializers.SerializerMethodField()
    is_repeat_customer = serializers.SerializerMethodField()
    customer_notes = CustomerNoteSerializer(many=True, read_only=True)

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
            "state",
            "city",
            "shipping_address",
            "segment",
            "whatsapp_opt_in",
            "marketing_opt_in",
            "notes",
            "total_orders",
            "total_spent",
            "outstanding_balance",
            "last_order_date",
            "purchase_frequency_label",
            "is_repeat_customer",
            "customer_notes",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "business", "created_at", "updated_at"]

    def get_total_orders(self, obj):
        return obj.orders.exclude(status__in=NON_REVENUE_ORDER_STATUSES).count()

    def get_total_spent(self, obj):
        agg = obj.orders.exclude(status__in=NON_REVENUE_ORDER_STATUSES).aggregate(
            total=Sum("total_amount")
        )
        return str((agg["total"] or Decimal("0.00")).quantize(Decimal("0.01")))

    def get_outstanding_balance(self, obj):
        orders = obj.orders.exclude(status__in=NON_REVENUE_ORDER_STATUSES)
        due = sum((o.balance_due for o in orders), Decimal("0.00"))
        return str(due.quantize(Decimal("0.01")))

    def get_last_order_date(self, obj):
        latest = obj.orders.order_by("-created_at").first()
        return latest.created_at if latest else None

    def get_is_repeat_customer(self, obj):
        return self.get_total_orders(obj) >= 2

    def get_purchase_frequency_label(self, obj):
        count = self.get_total_orders(obj)
        if count >= 5:
            return "VIP Repeat"
        if count >= 2:
            return "Repeat Buyer"
        if count == 1:
            return "First-Time"
        return "Lead"
