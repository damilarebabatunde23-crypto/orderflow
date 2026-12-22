import json
from urllib import request as urlrequest
from urllib.error import HTTPError, URLError
from django.conf import settings
from core.crypto import decrypt_secret
from orders.models import Order
from .models import ChannelIntegration, MessageLog, WhatsAppAutomationRule

DEFAULT_AUTOMATION_RULES = [
    (
        "order_received",
        "order_received_v1",
        "Hi {customer_name}, we received your order {order_number} at {business_name} ({order_total}). We'll confirm shortly! Track: {tracking_info}",
    ),
    (
        "order_confirmed",
        "order_confirmed_v1",
        "Great news {customer_name}! Your order {order_number} ({order_total}) from {business_name} is confirmed.",
    ),
    (
        "payment_received",
        "payment_received_v1",
        "Thank you {customer_name}! Payment for order {order_number} ({order_total}) at {business_name} has been verified.",
    ),
    (
        "payment_pending",
        "payment_pending_v1",
        "Hi {customer_name}, your order {order_number} ({order_total}) at {business_name} is awaiting payment verification.",
    ),
    (
        "order_processing",
        "order_processing_v1",
        "Hi {customer_name}, {business_name} is now packing your order {order_number}.",
    ),
    (
        "order_dispatched",
        "order_dispatched_v1",
        "Your order {order_number} from {business_name} is out for delivery! {delivery_info}. Track: {tracking_info}",
    ),
    (
        "order_delivered",
        "order_delivered_v1",
        "Order {order_number} has been delivered! Thank you for shopping with {business_name}, {customer_name}.",
    ),
    (
        "order_cancelled",
        "order_cancelled_v1",
        "Hi {customer_name}, your order {order_number} with {business_name} has been cancelled. Reply here if you need help.",
    ),
]


def ensure_default_automation_rules(business):
    existing = set(
        WhatsAppAutomationRule.objects.filter(business=business).values_list(
            "event_key", flat=True
        )
    )
    to_create = [
        WhatsAppAutomationRule(
            business=business,
            event_key=event_key,
            meta_template_name=tpl_name,
            message_template=body,
            is_enabled=True,
        )
        for event_key, tpl_name, body in DEFAULT_AUTOMATION_RULES
        if event_key not in existing
    ]
    if to_create:
        WhatsAppAutomationRule.objects.bulk_create(to_create, ignore_conflicts=True)


def render_order_template(template: str, order: Order) -> str:
    delivery_info = (
        f"Rider/Courier: {order.courier_name}"
        if order.courier_name
        else (order.delivery_method or "Standard Delivery")
    )
    tracking_info = f"{settings.FRONTEND_BASE_URL.rstrip('/')}/track/{order.order_number}"
    context = {
        "customer_name": order.customer.full_name,
        "business_name": order.business.name,
        "order_number": order.order_number,
        "order_total": f"{order.business.currency} {order.total_amount}",
        "delivery_info": delivery_info,
        "tracking_info": tracking_info,
    }
    rendered = template
    for key, val in context.items():
        rendered = rendered.replace("{" + key + "}", str(val))
    return rendered


def trigger_order_whatsapp_event(event_key: str, order: Order) -> dict:
    """
    Event-driven WhatsApp automation handler:
    1. Respects customer opt-in
    2. Checks enabled rule for business
    3. Checks authorized Meta Cloud API connection
    4. Sends via Graph API or logs transparent manual fallback (never pretends sent)
    """
    if not order.customer.whatsapp_opt_in:
        return {"triggered": False, "reason": "customer_opted_out"}

    ensure_default_automation_rules(order.business)
    rule = WhatsAppAutomationRule.objects.filter(
        business=order.business, event_key=event_key, is_enabled=True
    ).first()
    if not rule:
        return {"triggered": False, "reason": "rule_disabled"}

    message_body = render_order_template(rule.message_template, order)
    recipient = "".join(
        ch for ch in (order.customer.whatsapp_number or order.customer.phone or "") if ch.isdigit()
    )
    if not recipient:
        return {"triggered": False, "reason": "missing_phone"}

    wa = ChannelIntegration.objects.filter(
        business=order.business,
        channel=ChannelIntegration.ChannelType.WHATSAPP_BUSINESS_API,
        is_enabled=True,
        is_authorized=True,
        status=ChannelIntegration.Status.CONNECTED,
    ).first()
    raw_token = decrypt_secret(wa.access_token) if wa else ""

    if wa and wa.phone_number_id and raw_token:
        endpoint = f"{settings.WHATSAPP_API_BASE_URL}/{wa.phone_number_id}/messages"
        payload = json.dumps(
            {
                "messaging_product": "whatsapp",
                "to": recipient,
                "type": "text",
                "text": {"body": message_body},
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
                    business=order.business,
                    order=order,
                    recipient_phone=recipient,
                    delivery_mode=MessageLog.DeliveryMode.WHATSAPP_CLOUD_API,
                    template_name=rule.meta_template_name or event_key,
                    message_body=message_body,
                    external_message_id=ext_id,
                    status="SENT",
                )
                return {"triggered": True, "mode": "WHATSAPP_CLOUD_API", "log_id": str(log.id)}
        except (HTTPError, URLError):
            log = MessageLog.objects.create(
                business=order.business,
                order=order,
                recipient_phone=recipient,
                delivery_mode=MessageLog.DeliveryMode.WHATSAPP_CLOUD_API,
                template_name=rule.meta_template_name or event_key,
                message_body=message_body,
                status="FAILED",
            )
            return {"triggered": False, "mode": "WHATSAPP_CLOUD_API", "log_id": str(log.id)}

    # Not connected — log as PREPARED manual fallback
    log = MessageLog.objects.create(
        business=order.business,
        order=order,
        recipient_phone=recipient,
        delivery_mode=MessageLog.DeliveryMode.MANUAL_SHARE_LINK,
        template_name=rule.meta_template_name or event_key,
        message_body=message_body,
        status="PREPARED",
    )
    return {"triggered": True, "mode": "MANUAL_SHARE_LINK", "log_id": str(log.id)}
