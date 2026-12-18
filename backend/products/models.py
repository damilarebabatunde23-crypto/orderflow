import uuid
from decimal import Decimal
from django.db import models
from django.utils.text import slugify
from businesses.models import Business
from categories.models import Category


class Product(models.Model):
    class DiscountType(models.TextChoices):
        NONE = "NONE", "No Discount"
        PERCENTAGE = "PERCENTAGE", "Percentage (%)"
        FIXED = "FIXED", "Fixed Amount"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    business = models.ForeignKey(
        Business, on_delete=models.CASCADE, related_name="products"
    )
    category = models.ForeignKey(
        Category,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="products",
    )
    name = models.CharField(max_length=200)
    slug = models.SlugField(max_length=220, blank=True)
    sku = models.CharField(max_length=64, blank=True)
    description = models.TextField(blank=True)
    base_price = models.DecimalField(max_digits=12, decimal_places=2)
    discount_type = models.CharField(
        max_length=16, choices=DiscountType.choices, default=DiscountType.NONE
    )
    discount_value = models.DecimalField(
        max_digits=12, decimal_places=2, default=Decimal("0.00")
    )
    stock_quantity = models.IntegerField(default=0)
    low_stock_threshold = models.PositiveIntegerField(default=5)
    primary_image_url = models.URLField(blank=True)
    is_active = models.BooleanField(default=True, db_index=True)
    is_featured = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        unique_together = ("business", "slug")
        ordering = ["-created_at"]

    @property
    def effective_price(self) -> Decimal:
        price = self.base_price or Decimal("0.00")
        if self.discount_type == self.DiscountType.PERCENTAGE and self.discount_value:
            pct = min(max(self.discount_value, Decimal("0")), Decimal("100"))
            discounted = price * (Decimal("1") - pct / Decimal("100"))
            return discounted.quantize(Decimal("0.01"))
        if self.discount_type == self.DiscountType.FIXED and self.discount_value:
            discounted = max(price - self.discount_value, Decimal("0.00"))
            return discounted.quantize(Decimal("0.01"))
        return price.quantize(Decimal("0.01"))

    @property
    def is_low_stock(self) -> bool:
        return 0 < self.stock_quantity <= self.low_stock_threshold

    def save(self, *args, **kwargs):
        if not self.slug:
            base = slugify(self.name) or "product"
            slug = base
            counter = 1
            while (
                Product.objects.filter(business=self.business, slug=slug)
                .exclude(pk=self.pk)
                .exists()
            ):
                slug = f"{base}-{counter}"
                counter += 1
            self.slug = slug
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.name} ({self.business.name})"


class ProductImage(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    product = models.ForeignKey(
        Product, on_delete=models.CASCADE, related_name="images"
    )
    image = models.ImageField(upload_to="product_images/", blank=True, null=True)
    image_url = models.URLField(blank=True)
    alt_text = models.CharField(max_length=200, blank=True)
    is_primary = models.BooleanField(default=False)
    sort_order = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["sort_order", "created_at"]


class ProductVariation(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    product = models.ForeignKey(
        Product, on_delete=models.CASCADE, related_name="variations"
    )
    name = models.CharField(max_length=80, help_text="e.g. Size, Color, Pack")
    option_value = models.CharField(max_length=120, help_text="e.g. Large, Midnight Purple")
    sku = models.CharField(max_length=64, blank=True)
    price_adjustment = models.DecimalField(
        max_digits=10, decimal_places=2, default=Decimal("0.00")
    )
    stock_quantity = models.IntegerField(default=0)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["name", "option_value"]

    @property
    def final_price(self) -> Decimal:
        return max(
            self.product.effective_price + (self.price_adjustment or Decimal("0.00")),
            Decimal("0.00"),
        ).quantize(Decimal("0.01"))

    def __str__(self):
        return f"{self.product.name} - {self.name}: {self.option_value}"
