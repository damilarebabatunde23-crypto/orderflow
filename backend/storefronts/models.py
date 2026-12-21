import uuid
from decimal import Decimal
from django.db import models
from businesses.models import Business


class StorefrontConfig(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    business = models.OneToOneField(
        Business, on_delete=models.CASCADE, related_name="storefront"
    )
    tagline = models.CharField(
        max_length=200,
        blank=True,
        default="Shop our curated collection directly online.",
    )
    banner_image = models.ImageField(upload_to="storefront_banners/", blank=True, null=True)
    banner_image_url = models.URLField(blank=True)
    accent_color = models.CharField(max_length=16, default="#5B21B6")
    welcome_message = models.TextField(blank=True)
    show_out_of_stock = models.BooleanField(default=True)
    enable_whatsapp_checkout = models.BooleanField(default=True)
    enable_online_checkout = models.BooleanField(default=True)
    delivery_fee_flat = models.DecimalField(
        max_digits=10, decimal_places=2, default=Decimal("5.00")
    )
    free_delivery_threshold = models.DecimalField(
        max_digits=10, decimal_places=2, default=Decimal("100.00")
    )
    is_published = models.BooleanField(default=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"Storefront for {self.business.name}"
