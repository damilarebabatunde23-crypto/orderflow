from rest_framework import parsers, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from orderflow.permissions import IsBusinessMember, TenantScopedMixin
from subscriptions.limits import check_product_limit
from .models import Product, ProductImage, ProductVariation
from .serializers import (
    ProductImageSerializer,
    ProductSerializer,
    ProductVariationSerializer,
)


class ProductViewSet(TenantScopedMixin, viewsets.ModelViewSet):
    queryset = (
        Product.objects.select_related("category", "business")
        .prefetch_related("images", "variations")
        .all()
    )
    serializer_class = ProductSerializer
    permission_classes = [IsBusinessMember]
    search_fields = ["name", "sku", "description"]
    filterset_fields = ["category", "is_active", "is_featured", "discount_type"]
    ordering_fields = ["created_at", "base_price", "stock_quantity", "name"]

    def perform_create(self, serializer):
        business = self.get_business()
        if business:
            check_product_limit(business)
        super().perform_create(serializer)

    @action(
        detail=True,
        methods=["post"],
        url_path="upload-image",
        parser_classes=[parsers.MultiPartParser, parsers.FormParser, parsers.JSONParser],
    )
    def upload_image(self, request, pk=None):
        product = self.get_object()
        image_file = request.FILES.get("image")
        image_url = request.data.get("image_url", "")
        alt_text = request.data.get("alt_text", product.name)
        is_primary = str(request.data.get("is_primary", "true")).lower() in ("true", "1", "yes")

        if not image_file and not image_url:
            return Response(
                {"detail": "Provide an 'image' file or 'image_url'."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if is_primary:
            product.images.update(is_primary=False)

        img = ProductImage.objects.create(
            product=product,
            image=image_file,
            image_url=image_url,
            alt_text=alt_text,
            is_primary=is_primary,
        )
        serialized = ProductImageSerializer(img, context={"request": request}).data
        if is_primary and serialized.get("url"):
            product.primary_image_url = serialized["url"]
            product.save(update_fields=["primary_image_url", "updated_at"])
        return Response(serialized, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["post"], url_path="variations")
    def add_variation(self, request, pk=None):
        product = self.get_object()
        serializer = ProductVariationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        variation = serializer.save(product=product)
        return Response(
            ProductVariationSerializer(variation).data, status=status.HTTP_201_CREATED
        )

    @action(detail=True, methods=["patch"], url_path="adjust-stock")
    def adjust_stock(self, request, pk=None):
        product = self.get_object()
        delta = request.data.get("delta")
        quantity = request.data.get("stock_quantity")
        if delta is not None:
            product.stock_quantity = max(0, product.stock_quantity + int(delta))
        elif quantity is not None:
            product.stock_quantity = max(0, int(quantity))
        else:
            return Response(
                {"detail": "Provide 'delta' or 'stock_quantity'."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        product.save(update_fields=["stock_quantity", "updated_at"])
        return Response(self.get_serializer(product).data)
