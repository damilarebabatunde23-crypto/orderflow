from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer
from businesses.models import Business, BusinessMembership
from .models import Notification


def notify_user(
    recipient,
    title: str,
    message: str = "",
    category: str = Notification.Category.SYSTEM,
    business: Business | None = None,
    link_url: str = "",
) -> Notification:
    notif = Notification.objects.create(
        business=business,
        recipient=recipient,
        category=category,
        title=title,
        message=message,
        link_url=link_url,
    )
    try:
        channel_layer = get_channel_layer()
        if channel_layer:
            async_to_sync(channel_layer.group_send)(
                f"user_{recipient.id}",
                {
                    "type": "notification.event",
                    "payload": {
                        "id": str(notif.id),
                        "category": notif.category,
                        "title": notif.title,
                        "message": notif.message,
                        "link_url": notif.link_url,
                        "is_read": notif.is_read,
                        "created_at": notif.created_at.isoformat(),
                    },
                },
            )
    except Exception:
        # Realtime push is best-effort; DB record is always persisted
        pass
    return notif


def notify_business_roles(
    business: Business,
    roles: list[str],
    title: str,
    message: str = "",
    category: str = Notification.Category.SYSTEM,
    link_url: str = "",
) -> list[Notification]:
    memberships = BusinessMembership.objects.select_related("user").filter(
        business=business, is_active=True, role__in=roles
    )
    created = []
    for m in memberships:
        created.append(
            notify_user(
                recipient=m.user,
                title=title,
                message=message,
                category=category,
                business=business,
                link_url=link_url,
            )
        )
    return created
