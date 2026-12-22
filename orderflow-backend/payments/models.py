import uuid
from decimal import Decimal
from django.conf import settings
from django.db import models
from django.utils import timezone
from businesses.models import Business
from orders.models import Order


class Payment(models.Model):
    class Method(models.TextChoices):
        BANK_TRANSFER = "BANK_TRANSFER", "Bank Transfer"
        COD = "COD", "Cash on Delivery"
        CASH = "CASH", "Cash / POS"
        PAYSTACK = "PAYSTACK", "Paystack Online"
        CARD = "CARD", "Card / POS Terminal"
        FLUTTERWAVE = "FLUTTERWAVE", "Flutterwave"
        STRIPE = "STRIPE", "Stripe"
        MOBILE_MONEY = "MOBILE_MONEY", "Mobile Money / USSD"
        OTHER = "OTHER", "Other"

    class Status(models.TextChoices):
        PENDING = "PENDING", "Pending Confirmation"
        COMPLETED = "COMPLETED", "Completed / Verified"
        FAILED = "FAILED", "Failed / Rejected"
        REFUNDED = "REFUNDED", "Refunded"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    business = models.ForeignKey(
        Business, on_delete=models.CASCADE, related_name="payments"
    )
    order = models.ForeignKey(
        Order, on_delete=models.CASCADE, related_name="payments"
    )
    amount = models.DecimalField(max_digits=12, decimal_places=2)
    gateway_fee = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=Decimal("0.00"),
        help_text="Verified payment gateway processing fee",
    )
    method = models.CharField(
        max_length=24, choices=Method.choices, default=Method.BANK_TRANSFER, db_index=True
    )
    status = models.CharField(
        max_length=16, choices=Status.choices, default=Status.COMPLETED, db_index=True
    )
    gateway_provider = models.CharField(max_length=40, blank=True)
    provider_reference = models.CharField(max_length=160, blank=True, db_index=True)

    # Bank transfer / payer verification metadata
    sender_name = models.CharField(max_length=160, blank=True)
    bank_name = models.CharField(max_length=120, blank=True)
    is_verified = models.BooleanField(default=False)
    verified_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="verified_payments",
    )
    verified_at = models.DateTimeField(null=True, blank=True)

    # Reconciliation tracking
    reconciled = models.BooleanField(default=False, db_index=True)
    reconciled_at = models.DateTimeField(null=True, blank=True)
    reconciled_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="reconciled_payments",
    )

    paid_at = models.DateTimeField(default=timezone.now)
    notes = models.TextField(blank=True)
    recorded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-paid_at", "-created_at"]

    @property
    def net_amount(self) -> Decimal:
        refunded = sum(
            (r.amount for r in self.refunds.filter(status="PROCESSED")),
            Decimal("0.00"),
        )
        return max(self.amount - refunded - (self.gateway_fee or Decimal("0.00")), Decimal("0.00")).quantize(
            Decimal("0.01")
        )

    def save(self, *args, **kwargs):
        if not self.provider_reference:
            prefix = timezone.now().strftime("OF-PAY-%Y%m-")
            self.provider_reference = f"{prefix}{uuid.uuid4().hex[:6].upper()}"
        super().save(*args, **kwargs)
        self.order.sync_payment_status(save=True)

    def __str__(self):
        return f"{self.order.order_number} - {self.amount} ({self.status})"


class Refund(models.Model):
    class Status(models.TextChoices):
        PENDING = "PENDING", "Pending"
        PROCESSED = "PROCESSED", "Processed"
        FAILED = "FAILED", "Failed"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    business = models.ForeignKey(
        Business, on_delete=models.CASCADE, related_name="refunds"
    )
    order = models.ForeignKey(
        Order, on_delete=models.CASCADE, related_name="refunds"
    )
    payment = models.ForeignKey(
        Payment,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="refunds",
    )
    amount = models.DecimalField(max_digits=12, decimal_places=2)
    reason = models.CharField(max_length=240)
    method = models.CharField(
        max_length=24, choices=Payment.Method.choices, default=Payment.Method.BANK_TRANSFER
    )
    status = models.CharField(
        max_length=16, choices=Status.choices, default=Status.PROCESSED, db_index=True
    )
    reference = models.CharField(max_length=120, blank=True, db_index=True)
    notes = models.TextField(blank=True)
    processed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="processed_refunds",
    )
    refunded_at = models.DateTimeField(default=timezone.now)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-refunded_at", "-created_at"]

    def save(self, *args, **kwargs):
        if not self.reference:
            prefix = timezone.now().strftime("OF-RFD-%Y%m-")
            self.reference = f"{prefix}{uuid.uuid4().hex[:6].upper()}"
        super().save(*args, **kwargs)
        if self.payment_id and self.status == self.Status.PROCESSED:
            total_payment_refunds = sum(
                (r.amount for r in self.payment.refunds.filter(status=self.Status.PROCESSED)),
                Decimal("0.00"),
            )
            if total_payment_refunds >= self.payment.amount and self.payment.status != Payment.Status.REFUNDED:
                Payment.objects.filter(pk=self.payment_id).update(status=Payment.Status.REFUNDED)
        self.order.sync_payment_status(save=True)

    def __str__(self):
        return f"Refund {self.reference} ({self.amount}) on {self.order.order_number}"


class PaymentWebhookEvent(models.Model):
    """Immutable log of verified payment gateway webhook deliveries for idempotency & audit."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    provider = models.CharField(max_length=32, default="paystack", db_index=True)
    event_key = models.CharField(max_length=180, unique=True, db_index=True)
    event_type = models.CharField(max_length=80)
    reference = models.CharField(max_length=160, blank=True, db_index=True)
    payload = models.JSONField(default=dict)
    processed_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-processed_at"]
