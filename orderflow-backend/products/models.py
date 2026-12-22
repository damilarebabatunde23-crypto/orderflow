import uuid
from decimal import Decimal
from django.conf import settings
from django.db import models
from django.utils.text import slugify
from businesses.models import Business
from categories.models import Category


class Product(models.Model):
    class DiscountType(models.TextChoices):
        NONE = "NONE", "No Discount"
        PERCENTAGE = "PERCENTAGE", "Percentage (%)"
        FIXED = "FIXED", "Fixed Amount"

    class Status(models.TextChoices):
        ACTIVE = "ACTIVE", "Active"
        DRAFT = "DRAFT", "Draft"
        ARCHIVED = "ARCHIVED", "Archived"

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
    sku = models.CharField(max_length=64, blank=True, db_index=True)
    description = models.TextField(blank=True)
    base_price = models.DecimalField(
        max_digits=12, decimal_places=2, help_text="Selling price"
    )
    cost_price = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=Decimal("0.00"),
        help_text="Purchase / unit cost for COGS & profit calculation",
    )
    discount_type = models.CharField(
        max_length=16, choices=DiscountType.choices, default=DiscountType.NONE
    )
    discount_value = models.DecimalField(
        max_digits=12, decimal_places=2, default=Decimal("0.00")
    )
    stock_quantity = models.IntegerField(default=0)
    low_stock_threshold = models.PositiveIntegerField(default=5)
    primary_image_url = models.URLField(blank=True)
    status = models.CharField(
        max_length=16, choices=Status.choices, default=Status.ACTIVE, db_index=True
    )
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
    def unit_profit(self) -> Decimal:
        cost = self.cost_price or Decimal("0.00")
        return (self.effective_price - cost).quantize(Decimal("0.01"))

    @property
    def profit_margin_pct(self) -> Decimal:
        eff = self.effective_price
        if eff <= Decimal("0.00"):
            return Decimal("0.00")
        return ((self.unit_profit / eff) * Decimal("100")).quantize(Decimal("0.1"))

    @property
    def is_low_stock(self) -> bool:
        return 0 < self.stock_quantity <= self.low_stock_threshold

    @property
    def is_out_of_stock(self) -> bool:
        return self.stock_quantity <= 0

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
        # Keep status and legacy is_active synchronized
        if "status" in kwargs.get("update_fields", []) if kwargs.get("update_fields") else True:
            if self.status in (self.Status.ARCHIVED, self.Status.DRAFT):
                self.is_active = False
            elif self.status == self.Status.ACTIVE and not self.is_active and not self.pk:
                self.is_active = False
                self.status = self.Status.DRAFT
            elif self.status == self.Status.ACTIVE:
                self.is_active = True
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
        ordering = ["-is_primary", "sort_order", "created_at"]


class ProductVariation(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    product = models.ForeignKey(
        Product, on_delete=models.CASCADE, related_name="variations"
    )
    name = models.CharField(max_length=80, help_text="e.g. Size, Color, Volume")
    option_value = models.CharField(max_length=120, help_text="e.g. Large, Midnight Navy, 100ml")
    sku = models.CharField(max_length=64, blank=True)
    price_adjustment = models.DecimalField(
        max_digits=10, decimal_places=2, default=Decimal("0.00")
    )
    cost_price = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        null=True,
        blank=True,
        help_text="Optional unit cost override for this variation",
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

    @property
    def effective_cost(self) -> Decimal:
        if self.cost_price is not None:
            return self.cost_price.quantize(Decimal("0.01"))
        return (self.product.cost_price or Decimal("0.00")).quantize(Decimal("0.01"))

    def __str__(self):
        return f"{self.product.name} - {self.name}: {self.option_value}"


class StockMovement(models.Model):
    """Immutable ledger tracking every stock quantity change across products & variations."""

    class Reason(models.TextChoices):
        INITIAL = "INITIAL", "Initial Stock"
        RESTOCK = "RESTOCK", "Restock / Purchase"
        SALE = "SALE", "Order Sale"
        RETURN = "RETURN", "Customer Return"
        CANCEL = "CANCEL", "Order Cancelled"
        DAMAGE = "DAMAGE", "Damaged / Expired"
        ADJUSTMENT = "ADJUSTMENT", "Manual Audit Adjustment"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    business = models.ForeignKey(
        Business, on_delete=models.CASCADE, related_name="stock_movements"
    )
    product = models.ForeignKey(
        Product, on_delete=models.CASCADE, related_name="stock_movements"
    )
    variation = models.ForeignKey(
        ProductVariation,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="stock_movements",
    )
    delta = models.IntegerField(help_text="Signed change (+ for additions, - for deductions)")
    previous_quantity = models.IntegerField()
    new_quantity = models.IntegerField()
    reason = models.CharField(
        max_length=20, choices=Reason.choices, default=Reason.ADJUSTMENT, db_index=True
    )
    reference = models.CharField(max_length=100, blank=True)
    note = models.CharField(max_length=255, blank=True)
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="stock_movements",
    )
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        sign = "+" if self.delta >= 0 else ""
        return f"{self.product.name}: {sign}{self.delta} ({self.reason})"
