from decimal import Decimal
from rest_framework import serializers
from core.permissions import get_request_business, is_platform_super_admin
from orders.models import Order
from .models import Payment, Refund


class PaymentSerializer(serializers.ModelSerializer):
    order_number = serializers.CharField(source="order.order_number", read_only=True)
    customer_name = serializers.CharField(source="order.customer.full_name", read_only=True)
    customer_phone = serializers.CharField(source="order.customer.phone", read_only=True)
    currency = serializers.CharField(source="business.currency", read_only=True)
    recorded_by_email = serializers.EmailField(
        source="recorded_by.email", read_only=True, default=""
    )
    verified_by_email = serializers.EmailField(
        source="verified_by.email", read_only=True, default=""
    )
    reconciled_by_email = serializers.EmailField(
        source="reconciled_by.email", read_only=True, default=""
    )
    refunded_amount = serializers.SerializerMethodField()

    class Meta:
        model = Payment
        fields = [
            "id",
            "business",
            "currency",
            "order",
            "order_number",
            "customer_name",
            "customer_phone",
            "amount",
            "gateway_fee",
            "refunded_amount",
            "method",
            "status",
            "gateway_provider",
            "provider_reference",
            "sender_name",
            "bank_name",
            "is_verified",
            "verified_by",
            "verified_by_email",
            "verified_at",
            "reconciled",
            "reconciled_at",
            "reconciled_by",
            "reconciled_by_email",
            "paid_at",
            "notes",
            "recorded_by",
            "recorded_by_email",
            "created_at",
        ]
        read_only_fields = [
            "id",
            "business",
            "gateway_fee",
            "is_verified",
            "verified_by",
            "verified_at",
            "reconciled",
            "reconciled_at",
            "reconciled_by",
            "recorded_by",
            "created_at",
        ]

    def get_refunded_amount(self, obj):
        total = sum(
            (r.amount for r in obj.refunds.filter(status="PROCESSED")),
            Decimal("0.00"),
        )
        return str(total.quantize(Decimal("0.01")))

    def validate_amount(self, value):
        if value <= Decimal("0.00"):
            raise serializers.ValidationError("Payment amount must be greater than zero.")
        return value

    def validate_order(self, value):
        request = self.context.get("request")
        if request and not is_platform_super_admin(request.user):
            business = get_request_business(request)
            if not business or value.business_id != business.id:
                raise serializers.ValidationError("Order does not belong to your business.")
        return value

    def validate(self, attrs):
        request = self.context.get("request")
        business = get_request_business(request) if request else None
        method = attrs.get("method", getattr(self.instance, "method", Payment.Method.BANK_TRANSFER))
        status_val = attrs.get("status", getattr(self.instance, "status", Payment.Status.COMPLETED))
        ref = (attrs.get("provider_reference") or "").strip()

        # Never trust unverified frontend Paystack COMPLETED claims
        if self.instance is None and method == Payment.Method.PAYSTACK and status_val == Payment.Status.COMPLETED:
            raise serializers.ValidationError(
                {
                    "status": "Paystack payments cannot be marked COMPLETED manually. Use verified Paystack webhook or transaction verification."
                }
            )

        # Prevent duplicate payment records by transaction reference within the workspace
        if ref and business:
            dup_qs = Payment.objects.filter(
                business=business, provider_reference__iexact=ref
            )
            if self.instance:
                dup_qs = dup_qs.exclude(pk=self.instance.pk)
            if dup_qs.exists():
                raise serializers.ValidationError(
                    {
                        "provider_reference": f"A payment with reference '{ref}' already exists for this business."
                    }
                )
        return attrs


class PublicBankTransferSubmissionSerializer(serializers.Serializer):
    order_number = serializers.CharField(max_length=32)
    amount = serializers.DecimalField(max_digits=12, decimal_places=2, required=False)
    sender_name = serializers.CharField(max_length=160)
    bank_name = serializers.CharField(max_length=120)
    transfer_reference = serializers.CharField(max_length=120, required=False, allow_blank=True, default="")
    notes = serializers.CharField(max_length=400, required=False, allow_blank=True, default="")

    def validate_amount(self, value):
        if value is not None and value <= Decimal("0.00"):
            raise serializers.ValidationError("Transfer amount must be greater than zero.")
        return value


class RefundSerializer(serializers.ModelSerializer):
    order_number = serializers.CharField(source="order.order_number", read_only=True)
    customer_name = serializers.CharField(source="order.customer.full_name", read_only=True)
    currency = serializers.CharField(source="business.currency", read_only=True)
    payment_reference = serializers.CharField(
        source="payment.provider_reference", read_only=True, default=""
    )
    processed_by_email = serializers.EmailField(
        source="processed_by.email", read_only=True, default=""
    )

    class Meta:
        model = Refund
        fields = [
            "id",
            "business",
            "currency",
            "order",
            "order_number",
            "customer_name",
            "payment",
            "payment_reference",
            "amount",
            "reason",
            "method",
            "status",
            "reference",
            "notes",
            "processed_by",
            "processed_by_email",
            "refunded_at",
            "created_at",
        ]
        read_only_fields = ["id", "business", "processed_by", "created_at"]

    def validate_amount(self, value):
        if value <= Decimal("0.00"):
            raise serializers.ValidationError("Refund amount must be greater than zero.")
        return value

    def validate(self, attrs):
        request = self.context.get("request")
        business = get_request_business(request) if request else None
        order: Order = attrs.get("order") or getattr(self.instance, "order", None)
        payment: Payment | None = attrs.get("payment") or getattr(self.instance, "payment", None)
        amount: Decimal = attrs.get("amount", Decimal("0.00"))
        ref = (attrs.get("reference") or "").strip()

        if business and order and order.business_id != business.id and not is_platform_super_admin(request.user):
            raise serializers.ValidationError({"order": "Order does not belong to your business."})

        if payment and order and payment.order_id != order.id:
            raise serializers.ValidationError(
                {"payment": "Selected payment does not belong to the specified order."}
            )

        if self.instance is None and order:
            order.sync_payment_status(save=False)
            if amount > order.amount_paid:
                raise serializers.ValidationError(
                    {
                        "amount": f"Refund amount ({amount}) cannot exceed net amount paid on this order ({order.amount_paid})."
                    }
                )

        if self.instance is None and payment:
            already_refunded = sum(
                (r.amount for r in payment.refunds.filter(status=Refund.Status.PROCESSED)),
                Decimal("0.00"),
            )
            remaining = max(payment.amount - already_refunded, Decimal("0.00"))
            if amount > remaining:
                raise serializers.ValidationError(
                    {
                        "amount": f"Refund amount ({amount}) exceeds remaining refundable amount on this payment ({remaining})."
                    }
                )

        if ref and business:
            dup = Refund.objects.filter(business=business, reference__iexact=ref)
            if self.instance:
                dup = dup.exclude(pk=self.instance.pk)
            if dup.exists():
                raise serializers.ValidationError(
                    {"reference": f"A refund with reference '{ref}' already exists."}
                )

        return attrs
