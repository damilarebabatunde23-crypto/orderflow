import uuid
from decimal import Decimal
from django.conf import settings
from django.db import models
from django.utils import timezone
from businesses.models import Business


class ExpenseCategory(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    business = models.ForeignKey(
        Business, on_delete=models.CASCADE, related_name="expense_categories"
    )
    name = models.CharField(max_length=100)
    expense_type = models.CharField(max_length=24, default="OTHER")
    description = models.CharField(max_length=200, blank=True)
    is_default = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ("business", "name")
        ordering = ["name"]

    def __str__(self):
        return f"{self.name} ({self.business.name})"


class Expense(models.Model):
    class ExpenseType(models.TextChoices):
        DELIVERY = "DELIVERY", "Delivery & Logistics"
        PACKAGING = "PACKAGING", "Packaging & Branding"
        ADVERTISING = "ADVERTISING", "Advertising & Influencers"
        GATEWAY_FEE = "GATEWAY_FEE", "Payment Gateway & Bank Charges"
        RENT_UTILITIES = "RENT_UTILITIES", "Rent, Power & Internet"
        SALARIES = "SALARIES", "Salaries & Staff Wages"
        OTHER = "OTHER", "Other Operating Expense"

    class PaymentMethod(models.TextChoices):
        BANK_TRANSFER = "BANK_TRANSFER", "Bank Transfer"
        CASH = "CASH", "Cash"
        CARD = "CARD", "Debit / Corporate Card"
        POS = "POS", "POS"
        OTHER = "OTHER", "Other"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    business = models.ForeignKey(
        Business, on_delete=models.CASCADE, related_name="expenses"
    )
    category = models.ForeignKey(
        ExpenseCategory,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="expenses",
    )
    title = models.CharField(max_length=180)
    expense_type = models.CharField(
        max_length=24,
        choices=ExpenseType.choices,
        default=ExpenseType.OTHER,
        db_index=True,
    )
    amount = models.DecimalField(max_digits=12, decimal_places=2)
    expense_date = models.DateField(default=timezone.localdate, db_index=True)
    vendor_name = models.CharField(max_length=140, blank=True)
    payment_method = models.CharField(
        max_length=20,
        choices=PaymentMethod.choices,
        default=PaymentMethod.BANK_TRANSFER,
    )
    reference = models.CharField(max_length=120, blank=True, db_index=True)
    idempotency_key = models.CharField(max_length=160, blank=True, db_index=True)
    notes = models.TextField(blank=True)
    recorded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="recorded_expenses",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-expense_date", "-created_at"]

    def __str__(self):
        return f"{self.title} - {self.amount} ({self.expense_date})"


DEFAULT_EXPENSE_CATEGORIES = [
    ("Delivery & Dispatch Riders", "DELIVERY", "Courier payouts, waybills, and dispatch bikes"),
    ("Packaging Materials", "PACKAGING", "Nylons, gift boxes, ribbons, branded stickers"),
    ("Advertising & Influencers", "ADVERTISING", "Instagram/Meta ads, TikTok boosts, creator fees"),
    ("Gateway & Bank Charges", "GATEWAY_FEE", "Transfer charges, Paystack fees, POS charges"),
    ("Rent, Fuel & Internet", "RENT_UTILITIES", "Shop rent, generator fuel, PHCN, data"),
    ("Salaries & Wages", "SALARIES", "Monthly staff salaries and sales commissions"),
    ("Other Operating Expenses", "OTHER", "Miscellaneous business expenses"),
]


def ensure_default_expense_categories(business: Business):
    existing_names = set(
        ExpenseCategory.objects.filter(business=business).values_list("name", flat=True)
    )
    to_create = [
        ExpenseCategory(
            business=business,
            name=name,
            expense_type=exp_type,
            description=desc,
            is_default=True,
        )
        for name, exp_type, desc in DEFAULT_EXPENSE_CATEGORIES
        if name not in existing_names
    ]
    if to_create:
        ExpenseCategory.objects.bulk_create(to_create, ignore_conflicts=True)
