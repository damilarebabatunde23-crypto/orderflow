from rest_framework import serializers
from .models import ChannelIntegration, MessageLog


class ChannelIntegrationSerializer(serializers.ModelSerializer):
    has_access_token = serializers.SerializerMethodField()

    class Meta:
        model = ChannelIntegration
        fields = [
            "id",
            "business",
            "channel",
            "is_enabled",
            "is_authorized",
            "phone_number_id",
            "waba_id",
            "business_account_id",
            "webhook_verify_token",
            "access_token",
            "has_access_token",
            "status",
            "last_synced_at",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "business", "last_synced_at", "created_at", "updated_at"]
        extra_kwargs = {
            "access_token": {"write_only": True, "required": False},
        }

    def get_has_access_token(self, obj):
        return bool(obj.access_token)


class MessageLogSerializer(serializers.ModelSerializer):
    order_number = serializers.CharField(source="order.order_number", read_only=True)

    class Meta:
        model = MessageLog
        fields = [
            "id",
            "business",
            "order",
            "order_number",
            "recipient_phone",
            "delivery_mode",
            "template_name",
            "message_body",
            "external_message_id",
            "status",
            "created_at",
        ]
        read_only_fields = ["id", "business", "created_at"]
