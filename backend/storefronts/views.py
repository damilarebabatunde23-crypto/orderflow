from decimal import Decimal
from django.db.models import Q
from django.shortcuts import get_object_or_404
from rest_framework import parsers, permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView
from businesses.models import Business
from categories.models import Category
from categories.serializers import CategorySerializer
from orderflow.permissions import IsBusinessMember, get_request_business
from orders.models import Order
from orders.serializers import (
    OrderCreateSerializer,
    OrderSerializer,
    PublicOrderTrackingSerializer,
)
from products.models import Product
from products.serializers import ProductSerializer
from .models import StorefrontConfig
from .serializers import StorefrontConfigSerializer


class SellerStorefrontConfigView(APIView):
    permission_classes = [IsBusinessMember]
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
            config.banner_image = request.FILES["banner_image"]
            config.save(update_fields=["banner_image", "updated_at"])
        serializer = StorefrontConfigSerializer(
            config, data=request.data, partial=True, context={"request": request}
        )
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(StorefrontConfigSerializer(config, context={"request": request}).data)


class PublicStorefrontView(APIView):
    """Publicly accessible storefront catalogue by business slug."""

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
            Product.objects.filter(business=business, is_active=True)
            .select_related("category", "business")
            .prefetch_related("images", "variations")
        )
        if not config.show_out_of_stock:
            products_qs = products_qs.filter(stock_quantity__gt=0)

        search = request.query_params.get("search", "").strip()
        if search:
            products_qs = products_qs.filter(
                Q(name__icontains=search) | Q(description__icontains=search)
            )

        category_slug = request.query_params.get("category", "").strip()
        if category_slug:
            products_qs = products_qs.filter(category__slug=category_slug)

        categories = Category.objects.filter(business=business, is_active=True)
        return Response(
            {
                "storefront": StorefrontConfigSerializer(config, context={"request": request}).data,
                "categories": CategorySerializer(categories, many=True).data,
                "products": ProductSerializer(
                    products_qs, many=True, context={"request": request}
                ).data,
            }
        )


class PublicStorefrontCheckoutView(APIView):
    """Public checkout endpoint creating an online storefront order."""

    permission_classes = [permissions.AllowAny]

    def post(self, request, slug):
        business = get_object_or_404(Business, slug=slug, is_active=True, is_suspended=False)
        config, _ = StorefrontConfig.objects.get_or_create(business=business)
        if not config.enable_online_checkout:
            return Response(
                {"detail": "Online checkout is disabled for this storefront."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        payload = request.data.copy()
        payload["channel"] = payload.get("channel") or Order.Channel.STOREFRONT
        # Compute delivery fee based on storefront config
        if "delivery_fee" not in payload:
            payload["delivery_fee"] = str(config.delivery_fee_flat)

        serializer = OrderCreateSerializer(
            data=payload,
            context={"business": business, "user": request.user},
        )
        serializer.is_valid(raise_exception=True)
        order = serializer.save()

        # Apply free delivery threshold if eligible
        if (
            config.free_delivery_threshold > Decimal("0.00")
            and order.subtotal >= config.free_delivery_threshold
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
