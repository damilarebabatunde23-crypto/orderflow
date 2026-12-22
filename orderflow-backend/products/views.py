from decimal import Decimal
from django.db import transaction
from django.db.models import F
from rest_framework import parsers, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from core.audit import log_audit
from core.permissions import HasBusinessPermission, IsBusinessMember, TenantScopedMixin
from core.validators import validate_uploaded_image
from subscriptions.limits import check_product_limit
from .models import Product, ProductImage, ProductVariation, StockMovement
from .serializers import (
    ProductImageSerializer,
    ProductSerializer,
    ProductVariationSerializer,
    StockMovementSerializer,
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
    filterset_fields = ["category", "status", "is_active", "is_featured", "discount_type"]
    ordering_fields = ["created_at", "base_price", "cost_price", "stock_quantity", "name"]

    def get_permissions(self):
        if self.action in ("list", "retrieve", "low_stock", "inventory_summary"):
            return [HasBusinessPermission("products.view")()]
        if self.action == "adjust_stock":
            return [HasBusinessPermission("inventory.adjust")()]
        return [HasBusinessPermission("products.manage")()]

    def perform_create(self, serializer):
        business = self.get_business()
        if business:
            check_product_limit(business)
        super().perform_create(serializer)
        log_audit(
            "product.created",
            request=self.request,
            business=business,
            obj=serializer.instance,
            metadata={"name": serializer.instance.name, "sku": serializer.instance.sku},
        )

    def perform_destroy(self, instance):
        business = instance.business
        name = instance.name
        super().perform_destroy(instance)
        log_audit(
            "product.deleted",
            request=self.request,
            business=business,
            metadata={"name": name},
        )

    @action(detail=True, methods=["post"], url_path="archive")
    def archive(self, request, pk=None):
        product = self.get_object()
        product.status = Product.Status.ARCHIVED
        product.is_active = False
        product.save(update_fields=["status", "is_active", "updated_at"])
        log_audit(
            "product.archived",
            request=request,
            business=product.business,
            obj=product,
            metadata={"name": product.name},
        )
        return Response(self.get_serializer(product, context={"request": request}).data)

    @action(detail=True, methods=["post"], url_path="restore")
    def restore(self, request, pk=None):
        product = self.get_object()
        product.status = Product.Status.ACTIVE
        product.is_active = True
        product.save(update_fields=["status", "is_active", "updated_at"])
        log_audit(
            "product.restored",
            request=request,
            business=product.business,
            obj=product,
            metadata={"name": product.name},
        )
        return Response(self.get_serializer(product, context={"request": request}).data)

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
                {"detail": "Upload an image file."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if image_file:
            validate_uploaded_image(image_file)

        if is_primary or not product.images.exists():
            is_primary = True
            product.images.update(is_primary=False)

        img = ProductImage.objects.create(
            product=product,
            image=image_file,
            image_url=image_url,
            alt_text=alt_text,
            is_primary=is_primary,
            sort_order=product.images.count(),
        )
        serialized = ProductImageSerializer(img, context={"request": request}).data
        if is_primary and serialized.get("url"):
            product.primary_image_url = serialized["url"]
            product.save(update_fields=["primary_image_url", "updated_at"])
        return Response(serialized, status=status.HTTP_201_CREATED)

    @action(
        detail=True,
        methods=["delete", "patch"],
        url_path=r"images/(?P<image_id>[^/.]+)",
    )
    def manage_image(self, request, pk=None, image_id=None):
        product = self.get_object()
        img = product.images.filter(id=image_id).first()
        if not img:
            return Response({"detail": "Image not found."}, status=status.HTTP_404_NOT_FOUND)

        if request.method == "DELETE":
            was_primary = img.is_primary
            img.delete()
            if was_primary:
                next_img = ProductImage.objects.filter(product=product).first()
                if next_img:
                    next_img.is_primary = True
                    next_img.save(update_fields=["is_primary"])
                    next_url = ProductImageSerializer(next_img, context={"request": request}).data.get("url", "")
                    product.primary_image_url = next_url
                else:
                    product.primary_image_url = ""
                product.save(update_fields=["primary_image_url", "updated_at"])
            return Response(status=status.HTTP_204_NO_CONTENT)

        # PATCH -> Set as primary image
        product.images.update(is_primary=False)
        img.is_primary = True
        img.save(update_fields=["is_primary"])
        serialized = ProductImageSerializer(img, context={"request": request}).data
        product.primary_image_url = serialized.get("url", "")
        product.save(update_fields=["primary_image_url", "updated_at"])
        return Response(serialized)

    @action(detail=True, methods=["post"], url_path="variations")
    def add_variation(self, request, pk=None):
        product = self.get_object()
        serializer = ProductVariationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        variation = serializer.save(product=product)
        if variation.stock_quantity > 0:
            StockMovement.objects.create(
                business=product.business,
                product=product,
                variation=variation,
                delta=variation.stock_quantity,
                previous_quantity=0,
                new_quantity=variation.stock_quantity,
                reason=StockMovement.Reason.INITIAL,
                note=f"Variation added ({variation.name}: {variation.option_value})",
                actor=request.user,
            )
        return Response(
            ProductVariationSerializer(variation).data, status=status.HTTP_201_CREATED
        )

    @action(detail=True, methods=["patch"], url_path="adjust-stock")
    @transaction.atomic
    def adjust_stock(self, request, pk=None):
        product = self.get_object()
        variation_id = request.data.get("variation")
        delta = request.data.get("delta")
        quantity = request.data.get("stock_quantity")
        reason = (request.data.get("reason") or StockMovement.Reason.ADJUSTMENT).upper()
        if reason not in StockMovement.Reason.values:
            reason = StockMovement.Reason.ADJUSTMENT
        reference = (request.data.get("reference") or "").strip()
        note = (request.data.get("note") or "").strip()

        if variation_id:
            variation = ProductVariation.objects.filter(
                id=variation_id, product=product
            ).first()
            if not variation:
                return Response(
                    {"detail": "Variation not found for this product."},
                    status=status.HTTP_404_NOT_FOUND,
                )
            prev_qty = variation.stock_quantity
            if delta is not None:
                new_qty = max(0, prev_qty + int(delta))
            elif quantity is not None:
                new_qty = max(0, int(quantity))
            else:
                return Response(
                    {"detail": "Provide 'delta' or 'stock_quantity'."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            variation.stock_quantity = new_qty
            variation.save(update_fields=["stock_quantity"])
            actual_delta = new_qty - prev_qty

            # Keep parent product total stock synchronized by the same delta
            prod_prev = product.stock_quantity
            product.stock_quantity = max(0, prod_prev + actual_delta)
            product.save(update_fields=["stock_quantity", "updated_at"])

            if actual_delta != 0:
                StockMovement.objects.create(
                    business=product.business,
                    product=product,
                    variation=variation,
                    delta=actual_delta,
                    previous_quantity=prev_qty,
                    new_quantity=new_qty,
                    reason=reason,
                    reference=reference,
                    note=note,
                    actor=request.user,
                )
        else:
            prev_qty = product.stock_quantity
            if delta is not None:
                new_qty = max(0, prev_qty + int(delta))
            elif quantity is not None:
                new_qty = max(0, int(quantity))
            else:
                return Response(
                    {"detail": "Provide 'delta' or 'stock_quantity'."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            product.stock_quantity = new_qty
            product.save(update_fields=["stock_quantity", "updated_at"])
            actual_delta = new_qty - prev_qty
            if actual_delta != 0:
                StockMovement.objects.create(
                    business=product.business,
                    product=product,
                    delta=actual_delta,
                    previous_quantity=prev_qty,
                    new_quantity=new_qty,
                    reason=reason,
                    reference=reference,
                    note=note,
                    actor=request.user,
                )

        log_audit(
            "inventory.adjusted",
            request=request,
            business=product.business,
            obj=product,
            metadata={"reason": reason, "new_stock": product.stock_quantity, "reference": reference},
        )
        return Response(self.get_serializer(product, context={"request": request}).data)

    @action(detail=False, methods=["get"], url_path="low-stock")
    def low_stock(self, request):
        qs = (
            self.get_queryset()
            .filter(status=Product.Status.ACTIVE, stock_quantity__lte=F("low_stock_threshold"))
            .order_by("stock_quantity")
        )
        return Response(self.get_serializer(qs, many=True, context={"request": request}).data)

    @action(detail=False, methods=["get"], url_path="inventory-summary")
    def inventory_summary(self, request):
        qs = self.get_queryset().exclude(status=Product.Status.ARCHIVED)
        total_skus = qs.count()
        active_skus = qs.filter(status=Product.Status.ACTIVE).count()
        out_of_stock = qs.filter(status=Product.Status.ACTIVE, stock_quantity__lte=0).count()
        low_stock = qs.filter(
            status=Product.Status.ACTIVE,
            stock_quantity__gt=0,
            stock_quantity__lte=F("low_stock_threshold"),
        ).count()

        cost_value = Decimal("0.00")
        retail_value = Decimal("0.00")
        for p in qs:
            qty = Decimal(str(max(0, p.stock_quantity)))
            cost_value += (p.cost_price or Decimal("0.00")) * qty
            retail_value += p.effective_price * qty

        business = self.get_business()
        return Response(
            {
                "currency": business.currency if business else "NGN",
                "total_skus": total_skus,
                "active_skus": active_skus,
                "low_stock_count": low_stock,
                "out_of_stock_count": out_of_stock,
                "inventory_cost_value": float(cost_value.quantize(Decimal("0.01"))),
                "inventory_retail_value": float(retail_value.quantize(Decimal("0.01"))),
                "projected_gross_profit": float((retail_value - cost_value).quantize(Decimal("0.01"))),
            }
        )


class StockMovementViewSet(TenantScopedMixin, viewsets.ReadOnlyModelViewSet):
    queryset = (
        StockMovement.objects.select_related("product", "variation", "actor", "business").all()
    )
    serializer_class = StockMovementSerializer
    permission_classes = [HasBusinessPermission("products.view")]
    filterset_fields = ["product", "variation", "reason"]
    search_fields = ["product__name", "product__sku", "reference", "note", "actor__email"]
    ordering_fields = ["created_at", "delta"]
