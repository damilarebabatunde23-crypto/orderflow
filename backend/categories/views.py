from rest_framework import viewsets
from orderflow.permissions import IsBusinessMember, TenantScopedMixin
from .models import Category
from .serializers import CategorySerializer


class CategoryViewSet(TenantScopedMixin, viewsets.ModelViewSet):
    queryset = Category.objects.all()
    serializer_class = CategorySerializer
    permission_classes = [IsBusinessMember]
    search_fields = ["name", "description"]
    filterset_fields = ["is_active"]
