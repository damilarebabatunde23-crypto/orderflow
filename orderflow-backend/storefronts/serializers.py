from decimal import Decimal
from urllib.parse import quote
from django.conf import settings
from rest_framework import serializers
from products.models import Product, ProductVariation
from products.serializers import ProductImageSerializer
from .models import StorefrontConfig


class PublicProductVariationSerializer(serializers.ModelSerializer):
    """Customer-safe variation serializer (excludes private cost_price / COGS)."""

    final_price = serializers.DecimalField(
        max_digits=12, decimal_places=2, read_only=True
    )

    class Meta:
        model = ProductVariation
        fields = [
            "id",
            "name",
            "option_value",
            "sku",
            "price_adjustment",
            "final_price",
            "stock_quantity",
            "is_active",
        ]


class PublicProductSerializer(serializers.ModelSerializer):
    """Customer-safe product serializer (never exposes vendor cost_price or profit margin)."""

    category_name = serializers.CharField(source="category.name", read_only=True)
    effective_price = serializers.DecimalField(
        max_digits=12, decimal_places=2, read_only=True
    )
    is_out_of_stock = serializers.BooleanField(read_only=True)
    images = ProductImageSerializer(many=True, read_only=True)
    variations = serializers.SerializerMethodField()
    share_url = serializers.SerializerMethodField()
    whatsapp_share_url = serializers.SerializerMethodField()

    class Meta:
        model = Product
        fields = [
            "id",
            "category",
            "category_name",
            "name",
            "slug",
            "sku",
            "description",
            "base_price",
            "discount_type",
            "discount_value",
            "effective_price",
            "stock_quantity",
            "is_out_of_stock",
            "primary_image_url",
            "is_featured",
            "images",
            "variations",
            "share_url",
            "whatsapp_share_url",
        ]

    def get_variations(self, obj):
        active_vars = [v for v in obj.variations.all() if v.is_active]
        return PublicProductVariationSerializer(active_vars, many=True).data

    def get_share_url(self, obj) -> str:
        base = getattr(settings, "FRONTEND_BASE_URL", "http://localhost:5173").rstrip("/")
        return f"{base}/store/{obj.business.slug}/product/{obj.slug}"

    def get_whatsapp_share_url(self, obj) -> str:
        share_url = self.get_share_url(obj)
        text = (
            f"Hi {obj.business.name}! I'm interested in *{obj.name}* "
            f"({obj.business.currency} {obj.effective_price}).\n{share_url}"
        )
        raw_phone = obj.business.whatsapp_number or obj.business.phone or ""
        digits = "".join(ch for ch in raw_phone if ch.isdigit())
        return (
            f"https://wa.me/{digits}?text={quote(text)}"
            if digits
            else f"https://wa.me/?text={quote(text)}"
        )


class StorefrontConfigSerializer(serializers.ModelSerializer):
    business_name = serializers.CharField(source="business.name", read_only=True)
    business_slug = serializers.CharField(source="business.slug", read_only=True)
    business_category = serializers.CharField(source="business.category", read_only=True)
    business_description = serializers.CharField(source="business.description", read_only=True)
    business_logo_url = serializers.SerializerMethodField()
    business_phone = serializers.CharField(source="business.phone", read_only=True)
    business_address = serializers.CharField(source="business.address", read_only=True)
    business_state = serializers.CharField(source="business.state", read_only=True)
    business_city = serializers.CharField(source="business.city", read_only=True)
    social_links = serializers.JSONField(source="business.social_links", read_only=True)
    delivery_preferences = serializers.SerializerMethodField()
    banner_image_url = serializers.SerializerMethodField()
    currency = serializers.CharField(source="business.currency", read_only=True)
    tax_rate = serializers.DecimalField(
        source="business.tax_rate", max_digits=5, decimal_places=2, read_only=True
    )
    whatsapp_number = serializers.CharField(source="business.whatsapp_number", read_only=True)
    instagram_handle = serializers.CharField(source="business.instagram_handle", read_only=True)
    public_url = serializers.SerializerMethodField()

    class Meta:
        model = StorefrontConfig
        fields = [
            "id",
            "business",
            "business_name",
            "business_slug",
            "business_category",
            "business_description",
            "business_logo_url",
            "business_phone",
            "business_address",
            "business_state",
            "business_city",
            "social_links",
            "delivery_preferences",
            "currency",
            "tax_rate",
            "whatsapp_number",
            "instagram_handle",
            "tagline",
            "banner_image_url",
            "accent_color",
            "welcome_message",
            "show_out_of_stock",
            "enable_whatsapp_checkout",
            "enable_online_checkout",
            "delivery_fee_flat",
            "free_delivery_threshold",
            "is_published",
            "public_url",
            "updated_at",
        ]
        read_only_fields = ["id", "business", "updated_at"]

    def get_delivery_preferences(self, obj) -> dict:
        prefs = obj.business.delivery_preferences or {}
        within_city = prefs.get("default_within_city_fee", float(obj.delivery_fee_flat))
        interstate = prefs.get("default_interstate_fee", float(obj.delivery_fee_flat))
        free_above = prefs.get("free_delivery_threshold", float(obj.free_delivery_threshold))
        return {
            "offers_pickup": bool(prefs.get("offers_pickup", True)),
            "pickup_address": prefs.get("pickup_address") or obj.business.address or "",
            "offers_nationwide_delivery": bool(prefs.get("offers_nationwide_delivery", True)),
            "default_within_city_fee": float(within_city or Decimal("0")),
            "default_interstate_fee": float(interstate or within_city or Decimal("0")),
            "free_delivery_threshold": float(free_above or Decimal("0")),
            "estimated_delivery_window": prefs.get("estimated_delivery_window") or "1-3 business days",
        }

    def get_business_logo_url(self, obj) -> str:
        if obj.business.logo:
            request = self.context.get("request")
            return request.build_absolute_uri(obj.business.logo.url) if request else obj.business.logo.url
        return obj.business.logo_url

    def get_banner_image_url(self, obj) -> str:
        if obj.banner_image:
            request = self.context.get("request")
            return request.build_absolute_uri(obj.banner_image.url) if request else obj.banner_image.url
        return obj.banner_image_url

    def get_public_url(self, obj) -> str:
        base = getattr(settings, "FRONTEND_BASE_URL", "http://localhost:5173").rstrip("/")
        return f"{base}/store/{obj.business.slug}"
