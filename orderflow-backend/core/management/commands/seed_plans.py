from decimal import Decimal
from django.core.management.base import BaseCommand
from subscriptions.models import SubscriptionPlan


class Command(BaseCommand):
    help = "Idempotently seed the 4 production NGN subscription plans without demo users."

    def handle(self, *args, **options):
        plans_spec = [
            {
                "slug": "free-trial",
                "name": "Free Trial",
                "description": "14-day full access trial for new social-commerce vendors.",
                "currency": "NGN",
                "price_monthly": Decimal("0.00"),
                "trial_days": 14,
                "grace_period_days": 3,
                "max_products": 30,
                "max_orders_per_month": 100,
                "max_staff": 2,
                "has_whatsapp_api": False,
                "has_pdf_reports": True,
                "has_analytics_bi": True,
                "has_custom_domain": False,
            },
            {
                "slug": "starter",
                "name": "Starter",
                "description": "Built for solo Instagram & WhatsApp sellers starting out.",
                "currency": "NGN",
                "price_monthly": Decimal("5000.00"),
                "trial_days": 14,
                "grace_period_days": 5,
                "max_products": 100,
                "max_orders_per_month": 500,
                "max_staff": 3,
                "has_whatsapp_api": False,
                "has_pdf_reports": True,
                "has_analytics_bi": True,
                "has_custom_domain": False,
            },
            {
                "slug": "business",
                "name": "Business",
                "description": "For growing Nigerian brands with staff, riders & profit BI.",
                "currency": "NGN",
                "price_monthly": Decimal("12000.00"),
                "trial_days": 14,
                "grace_period_days": 7,
                "max_products": 1000,
                "max_orders_per_month": 5000,
                "max_staff": 12,
                "has_whatsapp_api": True,
                "has_pdf_reports": True,
                "has_analytics_bi": True,
                "has_custom_domain": True,
            },
            {
                "slug": "premium",
                "name": "Premium",
                "description": "High-volume retail teams needing unlimited scale & priority support.",
                "currency": "NGN",
                "price_monthly": Decimal("25000.00"),
                "trial_days": 14,
                "grace_period_days": 7,
                "max_products": 10000,
                "max_orders_per_month": 50000,
                "max_staff": 50,
                "has_whatsapp_api": True,
                "has_pdf_reports": True,
                "has_analytics_bi": True,
                "has_custom_domain": True,
            },
        ]
        for spec in plans_spec:
            plan, created = SubscriptionPlan.objects.update_or_create(
                slug=spec["slug"], defaults=spec
            )
            action = "Created" if created else "Updated"
            self.stdout.write(self.style.SUCCESS(f"{action} plan: {plan.name} (₦{plan.price_monthly}/mo)"))
