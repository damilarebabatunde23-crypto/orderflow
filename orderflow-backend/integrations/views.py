import json
from urllib import request as urlrequest
from urllib.error import HTTPError, URLError
from urllib.parse import quote
from django.conf import settings
from django.core.mail import send_mail
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.views import APIView
from core.crypto import decrypt_secret
from core.permissions import HasBusinessPermission, IsBusinessMember, TenantScopedMixin
from customers.models import Customer
from notifications.models import Notification
from notifications.services import notify_business_roles
from orders.models import Order
from orders.serializers import OrderSerializer
from .automation import ensure_default_automation_rules, trigger_order_whatsapp_event
from .models import ChannelIntegration, MessageLog, WhatsAppAutomationRule, WhatsAppWebhookEvent
from .serializers import (
    ChannelIntegrationSerializer,
    MessageLogSerializer,
    WhatsAppAutomationRuleSerializer,
)

APPROVED_TEMPLATES = [
    {
        "name": "order_confirmation",
        "label": "Order Confirmation",
        "category": "UTILITY",
        "description": "Sent immediately after an order is placed with total, balance, and tracking link.",
    },
    {
        "name": "payment_received",
        "label": "Payment Notification",
        "category": "UTILITY",
        "description": "Confirms verified bank transfer or Paystack payment and remaining balance.",
    },
    {
        "name": "delivery_update",
        "label": "Delivery / Rider Update",
        "category": "UTILITY",
        "description": "Shares courier/rider name, tracking number, and ETA when dispatched.",
    },
    {
        "name": "order_completed",
        "label": "Order Completion & Thank You",
        "category": "UTILITY",
        "description": "Thanks customer after delivery and invites them to shop again.",
    },
    {
        "name": "customer_followup",
        "label": "Approved Promotional Follow-up",
        "category": "MARKETING",
        "description": "Opt-in only win-back or new-arrival follow-up campaign.",
    },
]


def _digits_only(raw_phone: str) -> str:
    return "".join(ch for ch in (raw_phone or "") if ch.isdigit())


def _dispatch_whatsapp_or_fallback(
    *,
    business,
    recipient_phone: str,
    message_text: str,
    template_name: str,
    order: Order | None = None,
    opted_in: bool = True,
):
    if not opted_in:
        return Response(
            {
                "mode": "BLOCKED_OPT_OUT",
                "sent": False,
                "detail": "Customer has not opted in to this WhatsApp message category.",
            },
            status=status.HTTP_403_FORBIDDEN,
        )

    recipient = _digits_only(recipient_phone)
    wa_integration = ChannelIntegration.objects.filter(
        business=business,
        channel=ChannelIntegration.ChannelType.WHATSAPP_BUSINESS_API,
        is_enabled=True,
        is_authorized=True,
        status=ChannelIntegration.Status.CONNECTED,
    ).first()

    raw_token = decrypt_secret(wa_integration.access_token) if wa_integration else ""

    if wa_integration and wa_integration.phone_number_id and raw_token and recipient:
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
                "Authorization": f"Bearer {raw_token}",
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
                    template_name=template_name,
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
                template_name=template_name,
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

    # Transparent manual fallback — never simulates an unauthorized Cloud API send
    log = MessageLog.objects.create(
        business=business,
        order=order,
        recipient_phone=recipient,
        delivery_mode=MessageLog.DeliveryMode.MANUAL_SHARE_LINK,
        template_name=template_name,
        message_body=message_text,
        status="PREPARED",
    )
    return Response(
        {
            "mode": "MANUAL_SHARE_LINK",
            "sent": False,
            "detail": "WhatsApp Business Cloud API is not authorized for this workspace. Open the prepared wa.me link to send manually.",
            "whatsapp_link": (
                f"https://wa.me/{recipient}?text={quote(message_text)}"
                if recipient
                else f"https://wa.me/?text={quote(message_text)}"
            ),
            "message": message_text,
            "log": MessageLogSerializer(log).data,
        }
    )


class ChannelIntegrationViewSet(TenantScopedMixin, viewsets.ModelViewSet):
    queryset = ChannelIntegration.objects.all()
    serializer_class = ChannelIntegrationSerializer
    permission_classes = [IsBusinessMember]

    def get_permissions(self):
        if self.action in ("create", "update", "partial_update", "destroy"):
            return [HasBusinessPermission("settings.manage")()]
        return [IsBusinessMember()]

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

        if obj.is_enabled and obj.is_authorized and obj.phone_number_id and obj.access_token:
            obj.status = ChannelIntegration.Status.CONNECTED
            obj.last_synced_at = timezone.now()
        elif obj.is_enabled:
            obj.status = ChannelIntegration.Status.PENDING_APPROVAL
        else:
            obj.status = ChannelIntegration.Status.DISCONNECTED
        obj.save(update_fields=["status", "last_synced_at", "updated_at"])
        return Response(self.get_serializer(obj).data, status=status.HTTP_200_OK)

    @action(detail=False, methods=["get"], url_path="templates")
    def templates(self, request):
        return Response(APPROVED_TEMPLATES)

    @action(detail=False, methods=["post"], url_path="send-order-confirmation")
    def send_order_confirmation(self, request):
        business = self.get_business()
        order = get_object_or_404(Order, id=request.data.get("order"), business=business)
        order_data = OrderSerializer(order).data
        message_text = request.data.get("message") or order_data["whatsapp_confirmation_message"]
        return _dispatch_whatsapp_or_fallback(
            business=business,
            recipient_phone=order.customer.whatsapp_number or order.customer.phone,
            message_text=message_text,
            template_name="order_confirmation",
            order=order,
            opted_in=order.customer.whatsapp_opt_in,
        )

    @action(detail=False, methods=["post"], url_path="send-payment-notification")
    def send_payment_notification(self, request):
        business = self.get_business()
        order = get_object_or_404(Order, id=request.data.get("order"), business=business)
        msg = request.data.get("message") or (
            f"Hello {order.customer.full_name}, we received your payment update for order "
            f"*{order.order_number}* with *{business.name}*.\n"
            f"Paid: {business.currency} {order.amount_paid}\n"
            f"Balance Due: {business.currency} {order.balance_due}\n"
            f"Status: {order.get_payment_status_display()}"
        )
        return _dispatch_whatsapp_or_fallback(
            business=business,
            recipient_phone=order.customer.whatsapp_number or order.customer.phone,
            message_text=msg,
            template_name="payment_received",
            order=order,
            opted_in=order.customer.whatsapp_opt_in,
        )

    @action(detail=False, methods=["post"], url_path="send-delivery-update")
    def send_delivery_update(self, request):
        business = self.get_business()
        order = get_object_or_404(Order, id=request.data.get("order"), business=business)
        msg = request.data.get("message") or (
            f"Hi {order.customer.full_name}, your order *{order.order_number}* from *{business.name}* "
            f"is now *{order.get_status_display()}*.\n"
            f"Courier/Rider: {order.courier_name or 'Assigned soon'}\n"
            f"Tracking #: {order.tracking_number or order.order_number}\n"
            f"Track live: {OrderSerializer(order).data['tracking_url']}"
        )
        return _dispatch_whatsapp_or_fallback(
            business=business,
            recipient_phone=order.customer.whatsapp_number or order.customer.phone,
            message_text=msg,
            template_name="delivery_update",
            order=order,
            opted_in=order.customer.whatsapp_opt_in,
        )

    @action(detail=False, methods=["post"], url_path="send-order-completion")
    def send_order_completion(self, request):
        business = self.get_business()
        order = get_object_or_404(Order, id=request.data.get("order"), business=business)
        msg = request.data.get("message") or (
            f"Thank you for shopping with *{business.name}*, {order.customer.full_name}! "
            f"Your order *{order.order_number}* is complete. Reply anytime to reorder or leave a review!"
        )
        return _dispatch_whatsapp_or_fallback(
            business=business,
            recipient_phone=order.customer.whatsapp_number or order.customer.phone,
            message_text=msg,
            template_name="order_completed",
            order=order,
            opted_in=order.customer.whatsapp_opt_in,
        )

    @action(detail=False, methods=["post"], url_path="send-followup")
    def send_followup(self, request):
        business = self.get_business()
        customer = get_object_or_404(Customer, id=request.data.get("customer"), business=business)
        message_text = (request.data.get("message") or "").strip()
        if len(message_text) < 5:
            return Response(
                {"detail": "Enter a follow-up message (at least 5 characters)."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return _dispatch_whatsapp_or_fallback(
            business=business,
            recipient_phone=customer.whatsapp_number or customer.phone,
            message_text=message_text,
            template_name="customer_followup",
            order=None,
            opted_in=customer.marketing_opt_in,
        )

    @action(detail=False, methods=["get"], url_path="followup-audience")
    def followup_audience(self, request):
        business = self.get_business()
        segment = (request.query_params.get("segment") or "").strip()
        qs = Customer.objects.filter(business=business, marketing_opt_in=True)
        if segment:
            qs = qs.filter(segment=segment)
        data = [
            {
                "id": str(c.id),
                "full_name": c.full_name,
                "phone": c.phone,
                "whatsapp_number": c.whatsapp_number or c.phone,
                "email": c.email,
                "segment": c.segment,
                "marketing_opt_in": c.marketing_opt_in,
            }
            for c in qs[:100]
        ]
        return Response(data)

    @action(detail=False, methods=["post"], url_path="send-email-notification")
    def send_email_notification(self, request):
        business = self.get_business()
        recipient_email = (request.data.get("email") or "").strip()
        subject = (request.data.get("subject") or f"Update from {business.name}").strip()
        body = (request.data.get("message") or "").strip()
        if not recipient_email or not body:
            return Response(
                {"detail": "Recipient email and message body are required."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        send_mail(
            subject=subject,
            message=body,
            from_email=settings.DEFAULT_FROM_EMAIL,
            recipient_list=[recipient_email],
            fail_silently=False,
        )
        notify_business_roles(
            business,
            ["OWNER", "MANAGER"],
            title=f"Email sent to {recipient_email}",
            message=subject,
            category=Notification.Category.MARKETING,
            link_url="/dashboard/marketing",
        )
        return Response({"sent": True, "email": recipient_email, "subject": subject})

    @action(detail=False, methods=["get"], url_path="message-logs")
    def message_logs(self, request):
        business = self.get_business()
        logs = MessageLog.objects.filter(business=business).select_related("order")[:60]
        return Response(MessageLogSerializer(logs, many=True).data)

    @action(detail=False, methods=["post"], url_path="disconnect")
    def disconnect_whatsapp(self, request):
        business = self.get_business()
        wa = ChannelIntegration.objects.filter(
            business=business,
            channel=ChannelIntegration.ChannelType.WHATSAPP_BUSINESS_API,
        ).first()
        if wa:
            wa.access_token = ""
            wa.is_enabled = False
            wa.is_authorized = False
            wa.status = ChannelIntegration.Status.DISCONNECTED
            wa.save(update_fields=["access_token", "is_enabled", "is_authorized", "status", "updated_at"])
        return Response({"disconnected": True, "status": "DISCONNECTED"})

    @action(detail=False, methods=["get", "patch"], url_path="automation-rules")
    def automation_rules(self, request):
        business = self.get_business()
        ensure_default_automation_rules(business)
        if request.method == "PATCH":
            rule_id = request.data.get("id")
            rule = get_object_or_404(WhatsAppAutomationRule, id=rule_id, business=business)
            serializer = WhatsAppAutomationRuleSerializer(rule, data=request.data, partial=True)
            serializer.is_valid(raise_exception=True)
            serializer.save()
            return Response(serializer.data)
        rules = WhatsAppAutomationRule.objects.filter(business=business)
        return Response(WhatsAppAutomationRuleSerializer(rules, many=True).data)

    @action(detail=False, methods=["post"], url_path="trigger-order-event")
    def trigger_order_event(self, request):
        business = self.get_business()
        order = get_object_or_404(Order, id=request.data.get("order"), business=business)
        event_key = (request.data.get("event_key") or "").strip()
        result = trigger_order_whatsapp_event(event_key, order)
        return Response(result)


class WhatsAppWebhookView(APIView):
    """Official Meta WhatsApp Business Platform Webhook verification & status receiver."""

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
        entries = request.data.get("entry") or []
        updated = 0
        opt_outs = 0
        duplicates = 0
        for entry in entries:
            for change in entry.get("changes") or []:
                value = change.get("value") or {}
                # 1. Delivery status receipts
                for st in value.get("statuses") or []:
                    ext_id = st.get("id")
                    st_name = (st.get("status") or "").upper()
                    if not ext_id or st_name not in ("SENT", "DELIVERED", "READ", "FAILED"):
                        continue
                    key = f"status:{ext_id}:{st_name}"
                    if WhatsAppWebhookEvent.objects.filter(event_key=key).exists():
                        duplicates += 1
                        continue
                    WhatsAppWebhookEvent.objects.create(
                        event_key=key, event_type=f"message.{st_name.lower()}", payload=st
                    )
                    updated += MessageLog.objects.filter(
                        external_message_id=ext_id
                    ).update(status=st_name)

                # 2. Incoming messages — handle STOP / UNSUBSCRIBE opt-out compliance automatically
                for msg in value.get("messages") or []:
                    msg_id = msg.get("id") or ""
                    from_phone = msg.get("from") or ""
                    text_body = ((msg.get("text") or {}).get("body") or "").strip().upper()
                    key = f"incoming:{msg_id or from_phone}"
                    if msg_id and WhatsAppWebhookEvent.objects.filter(event_key=key).exists():
                        duplicates += 1
                        continue
                    if msg_id:
                        WhatsAppWebhookEvent.objects.create(
                            event_key=key, event_type="message.incoming", payload=msg
                        )
                    if text_body in ("STOP", "UNSUBSCRIBE", "OPT OUT", "CANCEL"):
                        # Opt out matching customer phone records
                        suffix = from_phone[-10:] if len(from_phone) >= 10 else from_phone
                        if suffix:
                            opt_outs += Customer.objects.filter(
                                phone__endswith=suffix
                            ).update(marketing_opt_in=False, whatsapp_opt_in=False)

        return Response(
            {
                "status": "received",
                "statuses_updated": updated,
                "opt_outs_processed": opt_outs,
                "duplicates_ignored": duplicates,
            },
            status=status.HTTP_200_OK,
        )
