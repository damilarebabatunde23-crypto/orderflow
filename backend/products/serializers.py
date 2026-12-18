from django.conf import settings
from rest_framework import serializers
from .models import Product, ProductImage, ProductVariation


class ProductImageSerializer(serializers.ModelSerializer):
    url = serializers.SerializerMethodField()

    class Meta:
        model = ProductImage
        fields = ["id", "image", "image_url", "url", "alt_text", "is_primary", "sort_order"]
        read_only_fields = ["id", "url"]

    def get_url(self, obj):
        if obj.image:
            request = self.context.get("request")
            return request.build_absolute_uri(obj.image.url) if request else obj.image.url
        return obj.image_url


class ProductVariationSerializer(serializers.ModelSerializer):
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
        read_only_fields = ["id", "final_price"]


class ProductSerializer(serializers.ModelSerializer):
    category_name = serializers.CharField(source="category.name", read_only=True)
    effective_price = serializers.DecimalField(
        max_digits=12, decimal_places=2, read_only=True
    )
    is_low_stock = serializers.BooleanField(read_only=True)
    images = ProductImageSerializer(many=True, read_only=True)
    variations = ProductVariationSerializer(many=True, required=False)
    share_url = serializers.SerializerMethodField()
    whatsapp_share_url = serializers.SerializerMethodField()

    class Meta:
        model = Product
        fields = [
            "id",
            "business",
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
            "low_stock_threshold",
            "is_low_stock",
            "primary_image_url",
            "is_active",
            "is_featured",
            "images",
            "variations",
            "share_url",
            "whatsapp_share_url",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "business", "slug", "created_at", "updated_at"]

    def get_share_url(self, obj):
        base = getattr(settings, "FRONTEND_BASE_URL", "http://localhost:5173").rstrip("/")
        return f"{base}/store/{obj.business.slug}/product/{obj.slug}"

    def get_whatsapp_share_url(self, obj):
        from urllib.parse import quote
        share_url = self.get_share_url(obj)
        text = (
            f"Check out *{obj.name}* from {obj.business.name}!\n"
            f"Price: {obj.business.currency} {obj.effective_price}\n"
            f"Order here: {share_url}"
        )
        return f"https://wa.me/?text={quote(text)}"

    def create(self, validated_data):
        variations_data = validated_data.pop("variations", [])
        product = Product.objects.create(**validated_data)
        for v in variations_data:
            ProductVariation.objects.create(product=product, **v)
        return product

    def update(self, instance, validated_data):
        variations_data = validated_data.pop("variations", None)
        for attr, value in validated_data.items():
            setattr(instance, attr, value)
        instance.save()
        if variations_data is not None:
            instance.variations.all().delete()
            for v in variations_data:
                ProductVariation.objects.create(product=instance, **v)
        return instance
