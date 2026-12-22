import uuid
from decimal import Decimal
from django.conf import settings
from django.db import models
from django.utils import timezone
from businesses.models import Business
from orders.models import Order


class Delivery(models.Model):
    class Status(models.TextChoices):
        PENDING_ASSIGNMENT = "PENDING_ASSIGNMENT", "Pending Assignment"
        ASSIGNED = "ASSIGNED", "Rider Assigned"
        PICKED_UP = "PICKED_UP", "Picked Up"
        IN_TRANSIT = "IN_TRANSIT", "Out for Delivery"
        DELIVERED = "DELIVERED", "Delivered"
        FAILED = "FAILED", "Failed Delivery"
        RETURNED = "RETURNED", "Returned to Store"
        CANCELLED = "CANCELLED", "Cancelled"

    class ProviderType(models.TextChoices):
        INTERNAL_RIDER = "INTERNAL_RIDER", "In-House Dispatch Rider"
        THIRD_PARTY_RIDER = "THIRD_PARTY_RIDER", "Independent Dispatch Rider"
        GIG_LOGISTICS = "GIG_LOGISTICS", "GIG Logistics"
        DHL = "DHL", "DHL Express"
        KWIK = "KWIK", "Kwik Delivery"
        GOKADA = "GOKADA", "Gokada"
        OTHER_COURIER = "OTHER_COURIER", "Other Courier / Park Waybill"
        STORE_PICKUP = "STORE_PICKUP", "Customer Store Pickup"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    business = models.ForeignKey(
        Business, on_delete=models.CASCADE, related_name="deliveries"
    )
    order = models.OneToOneField(
        Order, on_delete=models.CASCADE, related_name="delivery_record"
    )
    delivery_number = models.CharField(
        max_length=32, unique=True, db_index=True, blank=True
    )

    provider_type = models.CharField(
        max_length=24,
        choices=ProviderType.choices,
        default=ProviderType.INTERNAL_RIDER,
        db_index=True,
    )
    external_provider_ref = models.CharField(
        max_length=120,
        blank=True,
        help_text="External waybill or 3PL logistics tracking reference",
    )

    assigned_rider = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="assigned_deliveries",
    )
    rider_name = models.CharField(max_length=160, blank=True)
    rider_phone = models.CharField(max_length=40, blank=True)
    rider_vehicle = models.CharField(max_length=100, blank=True)

    delivery_charge = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=Decimal("0.00"),
        help_text="Delivery fee billed to customer",
    )
    rider_payout_cost = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=Decimal("0.00"),
        help_text="Actual dispatch expense paid to rider or courier",
    )

    recipient_name = models.CharField(max_length=160, blank=True)
    recipient_phone = models.CharField(max_length=40, blank=True)
    delivery_address = models.TextField(blank=True)
    state = models.CharField(max_length=80, blank=True)
    city = models.CharField(max_length=80, blank=True)
    landmark = models.CharField(
        max_length=200,
        blank=True,
        help_text="Nearest Nigerian bus stop, plaza, or landmark for easy dispatch routing",
    )
    delivery_instructions = models.TextField(blank=True)

    status = models.CharField(
        max_length=24,
        choices=Status.choices,
        default=Status.PENDING_ASSIGNMENT,
        db_index=True,
    )
    estimated_delivery_date = models.DateField(null=True, blank=True)
    dispatched_at = models.DateTimeField(null=True, blank=True)
    delivered_at = models.DateTimeField(null=True, blank=True)
    failed_at = models.DateTimeField(null=True, blank=True)
    failure_reason = models.CharField(max_length=240, blank=True)
    attempts_count = models.PositiveIntegerField(default=0)

    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="created_deliveries",
    )
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]

    def save(self, *args, **kwargs):
        if not self.delivery_number:
            prefix = timezone.now().strftime("OF-DLV-%Y%m-")
            self.delivery_number = f"{prefix}{uuid.uuid4().hex[:6].upper()}"
        if self.assigned_rider and not self.rider_name:
            full = f"{self.assigned_rider.first_name} {self.assigned_rider.last_name}".strip()
            self.rider_name = full or self.assigned_rider.email
        if self.assigned_rider and not self.rider_phone and getattr(self.assigned_rider, "phone", ""):
            self.rider_phone = self.assigned_rider.phone
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.delivery_number} -> {self.order.order_number} ({self.status})"


class DeliveryProof(models.Model):
    """Device-uploaded photographic proof of delivery captured by dispatch rider or vendor."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    delivery = models.ForeignKey(
        Delivery, on_delete=models.CASCADE, related_name="proofs"
    )
    image = models.ImageField(upload_to="delivery_proofs/")
    recipient_received_by = models.CharField(max_length=160, blank=True)
    customer_confirmed = models.BooleanField(default=True)
    note = models.CharField(max_length=300, blank=True)
    uploaded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="uploaded_delivery_proofs",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"Proof for {self.delivery.delivery_number}"
