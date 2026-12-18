from rest_framework import serializers
from .models import Category


class CategorySerializer(serializers.ModelSerializer):
    product_count = serializers.SerializerMethodField()

    class Meta:
        model = Category
        fields = [
            "id",
            "business",
            "name",
            "slug",
            "description",
            "is_active",
            "sort_order",
            "product_count",
            "created_at",
        ]
        read_only_fields = ["id", "business", "slug", "created_at"]

    def get_product_count(self, obj):
        return obj.products.filter(is_active=True).count()
