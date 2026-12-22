from django.utils import timezone
from rest_framework.exceptions import APIException


class PlanLimitExceeded(APIException):
    status_code = 402
    default_detail = "You have reached your current subscription plan limit. Please upgrade your plan."
    default_code = "plan_limit_exceeded"


def _get_plan(business):
    sub = getattr(business, "subscription", None)
    return sub.plan if sub and sub.plan else None


def check_product_limit(business):
    plan = _get_plan(business)
    if not plan:
        return
    current_count = business.products.count()
    if current_count >= plan.max_products:
        raise PlanLimitExceeded(
            f"Your {plan.name} plan allows up to {plan.max_products} products. "
            "Upgrade your plan in Settings & Team to add more."
        )


def check_monthly_order_limit(business):
    plan = _get_plan(business)
    if not plan:
        return
    now = timezone.now()
    month_start = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    monthly_orders = business.orders.filter(created_at__gte=month_start).count()
    if monthly_orders >= plan.max_orders_per_month:
        raise PlanLimitExceeded(
            f"Your {plan.name} plan allows up to {plan.max_orders_per_month} orders per month. "
            "Upgrade your plan in Settings & Team to continue receiving orders."
        )


def check_staff_limit(business):
    plan = _get_plan(business)
    if not plan:
        return
    active_staff = business.memberships.filter(is_active=True).count()
    if active_staff >= plan.max_staff:
        raise PlanLimitExceeded(
            f"Your {plan.name} plan allows up to {plan.max_staff} team seats. "
            "Upgrade your plan in Settings & Team to invite more staff."
        )
