import uuid
from django.conf import settings
from django.db import models
from django.utils.text import slugify


class Business(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="owned_businesses",
    )
    name = models.CharField(max_length=160)
    slug = models.SlugField(max_length=180, unique=True, db_index=True)
    category = models.CharField(max_length=80, blank=True, default="General Retail")
    description = models.TextField(blank=True)
    logo = models.ImageField(upload_to="business_logos/", blank=True, null=True)
    logo_url = models.URLField(blank=True)
    email = models.EmailField(blank=True)
    phone = models.CharField(max_length=32, blank=True)
    whatsapp_number = models.CharField(
        max_length=32,
        blank=True,
        help_text="International format without + or spaces, e.g. 2348012345678",
    )
    instagram_handle = models.CharField(max_length=80, blank=True)
    social_links = models.JSONField(
        default=dict,
        blank=True,
        help_text="Optional social links: tiktok, facebook, twitter, website",
    )
    address = models.TextField(blank=True)
    state = models.CharField(max_length=80, blank=True)
    city = models.CharField(max_length=80, blank=True)
    currency = models.CharField(max_length=10, default="NGN")
    timezone = models.CharField(max_length=64, default="Africa/Lagos")
    delivery_preferences = models.JSONField(
        default=dict,
        blank=True,
        help_text="Pickup, within-city fee, interstate fee, free delivery threshold, delivery window",
    )
    tax_rate = models.DecimalField(
        max_digits=5,
        decimal_places=2,
        default=0,
        help_text="Optional VAT/Tax percentage applied to orders (e.g. 7.50 for 7.5%)",
    )
    onboarding_completed = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)
    is_suspended = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name_plural = "Businesses"
        ordering = ["-created_at"]

    def save(self, *args, **kwargs):
        if not self.slug:
            base = slugify(self.name) or "store"
            slug = base
            counter = 1
            while Business.objects.filter(slug=slug).exclude(pk=self.pk).exists():
                slug = f"{base}-{counter}"
                counter += 1
            self.slug = slug
        super().save(*args, **kwargs)

    def __str__(self):
        return self.name


class BusinessMembership(models.Model):
    class Role(models.TextChoices):
        OWNER = "OWNER", "Business Owner"
        MANAGER = "MANAGER", "Business Manager"
        SALES = "SALES", "Sales Staff"
        INVENTORY = "INVENTORY", "Inventory Staff"
        DELIVERY = "DELIVERY", "Delivery Personnel"
        STAFF = "STAFF", "General Staff"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    business = models.ForeignKey(
        Business, on_delete=models.CASCADE, related_name="memberships"
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="business_memberships",
    )
    role = models.CharField(max_length=16, choices=Role.choices, default=Role.SALES)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ("business", "user")

    def __str__(self):
        return f"{self.user.email} -> {self.business.name} ({self.role})"


class PlatformReport(models.Model):
    """Reports and complaints handled in the Platform Admin Panel."""

    class Status(models.TextChoices):
        OPEN = "OPEN", "Open"
        IN_REVIEW = "IN_REVIEW", "In Review"
        RESOLVED = "RESOLVED", "Resolved"
        DISMISSED = "DISMISSED", "Dismissed"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    business = models.ForeignKey(
        Business,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="platform_reports",
    )
    reporter = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="submitted_reports",
    )
    reporter_email = models.EmailField(blank=True)
    subject = models.CharField(max_length=200)
    description = models.TextField()
    status = models.CharField(
        max_length=16, choices=Status.choices, default=Status.OPEN, db_index=True
    )
    resolution_notes = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"[{self.status}] {self.subject}"
