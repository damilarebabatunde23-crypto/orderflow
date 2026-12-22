from decimal import Decimal
from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from rest_framework import status
from rest_framework.test import APITestCase
from businesses.models import Business
from core.models import AuditLog
from products.models import Product

User = get_user_model()


class Phase1FoundationTests(APITestCase):
    def setUp(self):
        reg = self.client.post(
            "/api/v1/auth/register/",
            {
                "email": "lara@larasfashion.ng",
                "password": "StrongPassword123!",
                "first_name": "Lara",
                "last_name": "Adeyemi",
                "role": "BUSINESS_OWNER",
                "business_name": "Lara's Fashion",
                "currency": "NGN",
            },
            format="json",
        )
        self.assertEqual(reg.status_code, status.HTTP_201_CREATED)
        self.owner_access = reg.data["access"]
        self.owner_refresh = reg.data["refresh"]
        self.owner = User.objects.get(email="lara@larasfashion.ng")
        self.business = Business.objects.get(owner=self.owner)

    def auth(self, token):
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")

    def test_argon2_hashing_jwt_rotation_blacklist_and_audit_log(self):
        # Argon2 password hasher is active
        self.assertTrue(self.owner.password.startswith("argon2$"))
        self.assertEqual(self.business.currency, "NGN")
        self.assertEqual(self.business.timezone, "Africa/Lagos")

        # Refresh token rotation returns new access + refresh and blacklists old refresh
        ref_res = self.client.post(
            "/api/v1/auth/refresh/", {"refresh": self.owner_refresh}, format="json"
        )
        self.assertEqual(ref_res.status_code, status.HTTP_200_OK)
        new_access = ref_res.data["access"]
        new_refresh = ref_res.data["refresh"]
        self.assertNotEqual(new_refresh, self.owner_refresh)

        # Old refresh token must now be rejected (blacklisted)
        replay = self.client.post(
            "/api/v1/auth/refresh/", {"refresh": self.owner_refresh}, format="json"
        )
        self.assertEqual(replay.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertIn("error", replay.data)

        # Logout blacklists the rotated refresh token and writes an audit log
        self.auth(new_access)
        logout_res = self.client.post(
            "/api/v1/auth/logout/", {"refresh": new_refresh}, format="json"
        )
        self.assertEqual(logout_res.status_code, status.HTTP_200_OK)
        after_logout = self.client.post(
            "/api/v1/auth/refresh/", {"refresh": new_refresh}, format="json"
        )
        self.assertEqual(after_logout.status_code, status.HTTP_401_UNAUTHORIZED)

        actions = set(
            AuditLog.objects.filter(actor=self.owner).values_list("action", flat=True)
        )
        self.assertIn("auth.register", actions)
        self.assertIn("auth.logout", actions)

    def test_seven_role_rbac_boundaries(self):
        # Upgrade starter staff cap so we can test all 4 employee roles in one workspace
        sub = self.business.subscription
        sub.plan.max_staff = 10
        sub.plan.save()

        self.auth(self.owner_access)
        base_product = Product.objects.create(
            business=self.business,
            name="Ankara Gown",
            base_price=Decimal("25000.00"),
            stock_quantity=15,
        )

        staff_specs = [
            ("manager@larasfashion.ng", "MANAGER"),
            ("sales@larasfashion.ng", "SALES"),
            ("inventory@larasfashion.ng", "INVENTORY"),
            ("rider@larasfashion.ng", "DELIVERY"),
        ]
        tokens = {}
        for email, role in staff_specs:
            self.auth(self.owner_access)
            inv = self.client.post(
                "/api/v1/businesses/invite-staff/",
                {"email": email, "role": role, "password": "StaffPassword123!"},
                format="json",
            )
            self.assertEqual(inv.status_code, status.HTTP_201_CREATED)
            self.client.credentials()
            login = self.client.post(
                "/api/v1/auth/login/",
                {"email": email, "password": "StaffPassword123!"},
                format="json",
            )
            self.assertEqual(login.status_code, status.HTTP_200_OK)
            tokens[role] = login.data["access"]

        # 1. SALES can create orders, CANNOT create products or invite staff
        self.auth(tokens["SALES"])
        sales_prod = self.client.post(
            "/api/v1/products/",
            {"name": "Blocked Product", "base_price": "5000.00", "stock_quantity": 5},
            format="json",
        )
        self.assertEqual(sales_prod.status_code, status.HTTP_403_FORBIDDEN)

        sales_order = self.client.post(
            "/api/v1/orders/",
            {
                "customer_name": "Chioma Nwosu",
                "customer_phone": "+2348011122233",
                "channel": "WHATSAPP",
                "delivery_address": "12 Admiralty Way, Lekki",
                "items": [{"product": str(base_product.id), "quantity": 1}],
            },
            format="json",
        )
        self.assertEqual(sales_order.status_code, status.HTTP_201_CREATED)
        order_id = sales_order.data["id"]

        # 2. INVENTORY can create products & adjust stock, CANNOT create orders
        self.auth(tokens["INVENTORY"])
        inv_prod = self.client.post(
            "/api/v1/products/",
            {"name": "Aso-Oke Gele", "base_price": "15000.00", "stock_quantity": 20},
            format="json",
        )
        self.assertEqual(inv_prod.status_code, status.HTTP_201_CREATED)
        inv_order = self.client.post(
            "/api/v1/orders/",
            {
                "customer_name": "Tunde",
                "customer_phone": "+2348099988877",
                "items": [{"product": str(base_product.id), "quantity": 1}],
            },
            format="json",
        )
        self.assertEqual(inv_order.status_code, status.HTTP_403_FORBIDDEN)

        # 3. DELIVERY can update delivery status, CANNOT create products or orders
        self.auth(tokens["DELIVERY"])
        deliv_upd = self.client.patch(
            f"/api/v1/orders/{order_id}/update-delivery/",
            {"courier_name": "GIG Logistics", "tracking_number": "GIG-101", "mark_shipped": True},
            format="json",
        )
        self.assertEqual(deliv_upd.status_code, status.HTTP_200_OK)
        deliv_prod = self.client.post(
            "/api/v1/products/",
            {"name": "Nope", "base_price": "1000.00", "stock_quantity": 1},
            format="json",
        )
        self.assertEqual(deliv_prod.status_code, status.HTTP_403_FORBIDDEN)

        # 4. MANAGER can manage products & orders, CANNOT invite employees
        self.auth(tokens["MANAGER"])
        mgr_invite = self.client.post(
            "/api/v1/businesses/invite-staff/",
            {"email": "extra@larasfashion.ng", "role": "SALES"},
            format="json",
        )
        self.assertEqual(mgr_invite.status_code, status.HTTP_403_FORBIDDEN)

    def test_error_envelope_openapi_schema_and_file_validation(self):
        # OpenAPI schema generates cleanly
        schema_res = self.client.get("/api/v1/schema/")
        self.assertEqual(schema_res.status_code, status.HTTP_200_OK)

        # Validation error uses standardized envelope
        bad_reg = self.client.post(
            "/api/v1/auth/register/",
            {"email": "not-an-email", "password": "short"},
            format="json",
        )
        self.assertEqual(bad_reg.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(bad_reg.data["error"]["code"], "validation_error")
        self.assertIn("email", bad_reg.data["error"]["fields"])

        # Malicious non-image upload is rejected by Pillow image validator
        self.auth(self.owner_access)
        fake_img = SimpleUploadedFile(
            "exploit.png", b"<?php echo 'not an image'; ?>", content_type="image/png"
        )
        upload_res = self.client.patch(
            "/api/v1/businesses/current/", {"logo": fake_img}, format="multipart"
        )
        self.assertEqual(upload_res.status_code, status.HTTP_400_BAD_REQUEST)
