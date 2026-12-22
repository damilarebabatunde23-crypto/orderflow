from decimal import Decimal, InvalidOperation
from django.db.models import Q
from django.shortcuts import get_object_or_404
from rest_framework import parsers, permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView
from businesses.models import Business
from categories.models import Category
from categories.serializers import CategorySerializer
from core.audit import log_audit
from core.permissions import HasBusinessPermission, get_request_business
from core.validators import validate_uploaded_image
from orders.models import Order
from orders.serializers import (
    OrderCreateSerializer,
    OrderSerializer,
    PublicOrderTrackingSerializer,
)
from products.models import Product, ProductVariation
from .models import StorefrontConfig
from .serializers import PublicProductSerializer, StorefrontConfigSerializer


def _compute_server_delivery_fee(
    business: Business,
    config: StorefrontConfig,
    fulfillment_type: str,
    delivery_state: str,
) -> tuple[Decimal, str]:
    prefs = business.delivery_preferences or {}
    ft = (fulfillment_type or "DELIVERY").upper()

    if ft == "PICKUP" and prefs.get("offers_pickup", True):
        return Decimal("0.00"), "Store Pickup"

    within_fee = Decimal(str(prefs.get("default_within_city_fee", config.delivery_fee_flat)))
    inter_fee = Decimal(str(prefs.get("default_interstate_fee", within_fee)))

    biz_state = (business.state or "").strip().lower()
    dest_state = (delivery_state or "").strip().lower()

    if ft == "INTERSTATE" or (biz_state and dest_state and biz_state != dest_state):
        return inter_fee.quantize(Decimal("0.01")), f"Interstate Delivery ({delivery_state or 'Nationwide'})"

    return within_fee.quantize(Decimal("0.01")), f"Within-City Delivery ({delivery_state or business.state or 'Standard'})"


class SellerStorefrontConfigView(APIView):
    permission_classes = [HasBusinessPermission("settings.manage")]
    parser_classes = [parsers.MultiPartParser, parsers.FormParser, parsers.JSONParser]

    def get(self, request):
        business = get_request_business(request)
        if not business:
            return Response({"detail": "No active business."}, status=status.HTTP_404_NOT_FOUND)
        config, _ = StorefrontConfig.objects.get_or_create(business=business)
        return Response(StorefrontConfigSerializer(config, context={"request": request}).data)

    def patch(self, request):
        business = get_request_business(request)
        if not business:
            return Response({"detail": "No active business."}, status=status.HTTP_404_NOT_FOUND)
        config, _ = StorefrontConfig.objects.get_or_create(business=business)
        if "banner_image" in request.FILES:
            validate_uploaded_image(request.FILES["banner_image"])
            config.banner_image = request.FILES["banner_image"]
            config.save(update_fields=["banner_image", "updated_at"])
        payload = request.data.copy()
        payload.pop("banner_image", None)
        serializer = StorefrontConfigSerializer(
            config, data=payload, partial=True, context={"request": request}
        )
        serializer.is_valid(raise_exception=True)
        serializer.save()
        log_audit("storefront.updated", request=request, business=business, obj=config)
        return Response(StorefrontConfigSerializer(config, context={"request": request}).data)


class PublicStorefrontView(APIView):
    """Publicly accessible storefront catalogue by business slug (no customer login required)."""

    permission_classes = [permissions.AllowAny]

    def get(self, request, slug):
        business = get_object_or_404(Business, slug=slug, is_active=True, is_suspended=False)
        config, _ = StorefrontConfig.objects.get_or_create(business=business)
        if not config.is_published:
            return Response(
                {"detail": "This storefront is currently unpublished."},
                status=status.HTTP_404_NOT_FOUND,
            )

        products_qs = (
            Product.objects.filter(business=business, status=Product.Status.ACTIVE, is_active=True)
            .select_related("category", "business")
            .prefetch_related("images", "variations")
        )
        in_stock_only = request.query_params.get("in_stock", "").lower() in ("true", "1", "yes")
        if not config.show_out_of_stock or in_stock_only:
            products_qs = products_qs.filter(stock_quantity__gt=0)

        if request.query_params.get("featured", "").lower() in ("true", "1", "yes"):
            products_qs = products_qs.filter(is_featured=True)

        search = request.query_params.get("search", "").strip()
        if search:
            products_qs = products_qs.filter(
                Q(name__icontains=search)
                | Q(description__icontains=search)
                | Q(sku__icontains=search)
            )

        category_slug = request.query_params.get("category", "").strip()
        if category_slug:
            products_qs = products_qs.filter(category__slug=category_slug)

        min_price = request.query_params.get("min_price", "").strip()
        max_price = request.query_params.get("max_price", "").strip()
        try:
            if min_price:
                products_qs = products_qs.filter(base_price__gte=Decimal(min_price))
            if max_price:
                products_qs = products_qs.filter(base_price__lte=Decimal(max_price))
        except InvalidOperation:
            pass

        sort_by = request.query_params.get("sort", "featured").strip()
        if sort_by == "price_asc":
            products_qs = products_qs.order_by("base_price", "-created_at")
        elif sort_by == "price_desc":
            products_qs = products_qs.order_by("-base_price", "-created_at")
        elif sort_by == "newest":
            products_qs = products_qs.order_by("-created_at")
        else:
            products_qs = products_qs.order_by("-is_featured", "-created_at")

        categories = Category.objects.filter(business=business, is_active=True)
        return Response(
            {
                "storefront": StorefrontConfigSerializer(config, context={"request": request}).data,
                "categories": CategorySerializer(categories, many=True).data,
                "products": PublicProductSerializer(
                    products_qs, many=True, context={"request": request}
                ).data,
            }
        )


class PublicStorefrontProductDetailView(APIView):
    """Lightweight single-product endpoint for shared social links & low-bandwidth connections."""

    permission_classes = [permissions.AllowAny]

    def get(self, request, slug, product_slug):
        business = get_object_or_404(Business, slug=slug, is_active=True, is_suspended=False)
        config, _ = StorefrontConfig.objects.get_or_create(business=business)
        if not config.is_published:
            return Response({"detail": "Storefront unpublished."}, status=status.HTTP_404_NOT_FOUND)
        product = get_object_or_404(
            Product.objects.select_related("category", "business").prefetch_related(
                "images", "variations"
            ),
            business=business,
            slug=product_slug,
            status=Product.Status.ACTIVE,
            is_active=True,
        )
        return Response(PublicProductSerializer(product, context={"request": request}).data)


class PublicStorefrontCheckoutView(APIView):
    """Public guest checkout endpoint with server-side stock & delivery fee enforcement."""

    permission_classes = [permissions.AllowAny]

    def post(self, request, slug):
        business = get_object_or_404(Business, slug=slug, is_active=True, is_suspended=False)
        config, _ = StorefrontConfig.objects.get_or_create(business=business)
        if not config.enable_online_checkout:
            return Response(
                {"detail": "Online checkout is disabled for this storefront."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        items = request.data.get("items") or []
        for item in items:
            prod = Product.objects.filter(
                id=item.get("product"),
                business=business,
                status=Product.Status.ACTIVE,
                is_active=True,
            ).first()
            if not prod:
                return Response(
                    {"detail": "One or more selected products are no longer available."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            qty = int(item.get("quantity") or 1)
            if item.get("variation"):
                var = ProductVariation.objects.filter(
                    id=item["variation"], product=prod, is_active=True
                ).first()
                if not var or var.stock_quantity < qty:
                    return Response(
                        {"detail": f"Insufficient stock for {prod.name} selected option."},
                        status=status.HTTP_400_BAD_REQUEST,
                    )
            elif prod.stock_quantity < qty:
                return Response(
                    {"detail": f"Only {prod.stock_quantity} left in stock for {prod.name}."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

        fulfillment_type = request.data.get("fulfillment_type", "DELIVERY")
        delivery_state = request.data.get("delivery_state", "")
        delivery_city = request.data.get("delivery_city", "")
        raw_address = (request.data.get("delivery_address") or "").strip()

        fee, method_label = _compute_server_delivery_fee(
            business, config, fulfillment_type, delivery_state
        )

        full_address = raw_address
        if fulfillment_type.upper() == "PICKUP":
            pickup_addr = (business.delivery_preferences or {}).get("pickup_address") or business.address
            full_address = f"STORE PICKUP: {pickup_addr or business.name}"
        elif delivery_city or delivery_state:
            loc_suffix = ", ".join(part for part in [delivery_city, delivery_state] if part)
            if loc_suffix and loc_suffix.lower() not in raw_address.lower():
                full_address = f"{raw_address}, {loc_suffix}".strip(", ")

        payload = request.data.copy()
        payload["channel"] = Order.Channel.STOREFRONT
        payload["delivery_fee"] = str(fee)
        payload["delivery_method"] = method_label
        payload["delivery_address"] = full_address

        serializer = OrderCreateSerializer(
            data=payload,
            context={"business": business, "user": request.user},
        )
        serializer.is_valid(raise_exception=True)
        order = serializer.save()

        # Apply free delivery threshold if eligible
        prefs = business.delivery_preferences or {}
        free_threshold = Decimal(
            str(prefs.get("free_delivery_threshold", config.free_delivery_threshold) or "0")
        )
        if (
            free_threshold > Decimal("0.00")
            and order.subtotal >= free_threshold
            and order.delivery_fee > Decimal("0.00")
        ):
            order.delivery_fee = Decimal("0.00")
            order.recalculate_totals(save=True)

        return Response(OrderSerializer(order).data, status=status.HTTP_201_CREATED)


class PublicCustomerOrdersView(APIView):
    """Allows returning customers to look up their order history by phone or email."""

    permission_classes = [permissions.AllowAny]

    def post(self, request, slug):
        business = get_object_or_404(Business, slug=slug, is_active=True, is_suspended=False)
        query = (request.data.get("contact") or "").strip()
        if len(query) < 4:
            return Response(
                {"detail": "Enter your phone number or email address (at least 4 characters)."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        orders = (
            Order.objects.filter(business=business)
            .filter(
                Q(customer__email__iexact=query)
                | Q(customer__phone__icontains=query)
                | Q(customer__whatsapp_number__icontains=query)
            )
            .select_related("business", "customer")
            .prefetch_related("items", "status_history")
            .order_by("-created_at")[:25]
        )
        return Response(PublicOrderTrackingSerializer(orders, many=True).data)
