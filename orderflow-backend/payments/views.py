from datetime import timedelta
from decimal import Decimal
from django.conf import settings
from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.utils.dateparse import parse_date
from rest_framework import permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from core.audit import log_audit
from core.permissions import HasBusinessPermission, IsBusinessMember, TenantScopedMixin
from orders.models import Order, OrderStatusHistory
from subscriptions.models import BusinessSubscription, SubscriptionPlan
from .gateways import PaystackPaymentGateway, get_payment_gateway
from .models import Payment, PaymentWebhookEvent, Refund
from .serializers import (
    PaymentSerializer,
    PublicBankTransferSubmissionSerializer,
    RefundSerializer,
)

NON_REVENUE_ORDER_STATUSES = ("CANCELLED", "RETURNED", "REFUNDED")


class PaymentViewSet(TenantScopedMixin, viewsets.ModelViewSet):
    queryset = (
        Payment.objects.select_related(
            "order",
            "order__customer",
            "business",
            "recorded_by",
            "verified_by",
            "reconciled_by",
        )
        .prefetch_related("refunds")
        .all()
    )
    serializer_class = PaymentSerializer
    permission_classes = [IsBusinessMember]
    filterset_fields = ["order", "method", "status", "reconciled", "is_verified"]
    search_fields = [
        "order__order_number",
        "provider_reference",
        "order__customer__full_name",
        "sender_name",
        "bank_name",
    ]
    ordering_fields = ["paid_at", "created_at", "amount"]

    def get_permissions(self):
        if self.action in (
            "public_paystack_init",
            "verify_paystack",
            "webhook",
            "submit_bank_transfer",
        ):
            return [permissions.AllowAny()]
        if self.action in ("list", "retrieve", "reconciliation"):
            return [HasBusinessPermission("payments.view")()]
        return [HasBusinessPermission("payments.confirm")()]

    @transaction.atomic
    def perform_create(self, serializer):
        business = self.get_business()
        status_val = serializer.validated_data.get("status", Payment.Status.COMPLETED)
        is_verified = status_val == Payment.Status.COMPLETED
        payment = serializer.save(
            business=business,
            recorded_by=self.request.user,
            is_verified=is_verified,
            verified_by=self.request.user if is_verified else None,
            verified_at=timezone.now() if is_verified else None,
        )
        log_audit(
            "payment.recorded",
            request=self.request,
            business=business,
            obj=payment,
            metadata={
                "order_number": payment.order.order_number,
                "amount": str(payment.amount),
                "method": payment.method,
                "status": payment.status,
                "reference": payment.provider_reference,
            },
        )

    @action(detail=True, methods=["post"], url_path="confirm")
    @transaction.atomic
    def confirm_payment(self, request, pk=None):
        """Manually confirm a PENDING Bank Transfer, COD, POS, or Cash payment after bank verification."""
        payment = self.get_object()
        if payment.status == Payment.Status.COMPLETED:
            return Response(PaymentSerializer(payment).data)
        if payment.method == Payment.Method.PAYSTACK:
            return Response(
                {
                    "detail": "Paystack online transactions must be verified via Paystack API or signed webhook."
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        note = (request.data.get("note") or "").strip()
        payment.status = Payment.Status.COMPLETED
        payment.is_verified = True
        payment.verified_by = request.user
        payment.verified_at = timezone.now()
        payment.paid_at = timezone.now()
        if note:
            payment.notes = f"{payment.notes}\nConfirmed: {note}".strip()
        payment.save()

        log_audit(
            "payment.confirmed",
            request=request,
            business=payment.business,
            obj=payment,
            metadata={
                "order_number": payment.order.order_number,
                "amount": str(payment.amount),
                "method": payment.method,
                "reference": payment.provider_reference,
            },
        )
        return Response(PaymentSerializer(payment).data)

    @action(detail=True, methods=["post"], url_path="reject")
    @transaction.atomic
    def reject_payment(self, request, pk=None):
        """Reject an unverified or fraudulent bank transfer claim without crediting the order."""
        payment = self.get_object()
        if payment.status == Payment.Status.COMPLETED:
            return Response(
                {"detail": "Completed payments cannot be rejected; issue a Refund record instead."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        reason = (request.data.get("reason") or "Transfer not received on bank statement").strip()
        payment.status = Payment.Status.FAILED
        payment.is_verified = False
        payment.verified_by = request.user
        payment.verified_at = timezone.now()
        payment.notes = f"{payment.notes}\nRejected: {reason}".strip()
        payment.save()

        log_audit(
            "payment.rejected",
            request=request,
            business=payment.business,
            obj=payment,
            metadata={
                "order_number": payment.order.order_number,
                "amount": str(payment.amount),
                "reason": reason,
            },
        )
        return Response(PaymentSerializer(payment).data)

    @action(detail=True, methods=["post"], url_path="reconcile")
    @transaction.atomic
    def reconcile_payment(self, request, pk=None):
        """Mark or unmark a completed/refunded payment as reconciled against bank/gateway settlements."""
        payment = self.get_object()
        if payment.status not in (Payment.Status.COMPLETED, Payment.Status.REFUNDED):
            return Response(
                {"detail": "Only completed or refunded payments can be reconciled."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        target_state = request.data.get("reconciled", True)
        payment.reconciled = bool(target_state)
        payment.reconciled_at = timezone.now() if payment.reconciled else None
        payment.reconciled_by = request.user if payment.reconciled else None
        payment.save(update_fields=["reconciled", "reconciled_at", "reconciled_by"])

        log_audit(
            "payment.reconciled",
            request=request,
            business=payment.business,
            obj=payment,
            metadata={
                "reference": payment.provider_reference,
                "reconciled": payment.reconciled,
            },
        )
        return Response(PaymentSerializer(payment).data)

    @action(detail=False, methods=["post"], url_path="bulk-reconcile")
    @transaction.atomic
    def bulk_reconcile(self, request):
        ids = request.data.get("payment_ids") or []
        if not isinstance(ids, list) or not ids:
            return Response(
                {"detail": "Provide a non-empty list of payment_ids."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        qs = self.get_queryset().filter(
            id__in=ids,
            status__in=[Payment.Status.COMPLETED, Payment.Status.REFUNDED],
            reconciled=False,
        )
        now = timezone.now()
        updated_count = qs.update(
            reconciled=True,
            reconciled_at=now,
            reconciled_by=request.user,
        )
        log_audit(
            "payment.bulk_reconciled",
            request=request,
            business=self.get_business(),
            metadata={"updated_count": updated_count},
        )
        return Response({"reconciled_count": updated_count})

    @action(detail=False, methods=["get"], url_path="reconciliation")
    def reconciliation(self, request):
        """Financial payment reconciliation summary distinguishing verified cash, pending claims, fees, refunds & receivables."""
        business = self.get_business()
        payments_qs = self.get_queryset()
        refunds_qs = Refund.objects.filter(business=business) if business else Refund.objects.none()

        date_from = parse_date(request.query_params.get("date_from") or "")
        date_to = parse_date(request.query_params.get("date_to") or "")
        if date_from:
            payments_qs = payments_qs.filter(paid_at__date__gte=date_from)
            refunds_qs = refunds_qs.filter(refunded_at__date__gte=date_from)
        if date_to:
            payments_qs = payments_qs.filter(paid_at__date__lte=date_to)
            refunds_qs = refunds_qs.filter(refunded_at__date__lte=date_to)

        settled_payments = list(
            payments_qs.filter(status__in=[Payment.Status.COMPLETED, Payment.Status.REFUNDED])
        )
        pending_payments = list(payments_qs.filter(status=Payment.Status.PENDING))
        processed_refunds = list(refunds_qs.filter(status=Refund.Status.PROCESSED))

        gross_collected = sum((p.amount for p in settled_payments), Decimal("0.00")).quantize(
            Decimal("0.01")
        )
        gateway_fees_total = sum(
            (p.gateway_fee or Decimal("0.00") for p in settled_payments), Decimal("0.00")
        ).quantize(Decimal("0.01"))
        total_refunded = sum((r.amount for r in processed_refunds), Decimal("0.00")).quantize(
            Decimal("0.01")
        )
        net_settled_revenue = max(
            gross_collected - total_refunded - gateway_fees_total, Decimal("0.00")
        ).quantize(Decimal("0.01"))

        reconciled_items = [p for p in settled_payments if p.reconciled]
        unreconciled_items = [p for p in settled_payments if not p.reconciled]

        reconciled_amount = sum((p.amount for p in reconciled_items), Decimal("0.00")).quantize(
            Decimal("0.01")
        )
        unreconciled_amount = sum(
            (p.amount for p in unreconciled_items), Decimal("0.00")
        ).quantize(Decimal("0.01"))
        pending_amount = sum((p.amount for p in pending_payments), Decimal("0.00")).quantize(
            Decimal("0.01")
        )

        outstanding_receivables = Decimal("0.00")
        discrepancies = []
        if business:
            active_orders = Order.objects.filter(business=business).exclude(
                status__in=NON_REVENUE_ORDER_STATUSES
            )
            for ord_obj in active_orders:
                outstanding_receivables += ord_obj.balance_due
                if (
                    ord_obj.payment_status == Order.PaymentStatus.PAID
                    and ord_obj.amount_paid < ord_obj.total_amount
                ):
                    discrepancies.append(
                        {
                            "type": "PAID_MISMATCH",
                            "order_number": ord_obj.order_number,
                            "detail": f"Order marked PAID but net paid ({ord_obj.amount_paid}) is below total ({ord_obj.total_amount}).",
                        }
                    )

        stale_cutoff = timezone.now() - timedelta(hours=24)
        for pend in pending_payments:
            if pend.created_at <= stale_cutoff:
                discrepancies.append(
                    {
                        "type": "STALE_PENDING_PAYMENT",
                        "order_number": pend.order.order_number,
                        "reference": pend.provider_reference,
                        "detail": f"Pending {pend.get_method_display()} of {pend.amount} awaiting confirmation for >24h.",
                    }
                )

        method_labels = dict(Payment.Method.choices)
        by_method_map: dict[str, dict] = {}
        for p in settled_payments:
            entry = by_method_map.setdefault(
                p.method,
                {
                    "method": p.method,
                    "label": method_labels.get(p.method, p.method),
                    "count": 0,
                    "total_amount": Decimal("0.00"),
                    "reconciled_amount": Decimal("0.00"),
                    "unreconciled_amount": Decimal("0.00"),
                },
            )
            entry["count"] += 1
            entry["total_amount"] += p.amount
            if p.reconciled:
                entry["reconciled_amount"] += p.amount
            else:
                entry["unreconciled_amount"] += p.amount

        by_method = [
            {
                "method": v["method"],
                "label": v["label"],
                "count": v["count"],
                "total_amount": str(v["total_amount"].quantize(Decimal("0.01"))),
                "reconciled_amount": str(v["reconciled_amount"].quantize(Decimal("0.01"))),
                "unreconciled_amount": str(v["unreconciled_amount"].quantize(Decimal("0.01"))),
            }
            for v in by_method_map.values()
        ]

        return Response(
            {
                "currency": business.currency if business else "NGN",
                "gross_collected": str(gross_collected),
                "gateway_fees_total": str(gateway_fees_total),
                "total_refunded": str(total_refunded),
                "net_settled_revenue": str(net_settled_revenue),
                "pending_confirmations_count": len(pending_payments),
                "pending_confirmations_amount": str(pending_amount),
                "reconciled_count": len(reconciled_items),
                "reconciled_amount": str(reconciled_amount),
                "unreconciled_count": len(unreconciled_items),
                "unreconciled_amount": str(unreconciled_amount),
                "outstanding_order_receivables": str(
                    outstanding_receivables.quantize(Decimal("0.01"))
                ),
                "by_method": by_method,
                "discrepancies": discrepancies,
            }
        )

    @action(detail=False, methods=["post"], url_path="initialize-gateway")
    def initialize_gateway(self, request):
        business = self.get_business()
        order_id = request.data.get("order")
        provider = request.data.get("provider", "paystack")
        order = get_object_or_404(Order, id=order_id, business=business)
        amount = Decimal(str(request.data.get("amount") or order.balance_due))
        if amount <= Decimal("0.00"):
            return Response(
                {"detail": "Payment amount must be greater than zero."},
                status=status.HTTP_400_BAD_REQUEST,
            )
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
            method=(
                provider.upper()
                if provider.upper() in Payment.Method.values
                else Payment.Method.OTHER
            ),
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
        url_path="submit-bank-transfer",
        permission_classes=[permissions.AllowAny],
    )
    @transaction.atomic
    def submit_bank_transfer(self, request):
        """
        Public endpoint allowing a customer to notify the vendor of a bank transfer.
        Security: Always creates a PENDING unverified record — NEVER marks the order PAID
        until an authorized workspace Owner/Manager confirms receipt on their bank statement.
        """
        serializer = PublicBankTransferSubmissionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        vals = serializer.validated_data

        order = get_object_or_404(
            Order.objects.select_related("business", "customer"),
            order_number__iexact=vals["order_number"].strip(),
        )
        if order.balance_due <= Decimal("0.00"):
            return Response(
                {"detail": "This order has no outstanding balance."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        amount = vals.get("amount") or order.balance_due
        if amount > order.balance_due:
            amount = order.balance_due

        raw_ref = (vals.get("transfer_reference") or "").strip()
        if raw_ref and Payment.objects.filter(
            business=order.business, provider_reference__iexact=raw_ref
        ).exists():
            return Response(
                {"detail": "This transfer reference has already been submitted."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        payment = Payment.objects.create(
            business=order.business,
            order=order,
            amount=amount,
            method=Payment.Method.BANK_TRANSFER,
            status=Payment.Status.PENDING,
            is_verified=False,
            sender_name=vals["sender_name"],
            bank_name=vals["bank_name"],
            provider_reference=raw_ref,
            notes=vals.get("notes") or "Customer submitted bank transfer notification (awaiting vendor verification).",
        )
        return Response(
            {
                "submitted": True,
                "status": payment.status,
                "reference": payment.provider_reference,
                "detail": "Transfer details received and marked PENDING vendor bank confirmation.",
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
    @transaction.atomic
    def verify_paystack(self, request):
        """Verifies a Paystack transaction directly with Paystack API and marks the payment COMPLETED."""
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

        tx_data = result.get("data") or {}
        fees_kobo = Decimal(str(tx_data.get("fees") or 0))
        gateway_fee = (fees_kobo / Decimal("100")).quantize(Decimal("0.01"))

        payment = Payment.objects.select_for_update().filter(provider_reference=reference).first()
        if payment and payment.status != Payment.Status.COMPLETED:
            paid_kobo = tx_data.get("amount")
            expected_kobo = int((payment.amount * Decimal("100")).quantize(Decimal("1")))
            if paid_kobo is not None and int(paid_kobo) < expected_kobo:
                return Response(
                    {"verified": False, "detail": "Paid amount is less than expected payment amount."},
                    status=400,
                )
            payment.status = Payment.Status.COMPLETED
            payment.is_verified = True
            payment.verified_at = timezone.now()
            payment.gateway_fee = gateway_fee
            payment.save()

        meta = tx_data.get("metadata") or {}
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
    @transaction.atomic
    def webhook(self, request):
        """
        Production Paystack Webhook handler.
        STRICT SECURITY: Always requires PAYSTACK_SECRET_KEY and valid HMAC-SHA512 X-Paystack-Signature.
        Never trusts unsigned payloads in any environment.
        """
        gateway = PaystackPaymentGateway()
        if not gateway.secret_key:
            return Response(
                {"detail": "Paystack webhook secret is not configured."},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        sig = request.headers.get("X-Paystack-Signature", "")
        if not gateway.verify_webhook_signature(request.body, sig):
            return Response(
                {"detail": "Invalid Paystack webhook signature."},
                status=status.HTTP_401_UNAUTHORIZED,
            )

        event = (request.data.get("event") or "").strip()
        data = request.data.get("data") or {}
        reference = (data.get("reference") or "").strip()
        event_id = str(data.get("id") or reference or timezone.now().timestamp())
        event_key = f"paystack:{event}:{event_id}"

        if PaymentWebhookEvent.objects.filter(event_key=event_key).exists():
            return Response({"status": "duplicate_ignored", "reference": reference})

        PaymentWebhookEvent.objects.create(
            provider="paystack",
            event_key=event_key,
            event_type=event,
            reference=reference,
            payload={"event": event, "reference": reference, "amount": data.get("amount")},
        )

        if event == "charge.success" and reference:
            payment = (
                Payment.objects.select_for_update()
                .select_related("business", "order")
                .filter(provider_reference=reference)
                .first()
            )
            if payment:
                paid_kobo = data.get("amount")
                expected_kobo = int((payment.amount * Decimal("100")).quantize(Decimal("1")))
                if paid_kobo is not None and int(paid_kobo) < expected_kobo:
                    log_audit(
                        "payment.webhook_amount_mismatch",
                        business=payment.business,
                        obj=payment,
                        metadata={"expected_kobo": expected_kobo, "paid_kobo": paid_kobo},
                    )
                    return Response(
                        {"detail": "Webhook amount mismatch."},
                        status=status.HTTP_400_BAD_REQUEST,
                    )

                fees_kobo = Decimal(str(data.get("fees") or 0))
                payment.gateway_fee = (fees_kobo / Decimal("100")).quantize(Decimal("0.01"))
                payment.status = Payment.Status.COMPLETED
                payment.is_verified = True
                payment.verified_at = timezone.now()
                payment.paid_at = timezone.now()
                payment.save()
                log_audit(
                    "payment.webhook_verified",
                    business=payment.business,
                    obj=payment,
                    metadata={
                        "reference": reference,
                        "amount": str(payment.amount),
                        "gateway_fee": str(payment.gateway_fee),
                    },
                )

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


class RefundViewSet(TenantScopedMixin, viewsets.ModelViewSet):
    queryset = Refund.objects.select_related(
        "order", "order__customer", "payment", "business", "processed_by"
    ).all()
    serializer_class = RefundSerializer
    permission_classes = [IsBusinessMember]
    filterset_fields = ["order", "payment", "status", "method"]
    search_fields = ["reference", "reason", "order__order_number", "order__customer__full_name"]
    ordering_fields = ["refunded_at", "created_at", "amount"]

    def get_permissions(self):
        if self.action in ("list", "retrieve"):
            return [HasBusinessPermission("payments.view")()]
        return [HasBusinessPermission("payments.confirm")()]

    @transaction.atomic
    def perform_create(self, serializer):
        business = self.get_business()
        refund = serializer.save(business=business, processed_by=self.request.user)
        order = refund.order
        order.refresh_from_db()

        # Automatically transition fully refunded order lifecycle status to REFUNDED if requested or fully refunded
        mark_order_refunded = bool(self.request.data.get("mark_order_refunded", False))
        if (
            refund.status == Refund.Status.PROCESSED
            and (mark_order_refunded or order.payment_status == Order.PaymentStatus.REFUNDED)
            and order.status != Order.Status.REFUNDED
        ):
            old_status = order.status
            order.status = Order.Status.REFUNDED
            order.save(update_fields=["status", "updated_at"])
            OrderStatusHistory.objects.create(
                order=order,
                from_status=old_status,
                to_status=Order.Status.REFUNDED,
                changed_by=self.request.user,
                note=f"Refund {refund.reference}: {refund.reason}",
            )

        log_audit(
            "payment.refund_recorded",
            request=self.request,
            business=business,
            obj=refund,
            metadata={
                "order_number": order.order_number,
                "amount": str(refund.amount),
                "reference": refund.reference,
                "reason": refund.reason,
            },
        )
