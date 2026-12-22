import secrets
import uuid
from datetime import timedelta
from django.contrib.auth.models import AbstractUser
from django.db import models
from django.utils import timezone


class User(AbstractUser):
    class Role(models.TextChoices):
        PLATFORM_ADMIN = "PLATFORM_ADMIN", "Platform Super Administrator"
        BUSINESS_OWNER = "BUSINESS_OWNER", "Business Owner"
        BUSINESS_MANAGER = "BUSINESS_MANAGER", "Business Manager"
        SALES_STAFF = "SALES_STAFF", "Sales Staff"
        INVENTORY_STAFF = "INVENTORY_STAFF", "Inventory Staff"
        DELIVERY_STAFF = "DELIVERY_STAFF", "Delivery Personnel"
        BUSINESS_STAFF = "BUSINESS_STAFF", "Business Staff"
        CUSTOMER = "CUSTOMER", "Customer"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    email = models.EmailField(unique=True)
    role = models.CharField(
        max_length=24,
        choices=Role.choices,
        default=Role.BUSINESS_OWNER,
        db_index=True,
    )
    phone = models.CharField(max_length=32, blank=True)
    avatar_url = models.URLField(blank=True)
    is_verified = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    USERNAME_FIELD = "email"
    REQUIRED_FIELDS = ["username"]

    class Meta:
        ordering = ["-created_at"]

    @property
    def is_platform_admin(self) -> bool:
        return bool(self.is_superuser or self.role == self.Role.PLATFORM_ADMIN)

    def __str__(self):
        return f"{self.email} ({self.role})"


def _default_reset_expiry():
    return timezone.now() + timedelta(hours=1)


def _default_verify_expiry():
    return timezone.now() + timedelta(hours=24)


def _generate_token():
    return secrets.token_urlsafe(32)


class EmailVerification(models.Model):
    """Single-use expiring email verification token."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(
        User, on_delete=models.CASCADE, related_name="email_verifications"
    )
    token = models.CharField(max_length=96, unique=True, db_index=True, default=_generate_token)
    is_used = models.BooleanField(default=False)
    expires_at = models.DateTimeField(default=_default_verify_expiry)
    created_at = models.DateTimeField(auto_now_add=True)

    @property
    def is_valid(self) -> bool:
        return not self.is_used and timezone.now() <= self.expires_at


class PasswordReset(models.Model):
    """Single-use expiring password reset token."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(
        User, on_delete=models.CASCADE, related_name="password_resets"
    )
    token = models.CharField(max_length=96, unique=True, db_index=True, default=_generate_token)
    is_used = models.BooleanField(default=False)
    expires_at = models.DateTimeField(default=_default_reset_expiry)
    created_at = models.DateTimeField(auto_now_add=True)

    @property
    def is_valid(self) -> bool:
        return not self.is_used and timezone.now() <= self.expires_at
