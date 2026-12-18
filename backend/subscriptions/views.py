from django.conf import settings
from rest_framework import permissions, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from orderflow.permissions import IsBusinessMember, IsPlatformAdmin, get_request_business
from payments.gateways import PaystackPaymentGateway
from .models import BusinessSubscription, SubscriptionPlan
from .serializers import BusinessSubscriptionSerializer, SubscriptionPlanSerializer


class SubscriptionPlanViewSet(viewsets.ModelViewSet):
    queryset = SubscriptionPlan.objects.filter(is_active=True)
    serializer_class = SubscriptionPlanSerializer

    def get_permissions(self):
        if self.action in ("list", "retrieve"):
            return [permissions.AllowAny()]
        return [IsPlatformAdmin()]


class BusinessSubscriptionViewSet(viewsets.ModelViewSet):
    queryset = BusinessSubscription.objects.select_related("business", "plan").all()
    serializer_class = BusinessSubscriptionSerializer
    permission_classes = [IsPlatformAdmin]
    filterset_fields = ["status", "plan"]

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
            plan_id = request.data.get("plan")
            if plan_id:
                plan = SubscriptionPlan.objects.filter(id=plan_id, is_active=True).first()
                if plan:
                    # If paid plan and Paystack is configured, return checkout URL
                    gateway = PaystackPaymentGateway()
                    if plan.price_monthly > 0 and gateway.secret_key:
                        callback = f"{settings.FRONTEND_BASE_URL.rstrip('/')}/dashboard/settings"
                        init = gateway.initialize_subscription_payment(
                            business, request.user.email, plan, callback_url=callback
                        )
                        return Response(
                            {
                                "requires_payment": True,
                                "checkout_url": init.checkout_url,
                                "reference": init.reference,
                                "message": init.message,
                                "subscription": self.get_serializer(sub).data,
                            }
                        )
                    sub.plan = plan
                    sub.status = BusinessSubscription.Status.ACTIVE
                    sub.save()
        return Response(self.get_serializer(sub).data)
