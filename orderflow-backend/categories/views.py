from rest_framework import viewsets
from core.audit import log_audit
from core.permissions import HasBusinessPermission, IsBusinessMember, TenantScopedMixin
from .models import Category
from .serializers import CategorySerializer


class CategoryViewSet(TenantScopedMixin, viewsets.ModelViewSet):
    queryset = Category.objects.select_related("parent").all()
    serializer_class = CategorySerializer
    permission_classes = [IsBusinessMember]
    search_fields = ["name", "description"]
    filterset_fields = ["is_active", "parent"]

    def get_permissions(self):
        if self.action in ("list", "retrieve"):
            return [HasBusinessPermission("products.view")()]
        return [HasBusinessPermission("products.manage")()]

    def perform_create(self, serializer):
        super().perform_create(serializer)
        log_audit(
            "category.created",
            request=self.request,
            business=self.get_business(),
            obj=serializer.instance,
            metadata={"name": serializer.instance.name},
        )
