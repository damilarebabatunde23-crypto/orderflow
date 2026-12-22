import uuid
from django.conf import settings
from django.db import models
from businesses.models import Business


class Notification(models.Model):
    class Category(models.TextChoices):
        ORDER = "ORDER", "Order Update"
        PAYMENT = "PAYMENT", "Payment Alert"
        DELIVERY = "DELIVERY", "Delivery Update"
        STOCK = "STOCK", "Inventory / Stock Alert"
        MARKETING = "MARKETING", "Messaging & Follow-up"
        SYSTEM = "SYSTEM", "System / Account"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    business = models.ForeignKey(
        Business,
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="notifications",
    )
    recipient = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="notifications",
    )
    category = models.CharField(
        max_length=20, choices=Category.choices, default=Category.SYSTEM, db_index=True
    )
    title = models.CharField(max_length=160)
    message = models.TextField(blank=True)
    link_url = models.CharField(max_length=240, blank=True)
    is_read = models.BooleanField(default=False, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"[{self.category}] {self.title} -> {self.recipient.email}"
