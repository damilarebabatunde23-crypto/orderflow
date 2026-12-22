from rest_framework import serializers
from .models import SupportTicket, TicketMessage


class TicketMessageSerializer(serializers.ModelSerializer):
    sender_email = serializers.EmailField(source="sender.email", read_only=True, default="")
    sender_name = serializers.SerializerMethodField()

    class Meta:
        model = TicketMessage
        fields = [
            "id",
            "ticket",
            "sender",
            "sender_email",
            "sender_name",
            "body",
            "is_admin_reply",
            "created_at",
        ]
        read_only_fields = ["id", "ticket", "sender", "is_admin_reply", "created_at"]

    def get_sender_name(self, obj):
        if not obj.sender:
            return "Support Team"
        full = f"{obj.sender.first_name} {obj.sender.last_name}".strip()
        return full or obj.sender.email


class SupportTicketSerializer(serializers.ModelSerializer):
    business_name = serializers.CharField(source="business.name", read_only=True)
    created_by_email = serializers.EmailField(
        source="created_by.email", read_only=True, default=""
    )
    messages = TicketMessageSerializer(many=True, read_only=True)

    class Meta:
        model = SupportTicket
        fields = [
            "id",
            "ticket_number",
            "business",
            "business_name",
            "created_by",
            "created_by_email",
            "subject",
            "category",
            "priority",
            "status",
            "description",
            "resolved_at",
            "messages",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "ticket_number",
            "business",
            "created_by",
            "resolved_at",
            "created_at",
            "updated_at",
        ]
