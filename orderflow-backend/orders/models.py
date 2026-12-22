import uuid
from decimal import Decimal
from django.conf import settings
from django.db import models
from django.utils import timezone
from businesses.models import Business
from customers.models import Customer
from products.models import Product, ProductVariation


class PromoCode(models.Model):
    class DiscountType(models.TextChoices):
        PERCENTAGE = "PERCENTAGE", "Percentage (%)"
        FIXED = "FIXED", "Fixed Amount"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    business = models.ForeignKey(
        Business, on_delete=models.CASCADE, related_name="promo_codes"
    )
    code = models.CharField(max_length=40, db_index=True)
    description = models.CharField(max_length=200, blank=True)
    discount_type = models.CharField(
        max_length=16, choices=DiscountType.choices, default=DiscountType.PERCENTAGE
    )
    discount_value = models.DecimalField(max_digits=10, decimal_places=2)
    min_order_amount = models.DecimalField(
        max_digits=12, decimal_places=2, default=Decimal("0.00")
    )
    max_uses = models.PositiveIntegerField(null=True, blank=True)
    uses_count = models.PositiveIntegerField(default=0)
    expires_at = models.DateTimeField(null=True, blank=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ("business", "code")
        ordering = ["-created_at"]

    def save(self, *args, **kwargs):
        self.code = self.code.strip().upper()
        super().save(*args, **kwargs)

    def calculate_discount(self, subtotal: Decimal) -> Decimal:
        if not self.is_active:
            return Decimal("0.00")
        if self.expires_at and timezone.now() > self.expires_at:
            return Decimal("0.00")
        if self.max_uses is not None and self.uses_count >= self.max_uses:
            return Decimal("0.00")
        if subtotal < self.min_order_amount:
            return Decimal("0.00")
        if self.discount_type == self.DiscountType.PERCENTAGE:
            pct = min(max(self.discount_value, Decimal("0")), Decimal("100"))
            return (subtotal * pct / Decimal("100")).quantize(Decimal("0.01"))
        return min(self.discount_value, subtotal).quantize(Decimal("0.01"))

    def __str__(self):
        return f"{self.code} ({self.business.name})"


class Order(models.Model):
    class Channel(models.TextChoices):
        WHATSAPP = "WHATSAPP", "WhatsApp"
        INSTAGRAM = "INSTAGRAM", "Instagram"
        STOREFRONT = "STOREFRONT", "Online Storefront"
        FACEBOOK = "FACEBOOK", "Facebook"
        TIKTOK = "TIKTOK", "TikTok"
        MANUAL = "MANUAL", "Manual / In-Person"
        OTHER = "OTHER", "Other"

    class Status(models.TextChoices):
        NEW_ORDER = "NEW_ORDER", "New Order"
        AWAITING_CONFIRMATION = "AWAITING_CONFIRMATION", "Awaiting Confirmation"
        PENDING = "PENDING", "Pending"
        CONFIRMED = "CONFIRMED", "Confirmed"
        PROCESSING = "PROCESSING", "Processing"
        READY_FOR_DISPATCH = "READY_FOR_DISPATCH", "Ready for Dispatch"
        OUT_FOR_DELIVERY = "OUT_FOR_DELIVERY", "Out for Delivery"
        SHIPPED = "SHIPPED", "Shipped"
        DELIVERED = "DELIVERED", "Delivered"
        COMPLETED = "COMPLETED", "Completed"
        ON_HOLD = "ON_HOLD", "On Hold"
        CANCELLED = "CANCELLED", "Cancelled"
        RETURNED = "RETURNED", "Returned"
        REFUNDED = "REFUNDED", "Refunded"

    class PaymentStatus(models.TextChoices):
        UNPAID = "UNPAID", "Unpaid"
        PARTIAL = "PARTIAL", "Partially Paid"
        PAID = "PAID", "Paid"
        REFUNDED = "REFUNDED", "Refunded"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    business = models.ForeignKey(
        Business, on_delete=models.CASCADE, related_name="orders"
    )
    customer = models.ForeignKey(
        Customer, on_delete=models.PROTECT, related_name="orders"
    )
    order_number = models.CharField(max_length=32, unique=True, db_index=True, blank=True)
    channel = models.CharField(
        max_length=20, choices=Channel.choices, default=Channel.WHATSAPP, db_index=True
    )
    status = models.CharField(
        max_length=24, choices=Status.choices, default=Status.PENDING, db_index=True
    )
    payment_status = models.CharField(
        max_length=16,
        choices=PaymentStatus.choices,
        default=PaymentStatus.UNPAID,
        db_index=True,
    )
    promo_code = models.CharField(max_length=40, blank=True)
    subtotal = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0.00"))
    discount_total = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0.00"))
    tax_amount = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0.00"))
    delivery_fee = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0.00"))
    total_amount = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0.00"))
    amount_paid = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0.00"))

    delivery_address = models.TextField(blank=True)
    delivery_method = models.CharField(max_length=80, blank=True, default="Standard Delivery")
    delivery_notes = models.TextField(blank=True)
    courier_name = models.CharField(max_length=80, blank=True)
    tracking_number = models.CharField(max_length=100, blank=True)
    estimated_delivery_date = models.DateField(null=True, blank=True)
    notes = models.TextField(blank=True)

    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="created_orders",
    )
    assigned_to = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="assigned_orders",
    )
    stock_restored = models.BooleanField(
        default=False,
        help_text="True once stock has been restored after cancellation or return.",
    )
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]

    @property
    def balance_due(self) -> Decimal:
        if self.status in (self.Status.CANCELLED, self.Status.RETURNED, self.Status.REFUNDED):
            return Decimal("0.00")
        return max(self.total_amount - self.amount_paid, Decimal("0.00")).quantize(
            Decimal("0.01")
        )

    def recalculate_totals(self, save=True):
        subtotal = sum((item.line_total for item in self.items.all()), Decimal("0.00"))
        self.subtotal = subtotal.quantize(Decimal("0.01"))
        taxable = max(self.subtotal - (self.discount_total or Decimal("0.00")), Decimal("0.00"))
        tax_rate = getattr(self.business, "tax_rate", Decimal("0.00")) or Decimal("0.00")
        self.tax_amount = (taxable * tax_rate / Decimal("100")).quantize(Decimal("0.01"))
        self.total_amount = max(
            taxable + self.tax_amount + (self.delivery_fee or Decimal("0.00")),
            Decimal("0.00"),
        ).quantize(Decimal("0.01"))
        if save:
            self.save(update_fields=["subtotal", "tax_amount", "total_amount", "updated_at"])

    def sync_payment_status(self, save=True):
        gross_collected = sum(
            (
                p.amount
                for p in self.payments.filter(status__in=["COMPLETED", "REFUNDED"])
            ),
            Decimal("0.00"),
        )
        legacy_refunded = sum(
            (
                p.amount
                for p in self.payments.filter(status="REFUNDED", refunds__isnull=True)
            ),
            Decimal("0.00"),
        )
        explicit_refunds = Decimal("0.00")
        if hasattr(self, "refunds"):
            explicit_refunds = sum(
                (r.amount for r in self.refunds.filter(status="PROCESSED")),
                Decimal("0.00"),
            )

        total_refunded = legacy_refunded + explicit_refunds
        net_paid = max(gross_collected - total_refunded, Decimal("0.00")).quantize(
            Decimal("0.01")
        )
        self.amount_paid = net_paid

        if total_refunded > Decimal("0.00") and net_paid == Decimal("0.00"):
            self.payment_status = self.PaymentStatus.REFUNDED
        elif net_paid >= self.total_amount and self.total_amount > Decimal("0.00"):
            self.payment_status = self.PaymentStatus.PAID
        elif net_paid > Decimal("0.00"):
            self.payment_status = self.PaymentStatus.PARTIAL
        else:
            self.payment_status = self.PaymentStatus.UNPAID
        if save:
            self.save(update_fields=["amount_paid", "payment_status", "updated_at"])

    def save(self, *args, **kwargs):
        if not self.order_number:
            prefix = timezone.now().strftime("OF-%Y%m-")
            suffix = uuid.uuid4().hex[:6].upper()
            self.order_number = f"{prefix}{suffix}"
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.order_number} ({self.business.name})"


class OrderItem(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name="items")
    product = models.ForeignKey(
        Product, on_delete=models.SET_NULL, null=True, blank=True, related_name="order_items"
    )
    variation = models.ForeignKey(
        ProductVariation, on_delete=models.SET_NULL, null=True, blank=True
    )
    product_name = models.CharField(max_length=200)
    variation_name = models.CharField(max_length=160, blank=True)
    unit_price = models.DecimalField(max_digits=12, decimal_places=2)
    unit_cost = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=Decimal("0.00"),
        help_text="Snapshotted unit purchase cost at time of sale for accurate COGS",
    )
    quantity = models.PositiveIntegerField(default=1)
    line_total = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0.00"))

    def save(self, *args, **kwargs):
        self.line_total = (self.unit_price * self.quantity).quantize(Decimal("0.01"))
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.quantity}x {self.product_name}"


class OrderStatusHistory(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    order = models.ForeignKey(
        Order, on_delete=models.CASCADE, related_name="status_history"
    )
    from_status = models.CharField(max_length=24, blank=True)
    to_status = models.CharField(max_length=24)
    changed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True
    )
    note = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
