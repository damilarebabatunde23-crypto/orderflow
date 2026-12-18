import json
from urllib import request as urlrequest
from urllib.error import HTTPError, URLError
from urllib.parse import quote
from django.conf import settings
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.views import APIView
from orderflow.permissions import IsBusinessMember, TenantScopedMixin, get_request_business
from orders.models import Order
from orders.serializers import OrderSerializer
from .models import ChannelIntegration, MessageLog
from .serializers import ChannelIntegrationSerializer, MessageLogSerializer


class ChannelIntegrationViewSet(TenantScopedMixin, viewsets.ModelViewSet):
    queryset = ChannelIntegration.objects.all()
    serializer_class = ChannelIntegrationSerializer
    permission_classes = [IsBusinessMember]

    def create(self, request, *args, **kwargs):
        business = self.get_business()
        channel = request.data.get("channel")
        existing = ChannelIntegration.objects.filter(
            business=business, channel=channel
        ).first()
        if existing:
            serializer = self.get_serializer(existing, data=request.data, partial=True)
            serializer.is_valid(raise_exception=True)
            obj = serializer.save()
        else:
            serializer = self.get_serializer(data=request.data)
            serializer.is_valid(raise_exception=True)
            obj = serializer.save(business=business)

        # Mark as CONNECTED only if official credentials are provided and authorized
        if obj.is_enabled and obj.is_authorized and obj.phone_number_id and obj.access_token:
            obj.status = ChannelIntegration.Status.CONNECTED
            obj.last_synced_at = timezone.now()
        elif obj.is_enabled:
            obj.status = ChannelIntegration.Status.PENDING_APPROVAL
        else:
            obj.status = ChannelIntegration.Status.DISCONNECTED
        obj.save(update_fields=["status", "last_synced_at", "updated_at"])
        return Response(self.get_serializer(obj).data, status=status.HTTP_200_OK)

    @action(detail=False, methods=["post"], url_path="send-order-confirmation")
    def send_order_confirmation(self, request):
        """
        Prepares a WhatsApp order confirmation message.
        - If the business has an authorized WhatsApp Business Platform (Meta Cloud API)
          integration connected, dispatches via the official Graph API.
        - Otherwise, returns a compliant manual `wa.me` share link and message text
          without claiming automatic message delivery.
        """
        business = self.get_business()
        order_id = request.data.get("order")
        order = get_object_or_404(Order, id=order_id, business=business)
        order_data = OrderSerializer(order).data
        message_text = request.data.get("message") or order_data["whatsapp_confirmation_message"]
        recipient = "".join(
            ch for ch in (order.customer.whatsapp_number or order.customer.phone) if ch.isdigit()
        )

        wa_integration = ChannelIntegration.objects.filter(
            business=business,
            channel=ChannelIntegration.ChannelType.WHATSAPP_BUSINESS_API,
            is_enabled=True,
            is_authorized=True,
            status=ChannelIntegration.Status.CONNECTED,
        ).first()

        if wa_integration and wa_integration.phone_number_id and wa_integration.access_token and recipient:
            # Official Meta WhatsApp Cloud API call
            endpoint = f"{settings.WHATSAPP_API_BASE_URL}/{wa_integration.phone_number_id}/messages"
            payload = json.dumps(
                {
                    "messaging_product": "whatsapp",
                    "to": recipient,
                    "type": "text",
                    "text": {"body": message_text},
                }
            ).encode("utf-8")
            req = urlrequest.Request(
                endpoint,
                data=payload,
                headers={
                    "Authorization": f"Bearer {wa_integration.access_token}",
                    "Content-Type": "application/json",
                },
                method="POST",
            )
            try:
                with urlrequest.urlopen(req, timeout=10) as resp:
                    body = json.loads(resp.read().decode("utf-8"))
                    ext_id = (body.get("messages") or [{}])[0].get("id", "")
                    log = MessageLog.objects.create(
                        business=business,
                        order=order,
                        recipient_phone=recipient,
                        delivery_mode=MessageLog.DeliveryMode.WHATSAPP_CLOUD_API,
                        message_body=message_text,
                        external_message_id=ext_id,
                        status="SENT",
                    )
                    return Response(
                        {
                            "mode": "WHATSAPP_CLOUD_API",
                            "sent": True,
                            "log": MessageLogSerializer(log).data,
                        }
                    )
            except (HTTPError, URLError) as exc:
                log = MessageLog.objects.create(
                    business=business,
                    order=order,
                    recipient_phone=recipient,
                    delivery_mode=MessageLog.DeliveryMode.WHATSAPP_CLOUD_API,
                    message_body=message_text,
                    status="FAILED",
                )
                return Response(
                    {
                        "mode": "MANUAL_SHARE_LINK",
                        "sent": False,
                        "detail": f"WhatsApp Cloud API call failed ({exc}). Use the manual share link instead.",
                        "whatsapp_link": f"https://wa.me/{recipient}?text={quote(message_text)}",
                        "message": message_text,
                        "log": MessageLogSerializer(log).data,
                    },
                    status=status.HTTP_200_OK,
                )

        # Fallback: transparent manual share link
        log = MessageLog.objects.create(
            business=business,
            order=order,
            recipient_phone=recipient,
            delivery_mode=MessageLog.DeliveryMode.MANUAL_SHARE_LINK,
            message_body=message_text,
            status="PREPARED",
        )
        return Response(
            {
                "mode": "MANUAL_SHARE_LINK",
                "sent": False,
                "detail": "WhatsApp Business Cloud API is not authorized for this store. Open the prepared wa.me link to send manually.",
                "whatsapp_link": f"https://wa.me/{recipient}?text={quote(message_text)}" if recipient else f"https://wa.me/?text={quote(message_text)}",
                "message": message_text,
                "log": MessageLogSerializer(log).data,
            }
        )

    @action(detail=False, methods=["get"], url_path="message-logs")
    def message_logs(self, request):
        business = self.get_business()
        logs = MessageLog.objects.filter(business=business).select_related("order")[:50]
        return Response(MessageLogSerializer(logs, many=True).data)


class WhatsAppWebhookView(APIView):
    """Official Meta WhatsApp Business Platform Webhook verification & receiver."""

    permission_classes = [permissions.AllowAny]

    def get(self, request):
        mode = request.query_params.get("hub.mode")
        token = request.query_params.get("hub.verify_token")
        challenge = request.query_params.get("hub.challenge")
        if mode == "subscribe" and token:
            matched = ChannelIntegration.objects.filter(
                channel=ChannelIntegration.ChannelType.WHATSAPP_BUSINESS_API,
                webhook_verify_token=token,
            ).exists()
            if matched:
                return Response(int(challenge) if challenge and challenge.isdigit() else challenge)
        return Response({"detail": "Verification failed."}, status=status.HTTP_403_FORBIDDEN)

    def post(self, request):
        # Receives authorized WhatsApp Cloud API webhook notifications
        return Response({"status": "received"}, status=status.HTTP_200_OK)
