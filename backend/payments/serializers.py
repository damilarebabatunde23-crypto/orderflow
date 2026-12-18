from rest_framework import serializers
from orders.models import Order
from .models import Payment


class PaymentSerializer(serializers.ModelSerializer):
    order_number = serializers.CharField(source="order.order_number", read_only=True)
    customer_name = serializers.CharField(source="order.customer.full_name", read_only=True)

    class Meta:
        model = Payment
        fields = [
            "id",
            "business",
            "order",
            "order_number",
            "customer_name",
            "amount",
            "method",
            "status",
            "gateway_provider",
            "provider_reference",
            "paid_at",
            "notes",
            "recorded_by",
            "created_at",
        ]
        read_only_fields = ["id", "business", "recorded_by", "created_at"]

    def validate_order(self, value):
        request = self.context.get("request")
        if request and request.user.role != "PLATFORM_ADMIN":
            from orderflow.permissions import get_request_business
            business = get_request_business(request)
            if not business or value.business_id != business.id:
                raise serializers.ValidationError("Order does not belong to your business.")
        return value
