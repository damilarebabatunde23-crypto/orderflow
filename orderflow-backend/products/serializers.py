from urllib.parse import quote
from django.conf import settings
from django.db import transaction
from rest_framework import serializers
from .models import Product, ProductImage, ProductVariation, StockMovement


class ProductImageSerializer(serializers.ModelSerializer):
    url = serializers.SerializerMethodField()

    class Meta:
        model = ProductImage
        fields = ["id", "image", "image_url", "url", "alt_text", "is_primary", "sort_order"]
        read_only_fields = ["id", "url"]

    def get_url(self, obj) -> str:
        if obj.image:
            request = self.context.get("request")
            return request.build_absolute_uri(obj.image.url) if request else obj.image.url
        return obj.image_url


class ProductVariationSerializer(serializers.ModelSerializer):
    id = serializers.UUIDField(required=False)
    final_price = serializers.DecimalField(
        max_digits=12, decimal_places=2, read_only=True
    )
    effective_cost = serializers.DecimalField(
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
            "cost_price",
            "effective_cost",
            "final_price",
            "stock_quantity",
            "is_active",
        ]
        read_only_fields = ["final_price", "effective_cost"]


class StockMovementSerializer(serializers.ModelSerializer):
    product_name = serializers.CharField(source="product.name", read_only=True)
    product_sku = serializers.CharField(source="product.sku", read_only=True)
    variation_label = serializers.SerializerMethodField()
    actor_email = serializers.EmailField(source="actor.email", read_only=True)

    class Meta:
        model = StockMovement
        fields = [
            "id",
            "business",
            "product",
            "product_name",
            "product_sku",
            "variation",
            "variation_label",
            "delta",
            "previous_quantity",
            "new_quantity",
            "reason",
            "reference",
            "note",
            "actor",
            "actor_email",
            "created_at",
        ]
        read_only_fields = fields

    def get_variation_label(self, obj) -> str:
        if obj.variation:
            return f"{obj.variation.name}: {obj.variation.option_value}"
        return ""


class ProductSerializer(serializers.ModelSerializer):
    category_name = serializers.CharField(source="category.name", read_only=True)
    effective_price = serializers.DecimalField(
        max_digits=12, decimal_places=2, read_only=True
    )
    unit_profit = serializers.DecimalField(
        max_digits=12, decimal_places=2, read_only=True
    )
    profit_margin_pct = serializers.DecimalField(
        max_digits=6, decimal_places=1, read_only=True
    )
    is_low_stock = serializers.BooleanField(read_only=True)
    is_out_of_stock = serializers.BooleanField(read_only=True)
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
            "cost_price",
            "discount_type",
            "discount_value",
            "effective_price",
            "unit_profit",
            "profit_margin_pct",
            "stock_quantity",
            "low_stock_threshold",
            "is_low_stock",
            "is_out_of_stock",
            "primary_image_url",
            "status",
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

    def get_share_url(self, obj) -> str:
        base = getattr(settings, "FRONTEND_BASE_URL", "http://localhost:5173").rstrip("/")
        return f"{base}/store/{obj.business.slug}/product/{obj.slug}"

    def get_whatsapp_share_url(self, obj) -> str:
        share_url = self.get_share_url(obj)
        text = (
            f"Check out *{obj.name}* from {obj.business.name}!\n"
            f"Price: {obj.business.currency} {obj.effective_price}\n"
            f"Order here: {share_url}"
        )
        return f"https://wa.me/?text={quote(text)}"

    @transaction.atomic
    def create(self, validated_data):
        variations_data = validated_data.pop("variations", [])
        request = self.context.get("request")
        actor = request.user if request and request.user.is_authenticated else None

        product = Product.objects.create(**validated_data)
        if product.stock_quantity > 0:
            StockMovement.objects.create(
                business=product.business,
                product=product,
                delta=product.stock_quantity,
                previous_quantity=0,
                new_quantity=product.stock_quantity,
                reason=StockMovement.Reason.INITIAL,
                note="Initial product stock",
                actor=actor,
            )

        for v in variations_data:
            v.pop("id", None)
            variation = ProductVariation.objects.create(product=product, **v)
            if variation.stock_quantity > 0:
                StockMovement.objects.create(
                    business=product.business,
                    product=product,
                    variation=variation,
                    delta=variation.stock_quantity,
                    previous_quantity=0,
                    new_quantity=variation.stock_quantity,
                    reason=StockMovement.Reason.INITIAL,
                    note=f"Initial variation stock ({variation.name}: {variation.option_value})",
                    actor=actor,
                )
        return product

    @transaction.atomic
    def update(self, instance, validated_data):
        variations_data = validated_data.pop("variations", None)
        request = self.context.get("request")
        actor = request.user if request and request.user.is_authenticated else None
        old_stock = instance.stock_quantity

        for attr, value in validated_data.items():
            setattr(instance, attr, value)
        instance.save()

        if instance.stock_quantity != old_stock:
            StockMovement.objects.create(
                business=instance.business,
                product=instance,
                delta=instance.stock_quantity - old_stock,
                previous_quantity=old_stock,
                new_quantity=instance.stock_quantity,
                reason=StockMovement.Reason.ADJUSTMENT,
                note="Stock updated via product edit",
                actor=actor,
            )

        if variations_data is not None:
            existing_by_id = {str(v.id): v for v in instance.variations.all()}
            kept_ids = []
            for v_data in variations_data:
                v_id = str(v_data.pop("id", "")) if v_data.get("id") else ""
                if v_id and v_id in existing_by_id:
                    var_obj = existing_by_id[v_id]
                    prev_var_qty = var_obj.stock_quantity
                    for k, val in v_data.items():
                        setattr(var_obj, k, val)
                    var_obj.save()
                    kept_ids.append(var_obj.id)
                    if var_obj.stock_quantity != prev_var_qty:
                        StockMovement.objects.create(
                            business=instance.business,
                            product=instance,
                            variation=var_obj,
                            delta=var_obj.stock_quantity - prev_var_qty,
                            previous_quantity=prev_var_qty,
                            new_quantity=var_obj.stock_quantity,
                            reason=StockMovement.Reason.ADJUSTMENT,
                            note=f"Variation stock updated ({var_obj.name}: {var_obj.option_value})",
                            actor=actor,
                        )
                else:
                    new_var = ProductVariation.objects.create(product=instance, **v_data)
                    kept_ids.append(new_var.id)
                    if new_var.stock_quantity > 0:
                        StockMovement.objects.create(
                            business=instance.business,
                            product=instance,
                            variation=new_var,
                            delta=new_var.stock_quantity,
                            previous_quantity=0,
                            new_quantity=new_var.stock_quantity,
                            reason=StockMovement.Reason.INITIAL,
                            note=f"Initial variation stock ({new_var.name}: {new_var.option_value})",
                            actor=actor,
                        )
            instance.variations.exclude(id__in=kept_ids).delete()

        return instance
