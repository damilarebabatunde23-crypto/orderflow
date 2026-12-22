import uuid
from datetime import timedelta
from django.db import models
from django.utils import timezone
from businesses.models import Business


class SubscriptionPlan(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.CharField(max_length=80, unique=True)
    slug = models.SlugField(max_length=80, unique=True)
    description = models.TextField(blank=True)
    currency = models.CharField(max_length=10, default="NGN")
    price_monthly = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    price_annual = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0,
        help_text="Annual billing price (configured by Super Admin; 0 falls back to 10x monthly).",
    )
    trial_days = models.PositiveIntegerField(default=14)
    grace_period_days = models.PositiveIntegerField(default=5)
    max_products = models.PositiveIntegerField(default=50)
    max_orders_per_month = models.PositiveIntegerField(default=200)
    max_staff = models.PositiveIntegerField(default=2)
    has_whatsapp_api = models.BooleanField(default=False)
    has_pdf_reports = models.BooleanField(default=True)
    has_analytics_bi = models.BooleanField(default=True)
    has_custom_domain = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["price_monthly"]

    def __str__(self):
        return f"{self.name} ({self.currency} {self.price_monthly}/mo)"


def default_period_end():
    return timezone.now() + timedelta(days=30)


class BusinessSubscription(models.Model):
    class Status(models.TextChoices):
        TRIAL = "TRIAL", "Free Trial"
        ACTIVE = "ACTIVE", "Active"
        GRACE_PERIOD = "GRACE_PERIOD", "Grace Period"
        PAST_DUE = "PAST_DUE", "Past Due"
        EXPIRED = "EXPIRED", "Expired"
        CANCELLED = "CANCELLED", "Cancelled"

    class BillingCycle(models.TextChoices):
        MONTHLY = "MONTHLY", "Monthly"
        ANNUAL = "ANNUAL", "Annual"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    business = models.OneToOneField(
        Business, on_delete=models.CASCADE, related_name="subscription"
    )
    plan = models.ForeignKey(
        SubscriptionPlan,
        on_delete=models.PROTECT,
        related_name="subscriptions",
    )
    billing_cycle = models.CharField(
        max_length=12, choices=BillingCycle.choices, default=BillingCycle.MONTHLY
    )
    status = models.CharField(
        max_length=20, choices=Status.choices, default=Status.TRIAL, db_index=True
    )
    current_period_start = models.DateTimeField(default=timezone.now)
    current_period_end = models.DateTimeField(default=default_period_end)
    trial_ends_at = models.DateTimeField(null=True, blank=True)
    grace_period_ends_at = models.DateTimeField(null=True, blank=True)
    cancel_at_period_end = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]

    @property
    def is_in_grace_period(self) -> bool:
        return bool(
            self.status == self.Status.GRACE_PERIOD
            and self.grace_period_ends_at
            and timezone.now() <= self.grace_period_ends_at
        )

    @property
    def days_remaining(self) -> int:
        target = self.grace_period_ends_at if self.status == self.Status.GRACE_PERIOD else self.current_period_end
        if not target:
            return 0
        delta = (target - timezone.now()).days
        return max(0, delta)

    def __str__(self):
        return f"{self.business.name} - {self.plan.name} ({self.status})"


class SubscriptionInvoice(models.Model):
    class Status(models.TextChoices):
        PENDING = "PENDING", "Pending"
        PAID = "PAID", "Paid"
        FAILED = "FAILED", "Failed"
        VOID = "VOID", "Void"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    business = models.ForeignKey(
        Business, on_delete=models.CASCADE, related_name="subscription_invoices"
    )
    subscription = models.ForeignKey(
        BusinessSubscription,
        on_delete=models.CASCADE,
        related_name="invoices",
    )
    plan = models.ForeignKey(
        SubscriptionPlan,
        on_delete=models.PROTECT,
        related_name="invoices",
    )
    invoice_number = models.CharField(max_length=40, unique=True, db_index=True, blank=True)
    amount = models.DecimalField(max_digits=12, decimal_places=2)
    currency = models.CharField(max_length=10, default="NGN")
    billing_cycle = models.CharField(
        max_length=12,
        choices=BusinessSubscription.BillingCycle.choices,
        default=BusinessSubscription.BillingCycle.MONTHLY,
    )
    status = models.CharField(
        max_length=16, choices=Status.choices, default=Status.PENDING, db_index=True
    )
    payment_reference = models.CharField(max_length=160, blank=True, db_index=True)
    billing_period_start = models.DateTimeField(default=timezone.now)
    billing_period_end = models.DateTimeField(default=default_period_end)
    paid_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def save(self, *args, **kwargs):
        if not self.invoice_number:
            prefix = timezone.now().strftime("OF-INV-%Y%m-")
            self.invoice_number = f"{prefix}{uuid.uuid4().hex[:6].upper()}"
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.invoice_number} ({self.business.name} - {self.status})"
