import uuid
from django.db import models
from businesses.models import Business
from orders.models import Order


class ChannelIntegration(models.Model):
    class ChannelType(models.TextChoices):
        WHATSAPP_BUSINESS_API = "WHATSAPP_BUSINESS_API", "WhatsApp Business Platform (Meta Cloud API)"
        INSTAGRAM_SHOPPING = "INSTAGRAM_SHOPPING", "Instagram Business (Authorized Graph API)"

    class Status(models.TextChoices):
        DISCONNECTED = "DISCONNECTED", "Disconnected"
        PENDING_APPROVAL = "PENDING_APPROVAL", "Pending Meta Approval"
        CONNECTED = "CONNECTED", "Connected & Authorized"
        ERROR = "ERROR", "Configuration Error"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    business = models.ForeignKey(
        Business, on_delete=models.CASCADE, related_name="integrations"
    )
    channel = models.CharField(max_length=32, choices=ChannelType.choices)
    is_enabled = models.BooleanField(default=False)
    is_authorized = models.BooleanField(
        default=False,
        help_text="True only when official API credentials have been verified and authorized.",
    )
    phone_number_id = models.CharField(max_length=100, blank=True)
    waba_id = models.CharField(max_length=100, blank=True)
    business_account_id = models.CharField(max_length=100, blank=True)
    webhook_verify_token = models.CharField(max_length=120, blank=True)
    access_token = models.TextField(blank=True)
    status = models.CharField(
        max_length=24, choices=Status.choices, default=Status.DISCONNECTED
    )
    last_synced_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        unique_together = ("business", "channel")

    def __str__(self):
        return f"{self.business.name} - {self.channel} ({self.status})"


class MessageLog(models.Model):
    class DeliveryMode(models.TextChoices):
        WHATSAPP_CLOUD_API = "WHATSAPP_CLOUD_API", "WhatsApp Cloud API (Authorized)"
        MANUAL_SHARE_LINK = "MANUAL_SHARE_LINK", "Manual WhatsApp Share Link (wa.me)"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    business = models.ForeignKey(
        Business, on_delete=models.CASCADE, related_name="message_logs"
    )
    order = models.ForeignKey(
        Order, on_delete=models.SET_NULL, null=True, blank=True, related_name="message_logs"
    )
    recipient_phone = models.CharField(max_length=32)
    delivery_mode = models.CharField(
        max_length=24,
        choices=DeliveryMode.choices,
        default=DeliveryMode.MANUAL_SHARE_LINK,
    )
    template_name = models.CharField(max_length=100, blank=True)
    message_body = models.TextField()
    external_message_id = models.CharField(max_length=160, blank=True)
    status = models.CharField(max_length=24, default="PREPARED")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
