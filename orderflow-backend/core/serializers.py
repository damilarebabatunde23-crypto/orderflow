from rest_framework import serializers
from .models import AuditLog, PlatformSetting


class AuditLogSerializer(serializers.ModelSerializer):
    business_name = serializers.CharField(source="business.name", read_only=True)

    class Meta:
        model = AuditLog
        fields = [
            "id",
            "actor",
            "actor_email",
            "business",
            "business_name",
            "action",
            "object_type",
            "object_id",
            "ip_address",
            "metadata",
            "created_at",
        ]
        read_only_fields = fields


class PlatformSettingSerializer(serializers.ModelSerializer):
    class Meta:
        model = PlatformSetting
        fields = ["key", "value", "description", "updated_by", "updated_at"]
        read_only_fields = ["updated_by", "updated_at"]
