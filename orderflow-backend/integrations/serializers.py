from rest_framework import serializers
from core.crypto import encrypt_secret
from .models import ChannelIntegration, MessageLog, WhatsAppAutomationRule, WhatsAppWebhookEvent


class ChannelIntegrationSerializer(serializers.ModelSerializer):
    has_access_token = serializers.SerializerMethodField()
    access_token = serializers.CharField(write_only=True, required=False, allow_blank=True)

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
        read_only_fields = ["id", "business", "has_access_token", "last_synced_at", "created_at", "updated_at"]

    def get_has_access_token(self, obj):
        return bool(obj.access_token)

    def validate_access_token(self, value):
        if value:
            return encrypt_secret(value.strip())
        return value

    def update(self, instance, validated_data):
        # Preserve existing encrypted token if client omits or sends blank token
        if "access_token" in validated_data and not validated_data["access_token"]:
            validated_data.pop("access_token")
        return super().update(instance, validated_data)


class WhatsAppAutomationRuleSerializer(serializers.ModelSerializer):
    class Meta:
        model = WhatsAppAutomationRule
        fields = [
            "id",
            "business",
            "event_key",
            "meta_template_name",
            "message_template",
            "is_enabled",
            "updated_at",
        ]
        read_only_fields = ["id", "business", "event_key", "updated_at"]


class MessageLogSerializer(serializers.ModelSerializer):
    order_number = serializers.CharField(source="order.order_number", read_only=True, default="")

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
