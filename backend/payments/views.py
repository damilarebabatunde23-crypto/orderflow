from decimal import Decimal
from django.conf import settings
from django.shortcuts import get_object_or_404
from rest_framework import permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from orderflow.permissions import IsBusinessMember, TenantScopedMixin
from orders.models import Order
from subscriptions.models import BusinessSubscription, SubscriptionPlan
from .gateways import PaystackPaymentGateway, get_payment_gateway
from .models import Payment
from .serializers import PaymentSerializer


class PaymentViewSet(TenantScopedMixin, viewsets.ModelViewSet):
    queryset = Payment.objects.select_related("order", "order__customer", "business").all()
    serializer_class = PaymentSerializer
    permission_classes = [IsBusinessMember]
    filterset_fields = ["order", "method", "status"]
    search_fields = ["order__order_number", "provider_reference", "order__customer__full_name"]

    def perform_create(self, serializer):
        business = self.get_business()
        serializer.save(business=business, recorded_by=self.request.user)

    @action(detail=False, methods=["post"], url_path="initialize-gateway")
    def initialize_gateway(self, request):
        business = self.get_business()
        order_id = request.data.get("order")
        provider = request.data.get("provider", "paystack")
        order = get_object_or_404(Order, id=order_id, business=business)
        amount = Decimal(str(request.data.get("amount") or order.balance_due))
        callback_url = (
            request.data.get("callback_url")
            or f"{settings.FRONTEND_BASE_URL.rstrip('/')}/track/{order.order_number}"
        )

        gateway = get_payment_gateway(provider)
        result = gateway.initialize_payment(order, amount, callback_url=callback_url)

        payment = Payment.objects.create(
            business=business,
            order=order,
            amount=amount,
            method=provider.upper() if provider.upper() in Payment.Method.values else Payment.Method.OTHER,
            status=Payment.Status.PENDING if result.status != "FAILED" else Payment.Status.FAILED,
            gateway_provider=result.provider,
            provider_reference=result.reference,
            notes=result.message,
            recorded_by=request.user,
        )
        return Response(
            {
                "payment": PaymentSerializer(payment).data,
                "checkout_url": result.checkout_url,
                "is_live": result.is_live,
                "message": result.message,
            },
            status=status.HTTP_201_CREATED,
        )

    @action(
        detail=False,
        methods=["post"],
        url_path="public-paystack-init",
        permission_classes=[permissions.AllowAny],
    )
    def public_paystack_init(self, request):
        """Allows a storefront customer to initialize a Paystack checkout for their order."""
        order_number = (request.data.get("order_number") or "").strip()
        order = get_object_or_404(
            Order.objects.select_related("business", "customer"),
            order_number__iexact=order_number,
        )
        if order.balance_due <= Decimal("0.00"):
            return Response({"detail": "This order is already paid."}, status=400)

        callback_url = f"{settings.FRONTEND_BASE_URL.rstrip('/')}/track/{order.order_number}"
        gateway = PaystackPaymentGateway()
        result = gateway.initialize_payment(
            order, order.balance_due, callback_url=callback_url, email=order.customer.email
        )
        payment = Payment.objects.create(
            business=order.business,
            order=order,
            amount=order.balance_due,
            method=Payment.Method.PAYSTACK,
            status=Payment.Status.PENDING if result.status != "FAILED" else Payment.Status.FAILED,
            gateway_provider="paystack",
            provider_reference=result.reference,
            notes=result.message,
        )
        return Response(
            {
                "reference": payment.provider_reference,
                "checkout_url": result.checkout_url,
                "is_live": result.is_live,
                "message": result.message,
            },
            status=status.HTTP_201_CREATED,
        )

    @action(
        detail=False,
        methods=["get"],
        url_path="verify-paystack",
        permission_classes=[permissions.AllowAny],
    )
    def verify_paystack(self, request):
        """Verifies a Paystack transaction by reference and marks the order PAID."""
        reference = (request.query_params.get("reference") or "").strip()
        if not reference:
            return Response({"detail": "Missing reference."}, status=400)
        gateway = PaystackPaymentGateway()
        result = gateway.verify_transaction(reference)
        if not result.get("verified"):
            return Response(
                {"verified": False, "detail": result.get("detail") or "Transaction not verified."},
                status=400,
            )

        payment = Payment.objects.filter(provider_reference=reference).first()
        if payment and payment.status != Payment.Status.COMPLETED:
            payment.status = Payment.Status.COMPLETED
            payment.save()

        # Also check if this was a subscription upgrade payment
        meta = (result.get("data") or {}).get("metadata") or {}
        if meta.get("type") == "subscription" and meta.get("business_id") and meta.get("plan_id"):
            sub = BusinessSubscription.objects.filter(business_id=meta["business_id"]).first()
            plan = SubscriptionPlan.objects.filter(id=meta["plan_id"]).first()
            if sub and plan:
                sub.plan = plan
                sub.status = BusinessSubscription.Status.ACTIVE
                sub.save()

        return Response({"verified": True, "reference": reference})

    @action(
        detail=False,
        methods=["post"],
        url_path="webhook",
        permission_classes=[permissions.AllowAny],
    )
    def webhook(self, request):
        """
        Production Paystack Webhook handler.
        Verifies X-Paystack-Signature (HMAC-SHA512) whenever PAYSTACK_SECRET_KEY is set.
        """
        gateway = PaystackPaymentGateway()
        if gateway.secret_key:
            sig = request.headers.get("X-Paystack-Signature", "")
            if not gateway.verify_webhook_signature(request.body, sig):
                return Response({"detail": "Invalid Paystack signature."}, status=401)

        event = request.data.get("event", "")
        data = request.data.get("data") or {}
        reference = data.get("reference") or request.data.get("reference")

        if event == "charge.success" or request.data.get("status", "").upper() == "COMPLETED":
            if reference:
                payment = Payment.objects.filter(provider_reference=reference).first()
                if payment:
                    payment.status = Payment.Status.COMPLETED
                    payment.save()

                meta = data.get("metadata") or {}
                if meta.get("type") == "subscription" and meta.get("business_id") and meta.get("plan_id"):
                    sub = BusinessSubscription.objects.filter(business_id=meta["business_id"]).first()
                    plan = SubscriptionPlan.objects.filter(id=meta["plan_id"]).first()
                    if sub and plan:
                        sub.plan = plan
                        sub.status = BusinessSubscription.Status.ACTIVE
                        sub.save()
                return Response({"status": "processed", "reference": reference})

        return Response({"status": "ignored"})
