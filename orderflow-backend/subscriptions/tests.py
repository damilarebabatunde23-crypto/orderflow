from datetime import timedelta
from decimal import Decimal
from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase
from businesses.models import Business
from subscriptions.models import BusinessSubscription, SubscriptionInvoice, SubscriptionPlan
from subscriptions.tasks import process_subscription_expirations

User = get_user_model()


class Phase10SubscriptionsTests(APITestCase):
    def setUp(self):
        reg = self.client.post(
            "/api/v1/auth/register/",
            {
                "email": "sub.owner@orderflowng.test",
                "password": "Password123!",
                "first_name": "Sade",
                "last_name": "Akin",
                "role": "BUSINESS_OWNER",
                "business_name": "Sade Boutique NG",
                "currency": "NGN",
            },
            format="json",
        )
        self.assertEqual(reg.status_code, status.HTTP_201_CREATED)
        self.owner_token = reg.data["access"]
        self.business = Business.objects.get(owner__email="sub.owner@orderflowng.test")

        self.admin = User.objects.create_user(
            username="sub_superadmin",
            email="superadmin.sub@orderflowng.test",
            password="AdminPassword123!",
            role=User.Role.PLATFORM_ADMIN,
            is_staff=True,
            is_superuser=True,
        )
        self.admin_token = self.client.post(
            "/api/v1/auth/login/",
            {"email": "superadmin.sub@orderflowng.test", "password": "AdminPassword123!"},
            format="json",
        ).data["access"]

    def auth(self, token):
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")

    def test_admin_configurable_plans_upgrade_invoice_and_grace_period_task(self):
        # Super Admin creates Business NG plan (database-driven price)
        self.auth(self.admin_token)
        plan_res = self.client.post(
            "/api/v1/subscription-plans/",
            {
                "name": "Business NG",
                "slug": "business-ng",
                "currency": "NGN",
                "price_monthly": "12000.00",
                "price_annual": "120000.00",
                "trial_days": 14,
                "grace_period_days": 5,
                "max_products": 500,
                "max_orders_per_month": 2000,
                "max_staff": 10,
                "has_whatsapp_api": True,
                "has_pdf_reports": True,
                "has_analytics_bi": True,
                "is_active": True,
            },
            format="json",
        )
        self.assertEqual(plan_res.status_code, status.HTTP_201_CREATED)
        biz_plan_id = plan_res.data["id"]

        # Business Owner views current subscription with live usage
        self.auth(self.owner_token)
        curr = self.client.get("/api/v1/subscriptions/current/")
        self.assertEqual(curr.status_code, status.HTTP_200_OK)
        self.assertIn("usage", curr.data)

        # Business Owner upgrades to Business NG -> creates PAID invoice
        upg = self.client.patch(
            "/api/v1/subscriptions/current/", {"plan": biz_plan_id}, format="json"
        )
        self.assertEqual(upg.status_code, status.HTTP_200_OK)
        self.assertEqual(upg.data["status"], "ACTIVE")
        self.assertEqual(upg.data["plan_detail"]["slug"], "business-ng")

        inv_res = self.client.get("/api/v1/subscriptions/invoices/")
        self.assertEqual(inv_res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(inv_res.data), 1)
        self.assertEqual(Decimal(inv_res.data[0]["amount"]), Decimal("12000.00"))

        # Simulate elapsed billing period -> Celery task moves to GRACE_PERIOD
        sub = self.business.subscription
        sub.current_period_end = timezone.now() - timedelta(hours=2)
        sub.save()
        res1 = process_subscription_expirations()
        self.assertEqual(res1["entered_grace"], 1)
        sub.refresh_from_db()
        self.assertEqual(sub.status, BusinessSubscription.Status.GRACE_PERIOD)

        # Simulate elapsed grace period -> moves to EXPIRED
        sub.grace_period_ends_at = timezone.now() - timedelta(hours=1)
        sub.save()
        res2 = process_subscription_expirations()
        self.assertEqual(res2["expired"], 1)
        sub.refresh_from_db()
        self.assertEqual(sub.status, BusinessSubscription.Status.EXPIRED)

        # Switch to ANNUAL billing cycle -> invoices ₦120,000.00 for 365 days
        ann = self.client.patch(
            "/api/v1/subscriptions/current/",
            {"plan": biz_plan_id, "billing_cycle": "ANNUAL"},
            format="json",
        )
        self.assertEqual(ann.status_code, status.HTTP_200_OK)
        self.assertEqual(ann.data["billing_cycle"], "ANNUAL")
        self.assertEqual(ann.data["status"], "ACTIVE")
        latest_inv = SubscriptionInvoice.objects.filter(
            business=self.business, billing_cycle="ANNUAL"
        ).first()
        self.assertIsNotNone(latest_inv)
        self.assertEqual(latest_inv.amount, Decimal("120000.00"))
