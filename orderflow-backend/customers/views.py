from decimal import Decimal
from django.db.models import Count, Q
from django.shortcuts import get_object_or_404
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from core.audit import log_audit
from core.permissions import HasBusinessPermission, IsBusinessMember, TenantScopedMixin
from orders.models import Order
from orders.serializers import OrderSerializer
from .models import Customer, CustomerNote
from .serializers import CustomerNoteSerializer, CustomerSerializer, NON_REVENUE_ORDER_STATUSES


class CustomerViewSet(TenantScopedMixin, viewsets.ModelViewSet):
    queryset = Customer.objects.prefetch_related("orders", "customer_notes__author").all()
    serializer_class = CustomerSerializer
    permission_classes = [IsBusinessMember]
    search_fields = [
        "full_name",
        "email",
        "phone",
        "whatsapp_number",
        "instagram_handle",
        "city",
        "state",
    ]
    filterset_fields = ["segment", "state", "whatsapp_opt_in", "marketing_opt_in"]
    ordering_fields = ["created_at", "full_name", "updated_at"]

    def get_permissions(self):
        if self.action in ("list", "retrieve", "order_history", "crm_summary"):
            return [HasBusinessPermission("customers.view")()]
        return [HasBusinessPermission("customers.manage")()]

    @action(detail=True, methods=["get"], url_path="orders")
    def order_history(self, request, pk=None):
        customer = self.get_object()
        orders = (
            customer.orders.select_related("business", "customer", "assigned_to", "created_by")
            .prefetch_related("items", "payments", "status_history")
            .all()
        )
        return Response(OrderSerializer(orders, many=True).data)

    @action(detail=True, methods=["post"], url_path="notes")
    def add_note(self, request, pk=None):
        customer = self.get_object()
        serializer = CustomerNoteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        note = serializer.save(customer=customer, author=request.user)
        log_audit(
            "customer.note_added",
            request=request,
            business=customer.business,
            obj=customer,
            metadata={"note_id": str(note.id)},
        )
        return Response(CustomerNoteSerializer(note).data, status=status.HTTP_201_CREATED)

    @action(
        detail=True,
        methods=["delete"],
        url_path=r"notes/(?P<note_id>[0-9a-f-]+)",
    )
    def delete_note(self, request, pk=None, note_id=None):
        customer = self.get_object()
        note = get_object_or_404(CustomerNote, id=note_id, customer=customer)
        note.delete()
        log_audit(
            "customer.note_deleted",
            request=request,
            business=customer.business,
            obj=customer,
            metadata={"note_id": str(note_id)},
        )
        return Response(status=status.HTTP_204_NO_CONTENT)

    @action(detail=False, methods=["get"], url_path="crm-summary")
    def crm_summary(self, request):
        qs = self.get_queryset()
        business = self.get_business()

        total_customers = qs.count()
        annotated = qs.annotate(
            valid_order_count=Count(
                "orders",
                filter=~Q(orders__status__in=NON_REVENUE_ORDER_STATUSES),
            )
        )
        repeat_customers = annotated.filter(valid_order_count__gte=2).count()
        vip_customers = qs.filter(segment=Customer.Segment.VIP).count()
        whatsapp_opted_in = qs.filter(whatsapp_opt_in=True).count()

        outstanding_receivables = Decimal("0.00")
        if business:
            active_orders = Order.objects.filter(business=business).exclude(
                status__in=NON_REVENUE_ORDER_STATUSES
            )
            outstanding_receivables = sum(
                (o.balance_due for o in active_orders), Decimal("0.00")
            ).quantize(Decimal("0.01"))

        segments = {
            choice[0]: qs.filter(segment=choice[0]).count()
            for choice in Customer.Segment.choices
        }

        return Response(
            {
                "total_customers": total_customers,
                "repeat_customers": repeat_customers,
                "vip_customers": vip_customers,
                "whatsapp_opted_in": whatsapp_opted_in,
                "total_outstanding_receivables": str(outstanding_receivables),
                "segments": segments,
            }
        )
