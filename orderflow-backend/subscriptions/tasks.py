from datetime import timedelta
from celery import shared_task
from django.utils import timezone
from notifications.models import Notification
from notifications.services import notify_business_roles
from .models import BusinessSubscription


@shared_task
def process_subscription_expirations() -> dict:
    """
    Moves elapsed TRIAL / ACTIVE subscriptions into GRACE_PERIOD (notifying owners)
    and moves elapsed GRACE_PERIOD subscriptions into EXPIRED.
    """
    now = timezone.now()
    entered_grace = 0
    expired_count = 0

    due_subs = BusinessSubscription.objects.select_related("business", "plan").filter(
        status__in=[BusinessSubscription.Status.TRIAL, BusinessSubscription.Status.ACTIVE],
        current_period_end__lt=now,
    )
    for sub in due_subs:
        if sub.cancel_at_period_end:
            sub.status = BusinessSubscription.Status.CANCELLED
            sub.save(update_fields=["status", "updated_at"])
            expired_count += 1
            continue

        grace_days = max(1, sub.plan.grace_period_days or 5)
        sub.status = BusinessSubscription.Status.GRACE_PERIOD
        sub.grace_period_ends_at = now + timedelta(days=grace_days)
        sub.save(update_fields=["status", "grace_period_ends_at", "updated_at"])
        entered_grace += 1
        notify_business_roles(
            sub.business,
            ["OWNER"],
            title="Subscription Grace Period Started",
            message=(
                f"Your {sub.plan.name} plan expired. Renew within {grace_days} days "
                "to avoid workspace interruption."
            ),
            category=Notification.Category.SYSTEM,
            link_url="/dashboard/subscriptions",
        )

    elapsed_grace = BusinessSubscription.objects.select_related("business", "plan").filter(
        status=BusinessSubscription.Status.GRACE_PERIOD,
        grace_period_ends_at__lt=now,
    )
    for sub in elapsed_grace:
        sub.status = BusinessSubscription.Status.EXPIRED
        sub.save(update_fields=["status", "updated_at"])
        expired_count += 1
        notify_business_roles(
            sub.business,
            ["OWNER"],
            title="Subscription Expired",
            message=f"Your {sub.plan.name} plan has expired. Please renew to restore full access.",
            category=Notification.Category.SYSTEM,
            link_url="/dashboard/subscriptions",
        )

    return {"entered_grace": entered_grace, "expired": expired_count}
