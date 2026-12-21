from django.conf import settings
from rest_framework import serializers
from .models import StorefrontConfig


class StorefrontConfigSerializer(serializers.ModelSerializer):
    business_name = serializers.CharField(source="business.name", read_only=True)
    business_slug = serializers.CharField(source="business.slug", read_only=True)
    business_description = serializers.CharField(source="business.description", read_only=True)
    business_logo_url = serializers.SerializerMethodField()
    banner_image_url = serializers.SerializerMethodField()
    currency = serializers.CharField(source="business.currency", read_only=True)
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
            "business_description",
            "business_logo_url",
            "currency",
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

    def get_business_logo_url(self, obj):
        if obj.business.logo:
            request = self.context.get("request")
            return request.build_absolute_uri(obj.business.logo.url) if request else obj.business.logo.url
        return obj.business.logo_url

    def get_banner_image_url(self, obj):
        if obj.banner_image:
            request = self.context.get("request")
            return request.build_absolute_uri(obj.banner_image.url) if request else obj.banner_image.url
        return obj.banner_image_url

    def get_public_url(self, obj):
        base = getattr(settings, "FRONTEND_BASE_URL", "http://localhost:5173").rstrip("/")
        return f"{base}/store/{obj.business.slug}"
