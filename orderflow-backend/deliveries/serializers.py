from decimal import Decimal
from rest_framework import serializers
from businesses.models import BusinessMembership
from core.permissions import get_request_business, is_platform_super_admin
from core.validators import validate_uploaded_image
from .models import Delivery, DeliveryProof


class DeliveryProofSerializer(serializers.ModelSerializer):
    url = serializers.SerializerMethodField()
    uploaded_by_email = serializers.EmailField(
        source="uploaded_by.email", read_only=True, default=""
    )
    uploaded_by_name = serializers.SerializerMethodField()

    class Meta:
        model = DeliveryProof
        fields = [
            "id",
            "delivery",
            "image",
            "url",
            "recipient_received_by",
            "customer_confirmed",
            "note",
            "uploaded_by",
            "uploaded_by_email",
            "uploaded_by_name",
            "created_at",
        ]
        read_only_fields = [
            "id",
            "delivery",
            "url",
            "uploaded_by",
            "uploaded_by_email",
            "uploaded_by_name",
            "created_at",
        ]

    def validate_image(self, value):
        return validate_uploaded_image(value)

    def get_url(self, obj):
        if not obj.image:
            return ""
        request = self.context.get("request")
        if request:
            return request.build_absolute_uri(obj.image.url)
        return obj.image.url

    def get_uploaded_by_name(self, obj):
        if not obj.uploaded_by:
            return "Dispatch Staff"
        full = f"{obj.uploaded_by.first_name} {obj.uploaded_by.last_name}".strip()
        return full or obj.uploaded_by.email


class DeliverySerializer(serializers.ModelSerializer):
    currency = serializers.CharField(source="business.currency", read_only=True)
    order_number = serializers.CharField(source="order.order_number", read_only=True)
    order_status = serializers.CharField(source="order.status", read_only=True)
    order_payment_status = serializers.CharField(
        source="order.payment_status", read_only=True
    )
    order_total_amount = serializers.DecimalField(
        source="order.total_amount", max_digits=12, decimal_places=2, read_only=True
    )
    order_balance_due = serializers.DecimalField(
        source="order.balance_due", max_digits=12, decimal_places=2, read_only=True
    )
    assigned_rider_email = serializers.EmailField(
        source="assigned_rider.email", read_only=True, default=""
    )
    proofs = DeliveryProofSerializer(many=True, read_only=True)

    class Meta:
        model = Delivery
        fields = [
            "id",
            "business",
            "currency",
            "order",
            "order_number",
            "order_status",
            "order_payment_status",
            "order_total_amount",
            "order_balance_due",
            "delivery_number",
            "provider_type",
            "external_provider_ref",
            "assigned_rider",
            "assigned_rider_email",
            "rider_name",
            "rider_phone",
            "rider_vehicle",
            "delivery_charge",
            "rider_payout_cost",
            "recipient_name",
            "recipient_phone",
            "delivery_address",
            "state",
            "city",
            "landmark",
            "delivery_instructions",
            "status",
            "estimated_delivery_date",
            "dispatched_at",
            "delivered_at",
            "failed_at",
            "failure_reason",
            "attempts_count",
            "proofs",
            "created_by",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "business",
            "delivery_number",
            "dispatched_at",
            "delivered_at",
            "failed_at",
            "attempts_count",
            "created_by",
            "created_at",
            "updated_at",
        ]

    def validate_delivery_charge(self, value):
        if value < Decimal("0.00"):
            raise serializers.ValidationError("Delivery charge cannot be negative.")
        return value

    def validate_rider_payout_cost(self, value):
        if value < Decimal("0.00"):
            raise serializers.ValidationError("Rider payout cost cannot be negative.")
        return value

    def validate(self, attrs):
        request = self.context.get("request")
        business = get_request_business(request) if request else None
        order = attrs.get("order") or getattr(self.instance, "order", None)
        assigned_rider = attrs.get(
            "assigned_rider",
            getattr(self.instance, "assigned_rider", None),
        )

        if order and business and not is_platform_super_admin(request.user):
            if order.business_id != business.id:
                raise serializers.ValidationError(
                    {"order": "Order does not belong to your active workspace."}
                )

        if self.instance is None and order:
            if Delivery.objects.filter(order=order).exists():
                raise serializers.ValidationError(
                    {"order": f"A delivery request already exists for order {order.order_number}."}
                )

        if assigned_rider and business:
            is_member = BusinessMembership.objects.filter(
                business=business, user=assigned_rider, is_active=True
            ).exists()
            if not is_member:
                raise serializers.ValidationError(
                    {"assigned_rider": "Selected rider is not an active member of this business."}
                )

        return attrs
