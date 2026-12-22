from decimal import Decimal
from django.db.models import Sum
from django.utils.dateparse import parse_date
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from core.audit import log_audit
from core.permissions import HasBusinessPermission, IsBusinessMember, TenantScopedMixin
from .models import Expense, ExpenseCategory, ensure_default_expense_categories
from .serializers import ExpenseCategorySerializer, ExpenseSerializer


class ExpenseCategoryViewSet(TenantScopedMixin, viewsets.ModelViewSet):
    queryset = ExpenseCategory.objects.all()
    serializer_class = ExpenseCategorySerializer
    permission_classes = [IsBusinessMember]
    search_fields = ["name", "description"]

    def get_permissions(self):
        if self.action in ("list", "retrieve"):
            return [HasBusinessPermission("reports.view")()]
        return [HasBusinessPermission("expenses.manage")()]

    def list(self, request, *args, **kwargs):
        business = self.get_business()
        if business:
            ensure_default_expense_categories(business)
        return super().list(request, *args, **kwargs)


class ExpenseViewSet(TenantScopedMixin, viewsets.ModelViewSet):
    queryset = Expense.objects.select_related("business", "category", "recorded_by").all()
    serializer_class = ExpenseSerializer
    permission_classes = [IsBusinessMember]
    filterset_fields = ["expense_type", "category", "payment_method"]
    search_fields = ["title", "vendor_name", "reference", "notes"]
    ordering_fields = ["expense_date", "amount", "created_at"]

    def get_permissions(self):
        if self.action in ("list", "retrieve", "summary"):
            return [HasBusinessPermission("reports.view")()]
        return [HasBusinessPermission("expenses.manage")()]

    def get_queryset(self):
        qs = super().get_queryset()
        date_from = parse_date(self.request.query_params.get("date_from") or "")
        date_to = parse_date(self.request.query_params.get("date_to") or "")
        if date_from:
            qs = qs.filter(expense_date__gte=date_from)
        if date_to:
            qs = qs.filter(expense_date__lte=date_to)
        return qs

    def perform_create(self, serializer):
        business = self.get_business()
        expense = serializer.save(business=business, recorded_by=self.request.user)
        log_audit(
            "expense.created",
            request=self.request,
            business=business,
            obj=expense,
            metadata={
                "title": expense.title,
                "expense_type": expense.expense_type,
                "amount": str(expense.amount),
                "reference": expense.reference,
            },
        )

    @action(detail=False, methods=["get"], url_path="summary")
    def summary(self, request):
        qs = self.get_queryset()
        business = self.get_business()
        total = qs.aggregate(t=Sum("amount"))["t"] or Decimal("0.00")

        type_labels = dict(Expense.ExpenseType.choices)
        rows = (
            qs.values("expense_type")
            .annotate(total=Sum("amount"))
            .order_by("-total")
        )
        by_type = [
            {
                "expense_type": r["expense_type"],
                "label": type_labels.get(r["expense_type"], r["expense_type"]),
                "total": str((r["total"] or Decimal("0.00")).quantize(Decimal("0.01"))),
            }
            for r in rows
        ]
        return Response(
            {
                "currency": business.currency if business else "NGN",
                "count": qs.count(),
                "total_expenses": str(total.quantize(Decimal("0.01"))),
                "by_type": by_type,
            }
        )
