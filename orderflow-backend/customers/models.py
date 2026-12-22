import uuid
from django.conf import settings
from django.db import models
from businesses.models import Business


class Customer(models.Model):
    class Segment(models.TextChoices):
        NEW = "NEW", "New Customer"
        REGULAR = "REGULAR", "Regular Buyer"
        VIP = "VIP", "VIP Customer"
        WHOLESALE = "WHOLESALE", "Wholesale / Bulk"
        AT_RISK = "AT_RISK", "Inactive / At Risk"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    business = models.ForeignKey(
        Business, on_delete=models.CASCADE, related_name="customers"
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="customer_profiles",
    )
    full_name = models.CharField(max_length=160)
    email = models.EmailField(blank=True)
    phone = models.CharField(max_length=32, db_index=True)
    whatsapp_number = models.CharField(max_length=32, blank=True)
    instagram_handle = models.CharField(max_length=80, blank=True)
    state = models.CharField(max_length=80, blank=True)
    city = models.CharField(max_length=80, blank=True)
    shipping_address = models.TextField(blank=True)
    segment = models.CharField(
        max_length=20, choices=Segment.choices, default=Segment.NEW, db_index=True
    )
    whatsapp_opt_in = models.BooleanField(default=True)
    marketing_opt_in = models.BooleanField(default=False)
    notes = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.full_name} ({self.phone})"


class CustomerNote(models.Model):
    """Structured CRM note thread attached to a customer profile."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    customer = models.ForeignKey(
        Customer, on_delete=models.CASCADE, related_name="customer_notes"
    )
    author = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="authored_customer_notes",
    )
    body = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"Note on {self.customer.full_name}"
