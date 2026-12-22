from datetime import timedelta
from django.conf import settings
from django.utils import timezone
from rest_framework import permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from businesses.models import BusinessMembership
from core.audit import log_audit
from core.permissions import (
    HasBusinessPermission,
    IsBusinessMember,
    IsPlatformAdmin,
    get_request_business,
    is_platform_super_admin,
)
from orders.models import Order
from payments.gateways import PaystackPaymentGateway
from products.models import Product
from .models import BusinessSubscription, SubscriptionInvoice, SubscriptionPlan
from .serializers import (
    BusinessSubscriptionSerializer,
    SubscriptionInvoiceSerializer,
    SubscriptionPlanSerializer,
)


class SubscriptionPlanViewSet(viewsets.ModelViewSet):
    queryset = SubscriptionPlan.objects.all()
    serializer_class = SubscriptionPlanSerializer

    def get_queryset(self):
        if is_platform_super_admin(self.request.user):
            return SubscriptionPlan.objects.all()
        return SubscriptionPlan.objects.filter(is_active=True)

    def get_permissions(self):
        if self.action in ("list", "retrieve"):
            return [permissions.AllowAny()]
        return [IsPlatformAdmin()]


class BusinessSubscriptionViewSet(viewsets.ModelViewSet):
    queryset = BusinessSubscription.objects.select_related("business", "plan").all()
    serializer_class = BusinessSubscriptionSerializer
    permission_classes = [IsPlatformAdmin]
    filterset_fields = ["status", "plan"]

    def _usage_snapshot(self, business):
        month_start = timezone.now().replace(day=1, hour=0, minute=0, second=0, microsecond=0)
        return {
            "products_used": Product.objects.filter(business=business).count(),
            "orders_this_month": Order.objects.filter(
                business=business, created_at__gte=month_start
            ).count(),
            "staff_used": BusinessMembership.objects.filter(
                business=business, is_active=True
            ).count(),
        }

    @action(
        detail=False,
        methods=["get", "patch"],
        url_path="current",
        permission_classes=[IsBusinessMember],
    )
    def current(self, request):
        business = get_request_business(request)
        if not business or not hasattr(business, "subscription"):
            return Response({"detail": "No subscription found."}, status=404)
        sub = business.subscription

        if request.method == "PATCH":
            if not is_platform_super_admin(request.user):
                perm = HasBusinessPermission("subscriptions.manage")()
                if not perm.has_permission(request, self):
                    return Response(
                        {"detail": "Only the Business Owner can change subscription plans."},
                        status=status.HTTP_403_FORBIDDEN,
                    )
            plan_id = request.data.get("plan")
            if plan_id:
                plan = SubscriptionPlan.objects.filter(id=plan_id, is_active=True).first()
                if not plan:
                    return Response({"detail": "Selected plan not found."}, status=404)

                cycle = (request.data.get("billing_cycle") or sub.billing_cycle or "MONTHLY").upper()
                if cycle not in ("MONTHLY", "ANNUAL"):
                    cycle = "MONTHLY"
                now = timezone.now()
                period_days = 365 if cycle == "ANNUAL" else 30
                period_end = now + timedelta(days=period_days)
                bill_amount = (
                    plan.price_annual
                    if cycle == "ANNUAL" and plan.price_annual > 0
                    else (plan.price_monthly * 10 if cycle == "ANNUAL" else plan.price_monthly)
                )

                gateway = PaystackPaymentGateway()
                if bill_amount > 0 and gateway.secret_key:
                    callback = f"{settings.FRONTEND_BASE_URL.rstrip('/')}/dashboard/subscriptions"
                    init = gateway.initialize_subscription_payment(
                        business, request.user.email, plan, callback_url=callback
                    )
                    invoice = SubscriptionInvoice.objects.create(
                        business=business,
                        subscription=sub,
                        plan=plan,
                        amount=bill_amount,
                        currency=plan.currency,
                        billing_cycle=cycle,
                        status=SubscriptionInvoice.Status.PENDING,
                        payment_reference=init.reference,
                        billing_period_start=now,
                        billing_period_end=period_end,
                    )
                    return Response(
                        {
                            "requires_payment": True,
                            "checkout_url": init.checkout_url,
                            "reference": init.reference,
                            "invoice": SubscriptionInvoiceSerializer(invoice).data,
                            "message": init.message,
                            "subscription": self.get_serializer(sub).data,
                        }
                    )

                # Local/dev mode or free plan switch
                sub.plan = plan
                sub.billing_cycle = cycle
                sub.status = BusinessSubscription.Status.ACTIVE
                sub.current_period_start = now
                sub.current_period_end = period_end
                sub.grace_period_ends_at = None
                sub.cancel_at_period_end = False
                sub.save()

                SubscriptionInvoice.objects.create(
                    business=business,
                    subscription=sub,
                    plan=plan,
                    amount=bill_amount,
                    currency=plan.currency,
                    billing_cycle=cycle,
                    status=SubscriptionInvoice.Status.PAID,
                    billing_period_start=now,
                    billing_period_end=period_end,
                    paid_at=now,
                )
                log_audit(
                    "subscription.plan_changed",
                    request=request,
                    business=business,
                    obj=sub,
                    metadata={"plan": plan.slug, "billing_cycle": cycle, "price": str(bill_amount)},
                )

        data = self.get_serializer(sub).data
        data["usage"] = self._usage_snapshot(business)
        return Response(data)

    @action(
        detail=False,
        methods=["get"],
        url_path="invoices",
        permission_classes=[IsBusinessMember],
    )
    def invoices(self, request):
        business = get_request_business(request)
        if is_platform_super_admin(request.user) and not request.headers.get("X-Business-ID"):
            qs = SubscriptionInvoice.objects.select_related("business", "plan").all()
        else:
            qs = SubscriptionInvoice.objects.select_related("business", "plan").filter(
                business=business
            )
        return Response(SubscriptionInvoiceSerializer(qs[:50], many=True).data)

    @action(
        detail=False,
        methods=["post"],
        url_path="cancel",
        permission_classes=[HasBusinessPermission("subscriptions.manage")],
    )
    def cancel(self, request):
        business = get_request_business(request)
        sub = business.subscription
        sub.cancel_at_period_end = True
        sub.save(update_fields=["cancel_at_period_end", "updated_at"])
        log_audit("subscription.cancel_scheduled", request=request, business=business, obj=sub)
        return Response(self.get_serializer(sub).data)
