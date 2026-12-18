from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from orderflow.permissions import IsBusinessMember, TenantScopedMixin
from orders.serializers import OrderSerializer
from .models import Customer
from .serializers import CustomerSerializer


class CustomerViewSet(TenantScopedMixin, viewsets.ModelViewSet):
    queryset = Customer.objects.prefetch_related("orders").all()
    serializer_class = CustomerSerializer
    permission_classes = [IsBusinessMember]
    search_fields = ["full_name", "email", "phone", "whatsapp_number", "instagram_handle"]
    ordering_fields = ["created_at", "full_name"]

    @action(detail=True, methods=["get"], url_path="orders")
    def order_history(self, request, pk=None):
        customer = self.get_object()
        orders = customer.orders.prefetch_related("items", "payments").all()
        return Response(OrderSerializer(orders, many=True).data)
