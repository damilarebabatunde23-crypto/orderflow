from decimal import Decimal
from rest_framework import serializers
from core.permissions import get_request_business
from .models import Expense, ExpenseCategory


class ExpenseCategorySerializer(serializers.ModelSerializer):
    expense_count = serializers.SerializerMethodField()

    class Meta:
        model = ExpenseCategory
        fields = [
            "id",
            "business",
            "name",
            "expense_type",
            "description",
            "is_default",
            "expense_count",
            "created_at",
        ]
        read_only_fields = ["id", "business", "is_default", "created_at"]

    def get_expense_count(self, obj):
        return obj.expenses.count()


class ExpenseSerializer(serializers.ModelSerializer):
    currency = serializers.CharField(source="business.currency", read_only=True)
    category_name = serializers.CharField(source="category.name", read_only=True, default="")
    recorded_by_email = serializers.EmailField(
        source="recorded_by.email", read_only=True, default=""
    )

    class Meta:
        model = Expense
        fields = [
            "id",
            "business",
            "currency",
            "category",
            "category_name",
            "title",
            "expense_type",
            "amount",
            "expense_date",
            "vendor_name",
            "payment_method",
            "reference",
            "idempotency_key",
            "notes",
            "recorded_by",
            "recorded_by_email",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "business", "recorded_by", "created_at", "updated_at"]

    def validate_amount(self, value):
        if value <= Decimal("0.00"):
            raise serializers.ValidationError("Expense amount must be greater than zero.")
        return value

    def validate(self, attrs):
        request = self.context.get("request")
        business = get_request_business(request) if request else None
        if not business:
            return attrs

        category = attrs.get("category")
        if category and category.business_id != business.id:
            raise serializers.ValidationError(
                {"category": "Selected category does not belong to this workspace."}
            )

        # Resolve idempotency key from header or payload
        header_key = (request.headers.get("Idempotency-Key") or "").strip() if request else ""
        idem_key = (attrs.get("idempotency_key") or header_key).strip()
        if idem_key:
            attrs["idempotency_key"] = idem_key
            dup_key = Expense.objects.filter(business=business, idempotency_key=idem_key)
            if self.instance:
                dup_key = dup_key.exclude(pk=self.instance.pk)
            if dup_key.exists():
                raise serializers.ValidationError(
                    {"idempotency_key": "This expense has already been recorded (duplicate Idempotency-Key)."}
                )

        # Guard against duplicate receipt/transaction reference
        ref = (attrs.get("reference") or "").strip()
        if ref:
            dup_ref = Expense.objects.filter(business=business, reference__iexact=ref)
            if self.instance:
                dup_ref = dup_ref.exclude(pk=self.instance.pk)
            if dup_ref.exists():
                raise serializers.ValidationError(
                    {"reference": f"An expense with reference '{ref}' already exists."}
                )

        # Prevent accidental identical duplicate entry on same day unless updating
        if self.instance is None:
            title = (attrs.get("title") or "").strip()
            amount = attrs.get("amount")
            exp_date = attrs.get("expense_date")
            if title and amount and exp_date:
                dup_exact = Expense.objects.filter(
                    business=business,
                    title__iexact=title,
                    amount=amount,
                    expense_date=exp_date,
                ).exists()
                if dup_exact and not str(request.data.get("allow_duplicate", "")).lower() == "true":
                    raise serializers.ValidationError(
                        {
                            "detail": "Possible duplicate expense: an entry with the same title, amount, and date already exists."
                        }
                    )

        return attrs
