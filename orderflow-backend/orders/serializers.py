from decimal import Decimal
from urllib.parse import quote
from django.conf import settings
from django.db import transaction
from rest_framework import serializers
from businesses.models import BusinessMembership
from customers.models import Customer
from products.models import Product, ProductVariation, StockMovement
from subscriptions.limits import check_monthly_order_limit
from .models import Order, OrderItem, OrderStatusHistory, PromoCode


class PromoCodeSerializer(serializers.ModelSerializer):
    class Meta:
        model = PromoCode
        fields = [
            "id",
            "business",
            "code",
            "description",
            "discount_type",
            "discount_value",
            "min_order_amount",
            "max_uses",
            "uses_count",
            "expires_at",
            "is_active",
            "created_at",
        ]
        read_only_fields = ["id", "business", "uses_count", "created_at"]


class OrderItemInputSerializer(serializers.Serializer):
    product = serializers.UUIDField(required=False, allow_null=True)
    variation = serializers.UUIDField(required=False, allow_null=True)
    product_name = serializers.CharField(max_length=200, required=False, allow_blank=True)
    variation_name = serializers.CharField(max_length=160, required=False, allow_blank=True)
    unit_price = serializers.DecimalField(max_digits=12, decimal_places=2, required=False)
    quantity = serializers.IntegerField(min_value=1, default=1)


class OrderItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = OrderItem
        fields = [
            "id",
            "product",
            "variation",
            "product_name",
            "variation_name",
            "unit_price",
            "quantity",
            "line_total",
        ]


class VendorOrderItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = OrderItem
        fields = [
            "id",
            "product",
            "variation",
            "product_name",
            "variation_name",
            "unit_price",
            "unit_cost",
            "quantity",
            "line_total",
        ]


class OrderStatusHistorySerializer(serializers.ModelSerializer):
    changed_by_email = serializers.EmailField(source="changed_by.email", read_only=True)

    class Meta:
        model = OrderStatusHistory
        fields = ["id", "from_status", "to_status", "changed_by_email", "note", "created_at"]


class OrderSerializer(serializers.ModelSerializer):
    customer_name = serializers.CharField(source="customer.full_name", read_only=True)
    customer_phone = serializers.CharField(source="customer.phone", read_only=True)
    customer_whatsapp = serializers.CharField(source="customer.whatsapp_number", read_only=True)
    customer_email = serializers.EmailField(source="customer.email", read_only=True)
    currency = serializers.CharField(source="business.currency", read_only=True)
    balance_due = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)
    items = VendorOrderItemSerializer(many=True, read_only=True)
    status_history = OrderStatusHistorySerializer(many=True, read_only=True)
    created_by_email = serializers.EmailField(source="created_by.email", read_only=True, default="")
    assigned_to_email = serializers.EmailField(source="assigned_to.email", read_only=True, default="")
    assigned_to_name = serializers.SerializerMethodField()
    delivery_id = serializers.SerializerMethodField()
    delivery_status = serializers.SerializerMethodField()
    tracking_url = serializers.SerializerMethodField()
    whatsapp_confirmation_message = serializers.SerializerMethodField()
    whatsapp_confirmation_link = serializers.SerializerMethodField()
    whatsapp_payment_reminder_message = serializers.SerializerMethodField()
    whatsapp_payment_reminder_link = serializers.SerializerMethodField()

    class Meta:
        model = Order
        fields = [
            "id",
            "business",
            "currency",
            "customer",
            "customer_name",
            "customer_phone",
            "customer_whatsapp",
            "customer_email",
            "order_number",
            "channel",
            "status",
            "payment_status",
            "promo_code",
            "subtotal",
            "discount_total",
            "tax_amount",
            "delivery_fee",
            "total_amount",
            "amount_paid",
            "balance_due",
            "delivery_address",
            "delivery_method",
            "delivery_notes",
            "courier_name",
            "tracking_number",
            "estimated_delivery_date",
            "tracking_url",
            "notes",
            "created_by",
            "created_by_email",
            "assigned_to",
            "assigned_to_email",
            "assigned_to_name",
            "stock_restored",
            "delivery_id",
            "delivery_status",
            "items",
            "status_history",
            "whatsapp_confirmation_message",
            "whatsapp_confirmation_link",
            "whatsapp_payment_reminder_message",
            "whatsapp_payment_reminder_link",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "business",
            "order_number",
            "subtotal",
            "tax_amount",
            "total_amount",
            "amount_paid",
            "created_by",
            "stock_restored",
            "created_at",
            "updated_at",
        ]

    def get_assigned_to_name(self, obj):
        if not obj.assigned_to:
            return ""
        full = f"{obj.assigned_to.first_name} {obj.assigned_to.last_name}".strip()
        return full or obj.assigned_to.email

    def get_delivery_id(self, obj):
        rec = getattr(obj, "delivery_record", None)
        return str(rec.id) if rec else None

    def get_delivery_status(self, obj):
        rec = getattr(obj, "delivery_record", None)
        return rec.status if rec else None

    def get_tracking_url(self, obj):
        base = getattr(settings, "FRONTEND_BASE_URL", "http://localhost:5173").rstrip("/")
        return f"{base}/track/{obj.order_number}"

    def _customer_digits(self, obj):
        raw_phone = obj.customer.whatsapp_number or obj.customer.phone or ""
        return "".join(ch for ch in raw_phone if ch.isdigit())

    def get_whatsapp_confirmation_message(self, obj):
        items_text = "\n".join(
            f"- {item.quantity}x {item.product_name}"
            + (f" ({item.variation_name})" if item.variation_name else "")
            + f" - {obj.business.currency} {item.line_total}"
            for item in obj.items.all()
        )
        return (
            f"Hello {obj.customer.full_name}, thank you for your order with *{obj.business.name}*!\n\n"
            f"*Order #:* {obj.order_number}\n"
            f"*Status:* {obj.get_status_display()}\n"
            f"*Payment:* {obj.get_payment_status_display()}\n\n"
            f"*Items:*\n{items_text}\n\n"
            f"*Total:* {obj.business.currency} {obj.total_amount}\n"
            f"*Balance Due:* {obj.business.currency} {obj.balance_due}\n"
            + (f"*Delivery:* {obj.delivery_address}\n" if obj.delivery_address else "")
            + f"*Track your order:* {self.get_tracking_url(obj)}\n"
            + "\nReply here if you have any questions!"
        )

    def get_whatsapp_confirmation_link(self, obj):
        digits = self._customer_digits(obj)
        msg = self.get_whatsapp_confirmation_message(obj)
        return f"https://wa.me/{digits}?text={quote(msg)}" if digits else f"https://wa.me/?text={quote(msg)}"

    def get_whatsapp_payment_reminder_message(self, obj):
        return (
            f"Hi {obj.customer.full_name}, friendly reminder from *{obj.business.name}* regarding your order *{obj.order_number}*.\n\n"
            f"*Order Total:* {obj.business.currency} {obj.total_amount}\n"
            f"*Amount Paid:* {obj.business.currency} {obj.amount_paid}\n"
            f"*Outstanding Balance:* {obj.business.currency} {obj.balance_due}\n\n"
            f"Please complete payment so we can dispatch your order right away. "
            f"Track your order & receipt here: {self.get_tracking_url(obj)}"
        )

    def get_whatsapp_payment_reminder_link(self, obj):
        digits = self._customer_digits(obj)
        msg = self.get_whatsapp_payment_reminder_message(obj)
        return f"https://wa.me/{digits}?text={quote(msg)}" if digits else f"https://wa.me/?text={quote(msg)}"


class PublicOrderTrackingSerializer(serializers.ModelSerializer):
    business_name = serializers.CharField(source="business.name", read_only=True)
    business_slug = serializers.CharField(source="business.slug", read_only=True)
    business_whatsapp = serializers.CharField(source="business.whatsapp_number", read_only=True)
    currency = serializers.CharField(source="business.currency", read_only=True)
    customer_first_name = serializers.SerializerMethodField()
    balance_due = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)
    items = OrderItemSerializer(many=True, read_only=True)
    status_history = OrderStatusHistorySerializer(many=True, read_only=True)
    delivery_info = serializers.SerializerMethodField()

    class Meta:
        model = Order
        fields = [
            "order_number",
            "business_name",
            "business_slug",
            "business_whatsapp",
            "currency",
            "customer_first_name",
            "channel",
            "status",
            "payment_status",
            "promo_code",
            "subtotal",
            "discount_total",
            "tax_amount",
            "delivery_fee",
            "total_amount",
            "amount_paid",
            "balance_due",
            "delivery_method",
            "courier_name",
            "tracking_number",
            "estimated_delivery_date",
            "delivery_info",
            "items",
            "status_history",
            "created_at",
            "updated_at",
        ]

    def get_customer_first_name(self, obj):
        return (obj.customer.full_name or "Customer").split(" ")[0]

    def get_delivery_info(self, obj):
        rec = getattr(obj, "delivery_record", None)
        if not rec:
            return None
        latest_proof = rec.proofs.first()
        return {
            "delivery_number": rec.delivery_number,
            "status": rec.status,
            "provider_type": rec.provider_type,
            "rider_name": rec.rider_name,
            "rider_phone": rec.rider_phone,
            "estimated_delivery_date": rec.estimated_delivery_date,
            "delivered_at": rec.delivered_at,
            "failed_at": rec.failed_at,
            "failure_reason": rec.failure_reason,
            "proof_confirmed": bool(latest_proof),
            "received_by": latest_proof.recipient_received_by if latest_proof else "",
        }


class OrderCreateSerializer(serializers.Serializer):
    customer = serializers.UUIDField(required=False, allow_null=True)
    customer_name = serializers.CharField(max_length=160, required=False, allow_blank=True)
    customer_phone = serializers.CharField(max_length=32, required=False, allow_blank=True)
    customer_email = serializers.EmailField(required=False, allow_blank=True)
    channel = serializers.ChoiceField(choices=Order.Channel.choices, default=Order.Channel.WHATSAPP)
    status = serializers.ChoiceField(
        choices=Order.Status.choices, required=False, default=Order.Status.PENDING
    )
    assigned_to = serializers.UUIDField(required=False, allow_null=True)
    promo_code = serializers.CharField(max_length=40, required=False, allow_blank=True, default="")
    discount_total = serializers.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0.00"))
    delivery_fee = serializers.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0.00"))
    delivery_address = serializers.CharField(required=False, allow_blank=True, default="")
    delivery_method = serializers.CharField(required=False, allow_blank=True, default="Standard Delivery")
    delivery_notes = serializers.CharField(required=False, allow_blank=True, default="")
    courier_name = serializers.CharField(required=False, allow_blank=True, default="")
    tracking_number = serializers.CharField(required=False, allow_blank=True, default="")
    estimated_delivery_date = serializers.DateField(required=False, allow_null=True, default=None)
    notes = serializers.CharField(required=False, allow_blank=True, default="")
    items = OrderItemInputSerializer(many=True)

    def validate_items(self, value):
        if not value:
            raise serializers.ValidationError("At least one order item is required.")
        return value

    @transaction.atomic
    def create(self, validated_data):
        business = self.context["business"]
        check_monthly_order_limit(business)
        user = self.context.get("user")
        items_data = validated_data.pop("items")
        raw_promo = validated_data.pop("promo_code", "").strip().upper()

        customer_id = validated_data.pop("customer", None)
        customer_name = validated_data.pop("customer_name", "")
        customer_phone = validated_data.pop("customer_phone", "")
        customer_email = validated_data.pop("customer_email", "")
        assigned_to_id = validated_data.pop("assigned_to", None)

        assigned_user = None
        if assigned_to_id:
            membership = BusinessMembership.objects.select_related("user").filter(
                business=business, user_id=assigned_to_id, is_active=True
            ).first()
            if not membership:
                raise serializers.ValidationError(
                    {"assigned_to": "Assigned user is not an active member of this business."}
                )
            assigned_user = membership.user

        if customer_id:
            customer = Customer.objects.filter(id=customer_id, business=business).first()
            if not customer:
                raise serializers.ValidationError({"customer": "Customer not found for this business."})
        else:
            if not customer_name or not customer_phone:
                raise serializers.ValidationError(
                    {"customer": "Provide an existing customer ID or customer_name and customer_phone."}
                )
            customer, _ = Customer.objects.get_or_create(
                business=business,
                phone=customer_phone,
                defaults={
                    "full_name": customer_name,
                    "email": customer_email,
                    "whatsapp_number": customer_phone,
                    "shipping_address": validated_data.get("delivery_address", ""),
                },
            )

        order = Order.objects.create(
            business=business,
            customer=customer,
            created_by=user if user and user.is_authenticated else None,
            assigned_to=assigned_user,
            **validated_data,
        )

        for item in items_data:
            product = None
            variation = None
            product_name = item.get("product_name", "")
            variation_name = item.get("variation_name", "")
            unit_price = item.get("unit_price")
            unit_cost = Decimal("0.00")
            qty = item["quantity"]

            if item.get("product"):
                product = Product.objects.filter(id=item["product"], business=business).first()
                if not product:
                    raise serializers.ValidationError({"items": "Invalid product for this business."})
                product_name = product_name or product.name
                unit_price = unit_price if unit_price is not None else product.effective_price
                unit_cost = product.cost_price or Decimal("0.00")

                if item.get("variation"):
                    variation = ProductVariation.objects.filter(
                        id=item["variation"], product=product
                    ).first()
                    if variation:
                        variation_name = f"{variation.name}: {variation.option_value}"
                        unit_price = variation.final_price
                        unit_cost = variation.effective_cost
                        prev_var_qty = variation.stock_quantity
                        variation.stock_quantity = max(0, prev_var_qty - qty)
                        variation.save(update_fields=["stock_quantity"])

                prev_prod_qty = product.stock_quantity
                new_prod_qty = max(0, prev_prod_qty - qty)
                product.stock_quantity = new_prod_qty
                product.save(update_fields=["stock_quantity", "updated_at"])
                StockMovement.objects.create(
                    business=business,
                    product=product,
                    variation=variation,
                    delta=new_prod_qty - prev_prod_qty,
                    previous_quantity=prev_prod_qty,
                    new_quantity=new_prod_qty,
                    reason=StockMovement.Reason.SALE,
                    reference=order.order_number,
                    note=f"Order {order.order_number}",
                    actor=user if user and user.is_authenticated else None,
                )

            if not product_name or unit_price is None:
                raise serializers.ValidationError(
                    {"items": "Each item must reference a product or specify product_name and unit_price."}
                )

            OrderItem.objects.create(
                order=order,
                product=product,
                variation=variation,
                product_name=product_name,
                variation_name=variation_name,
                unit_price=unit_price,
                unit_cost=unit_cost,
                quantity=qty,
            )

        # Calculate subtotal first so promo code discount can be applied accurately
        order.recalculate_totals(save=False)
        if raw_promo:
            promo = PromoCode.objects.filter(
                business=business, code__iexact=raw_promo, is_active=True
            ).first()
            if not promo:
                raise serializers.ValidationError({"promo_code": "Invalid or expired promo code."})
            promo_discount = promo.calculate_discount(order.subtotal)
            if promo_discount <= Decimal("0.00"):
                raise serializers.ValidationError(
                    {"promo_code": f"Promo code '{raw_promo}' does not apply to this order (check minimum spend or expiry)."}
                )
            order.promo_code = promo.code
            order.discount_total = (order.discount_total + promo_discount).quantize(Decimal("0.01"))
            promo.uses_count += 1
            promo.save(update_fields=["uses_count"])

        order.recalculate_totals(save=True)
        OrderStatusHistory.objects.create(
            order=order,
            from_status="",
            to_status=order.status,
            changed_by=user if user and user.is_authenticated else None,
            note="Order created",
        )
        return order
