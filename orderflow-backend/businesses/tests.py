import io
import json
from decimal import Decimal
from django.core.files.uploadedfile import SimpleUploadedFile
from PIL import Image
from rest_framework import status
from rest_framework.test import APITestCase
from businesses.models import Business, BusinessMembership
from core.models import AuditLog


def make_png_file(name="logo.png") -> SimpleUploadedFile:
    buf = io.BytesIO()
    Image.new("RGB", (64, 64), color=(109, 40, 217)).save(buf, format="PNG")
    buf.seek(0)
    return SimpleUploadedFile(name, buf.read(), content_type="image/png")


class Phase2OnboardingAndEmployeesTests(APITestCase):
    def setUp(self):
        res1 = self.client.post(
            "/api/v1/auth/register/",
            {
                "email": "amina@aminascents.ng",
                "password": "StrongPassword123!",
                "first_name": "Amina",
                "last_name": "Bello",
                "role": "BUSINESS_OWNER",
                "business_name": "Amina Scents",
                "currency": "NGN",
            },
            format="json",
        )
        self.assertEqual(res1.status_code, status.HTTP_201_CREATED)
        self.token_1 = res1.data["access"]
        self.business_1 = Business.objects.get(owner__email="amina@aminascents.ng")

        res2 = self.client.post(
            "/api/v1/auth/register/",
            {
                "email": "tolu@tolubakes.ng",
                "password": "StrongPassword123!",
                "first_name": "Tolu",
                "last_name": "Ojo",
                "role": "BUSINESS_OWNER",
                "business_name": "Tolu Bakes",
                "currency": "NGN",
            },
            format="json",
        )
        self.assertEqual(res2.status_code, status.HTTP_201_CREATED)
        self.token_2 = res2.data["access"]
        self.business_2 = Business.objects.get(owner__email="tolu@tolubakes.ng")

    def auth(self, token):
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")

    def test_slug_availability_and_suggestions(self):
        self.auth(self.token_1)
        # Unused slug is available
        unused = self.client.get("/api/v1/businesses/check-slug/?slug=laras-fashion")
        self.assertEqual(unused.status_code, status.HTTP_200_OK)
        self.assertTrue(unused.data["available"])
        self.assertEqual(unused.data["slug"], "laras-fashion")

        # Own current slug is reported available to same owner
        own = self.client.get(f"/api/v1/businesses/check-slug/?slug={self.business_1.slug}")
        self.assertTrue(own.data["available"])

        # Another business's slug is unavailable and returns a clean suggestion
        taken = self.client.get(f"/api/v1/businesses/check-slug/?slug={self.business_2.slug}")
        self.assertFalse(taken.data["available"])
        self.assertEqual(taken.data["suggestion"], f"{self.business_2.slug}-2")

    def test_complete_onboarding_with_logo_socials_and_delivery_sync(self):
        self.auth(self.token_1)
        self.assertFalse(self.business_1.onboarding_completed)

        logo = make_png_file("amina-logo.png")
        social_links = json.dumps(
            {"tiktok": "@aminascents", "facebook": "facebook.com/aminascents"}
        )
        delivery_prefs = json.dumps(
            {
                "offers_pickup": True,
                "pickup_address": "15 Wuse Zone 4, Abuja",
                "offers_nationwide_delivery": True,
                "default_within_city_fee": 2500,
                "default_interstate_fee": 5500,
                "free_delivery_threshold": 60000,
                "estimated_delivery_window": "1-2 business days",
            }
        )

        res = self.client.post(
            "/api/v1/businesses/complete-onboarding/",
            {
                "name": "Amina Luxury Scents",
                "slug": "amina-luxury-scents",
                "category": "Perfumes & Fragrances",
                "description": "Authentic Arabian & French niche perfumes in Abuja.",
                "phone": "+2348031234567",
                "email": "orders@aminascents.ng",
                "address": "15 Wuse Zone 4",
                "state": "FCT - Abuja",
                "city": "Wuse",
                "currency": "NGN",
                "timezone": "Africa/Lagos",
                "whatsapp_number": "2348031234567",
                "instagram_handle": "@aminascents.ng",
                "social_links": social_links,
                "delivery_preferences": delivery_prefs,
                "logo": logo,
            },
            format="multipart",
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertTrue(res.data["onboarding_completed"])
        self.assertEqual(res.data["slug"], "amina-luxury-scents")
        self.assertEqual(res.data["state"], "FCT - Abuja")
        self.assertEqual(res.data["social_links"]["tiktok"], "@aminascents")
        self.assertTrue(bool(res.data["resolved_logo_url"]))

        # Verify StorefrontConfig delivery fees synced from onboarding preferences
        self.business_1.refresh_from_db()
        self.assertEqual(
            self.business_1.storefront.delivery_fee_flat, Decimal("2500.00")
        )
        self.assertEqual(
            self.business_1.storefront.free_delivery_threshold, Decimal("60000.00")
        )

        self.assertTrue(
            AuditLog.objects.filter(
                business=self.business_1, action="business.onboarding_completed"
            ).exists()
        )

    def test_employee_lifecycle_role_updates_and_owner_protection(self):
        sub = self.business_1.subscription
        sub.plan.max_staff = 10
        sub.plan.save()

        self.auth(self.token_1)
        inv = self.client.post(
            "/api/v1/businesses/invite-staff/",
            {
                "email": "kemi@aminascents.ng",
                "first_name": "Kemi",
                "last_name": "Sule",
                "phone": "+2348055566677",
                "role": "SALES",
                "password": "StaffPassword123!",
            },
            format="json",
        )
        self.assertEqual(inv.status_code, status.HTTP_201_CREATED)
        membership_id = inv.data["id"]
        self.assertEqual(inv.data["role"], "SALES")
        self.assertIn("orders.create", inv.data["permissions"])
        self.assertNotIn("products.manage", inv.data["permissions"])

        # Promote Kemi from SALES to MANAGER
        promote = self.client.patch(
            f"/api/v1/businesses/staff/{membership_id}/",
            {"role": "MANAGER"},
            format="json",
        )
        self.assertEqual(promote.status_code, status.HTTP_200_OK)
        self.assertEqual(promote.data["role"], "MANAGER")
        self.assertIn("products.manage", promote.data["permissions"])

        # Manager still cannot modify or invite staff
        self.client.credentials()
        mgr_login = self.client.post(
            "/api/v1/auth/login/",
            {"email": "kemi@aminascents.ng", "password": "StaffPassword123!"},
            format="json",
        )
        self.auth(mgr_login.data["access"])
        forbidden_patch = self.client.patch(
            f"/api/v1/businesses/staff/{membership_id}/",
            {"role": "INVENTORY"},
            format="json",
        )
        self.assertEqual(forbidden_patch.status_code, status.HTTP_403_FORBIDDEN)

        # Owner cannot delete or demote their own OWNER membership
        self.auth(self.token_1)
        owner_membership = BusinessMembership.objects.get(
            business=self.business_1, role=BusinessMembership.Role.OWNER
        )
        owner_del = self.client.delete(
            f"/api/v1/businesses/staff/{owner_membership.id}/"
        )
        self.assertEqual(owner_del.status_code, status.HTTP_400_BAD_REQUEST)

        # Deactivate & remove staff cleanly
        deact = self.client.patch(
            f"/api/v1/businesses/staff/{membership_id}/",
            {"is_active": False},
            format="json",
        )
        self.assertEqual(deact.status_code, status.HTTP_200_OK)
        self.assertFalse(deact.data["is_active"])

        rem = self.client.delete(f"/api/v1/businesses/staff/{membership_id}/")
        self.assertEqual(rem.status_code, status.HTTP_204_NO_CONTENT)
