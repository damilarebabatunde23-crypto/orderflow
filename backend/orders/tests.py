from decimal import Decimal
from django.contrib.auth import get_user_model
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase
from businesses.models import Business, BusinessMembership
from categories.models import Category
from products.models import Product
from storefronts.models import StorefrontConfig

User = get_user_model()


class OrderFlowAPITestSuite(APITestCase):
    def setUp(self):
        # Register Business A via API
        res_a = self.client.post(
            "/api/auth/register/",
            {
                "email": "alpha@shop.test",
                "password": "Password123!",
                "first_name": "Alpha",
                "last_name": "Owner",
                "role": "BUSINESS_OWNER",
                "business_name": "Alpha Store",
                "whatsapp_number": "15551110001",
            },
            format="json",
        )
        self.assertEqual(res_a.status_code, status.HTTP_201_CREATED)
        self.token_a = res_a.data["access"]
        self.business_a = Business.objects.get(owner__email="alpha@shop.test")

        # Register Business B via API
        res_b = self.client.post(
            "/api/auth/register/",
            {
                "email": "beta@shop.test",
                "password": "Password123!",
                "first_name": "Beta",
                "last_name": "Owner",
                "role": "BUSINESS_OWNER",
                "business_name": "Beta Store",
            },
            format="json",
        )
        self.assertEqual(res_b.status_code, status.HTTP_201_CREATED)
        self.token_b = res_b.data["access"]
        self.business_b = Business.objects.get(owner__email="beta@shop.test")

        # Create Platform Admin
        self.admin = User.objects.create_user(
            username="admin_test",
            email="admin@orderflow.test",
            password="AdminPassword123!",
            role=User.Role.PLATFORM_ADMIN,
            is_staff=True,
            is_superuser=True,
        )
        login_admin = self.client.post(
            "/api/auth/login/",
            {"email": "admin@orderflow.test", "password": "AdminPassword123!"},
            format="json",
        )
        self.token_admin = login_admin.data["access"]

    def auth(self, token):
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")

    def test_multi_tenant_isolation(self):
        self.auth(self.token_a)
        p_res = self.client.post(
            "/api/products/",
            {
                "name": "Alpha Exclusive Bag",
                "base_price": "100.00",
                "discount_type": "PERCENTAGE",
                "discount_value": "10.00",
                "stock_quantity": 10,
            },
            format="json",
        )
        self.assertEqual(p_res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(Decimal(p_res.data["effective_price"]), Decimal("90.00"))
        prod_id = p_res.data["id"]

        # Seller B must not see Seller A's product
        self.auth(self.token_b)
        list_b = self.client.get("/api/products/")
        self.assertEqual(list_b.status_code, status.HTTP_200_OK)
        self.assertEqual(list_b.data["count"], 0)

        detail_b = self.client.get(f"/api/products/{prod_id}/")
        self.assertEqual(detail_b.status_code, status.HTTP_404_NOT_FOUND)

    def test_order_lifecycle_payment_sync_and_receipt_pdf(self):
        self.auth(self.token_a)
        product = Product.objects.create(
            business=self.business_a,
            name="Silk Scarf",
            base_price=Decimal("50.00"),
            stock_quantity=8,
        )

        # Create manual WhatsApp order
        order_res = self.client.post(
            "/api/orders/",
            {
                "customer_name": "Jane Buyer",
                "customer_phone": "+15559990001",
                "channel": "WHATSAPP",
                "delivery_fee": "5.00",
                "delivery_address": "123 Main St",
                "items": [{"product": str(product.id), "quantity": 2}],
            },
            format="json",
        )
        self.assertEqual(order_res.status_code, status.HTTP_201_CREATED)
        order_id = order_res.data["id"]
        self.assertEqual(Decimal(order_res.data["total_amount"]), Decimal("105.00"))
        self.assertEqual(order_res.data["payment_status"], "UNPAID")

        # Verify stock deducted
        product.refresh_from_db()
        self.assertEqual(product.stock_quantity, 6)

        # Record partial payment -> PARTIAL
        pay1 = self.client.post(
            "/api/payments/",
            {"order": order_id, "amount": "55.00", "method": "BANK_TRANSFER", "status": "COMPLETED"},
            format="json",
        )
        self.assertEqual(pay1.status_code, status.HTTP_201_CREATED)
        o_check = self.client.get(f"/api/orders/{order_id}/")
        self.assertEqual(o_check.data["payment_status"], "PARTIAL")
        self.assertEqual(Decimal(o_check.data["balance_due"]), Decimal("50.00"))

        # Record remaining payment -> PAID
        self.client.post(
            "/api/payments/",
            {"order": order_id, "amount": "50.00", "method": "CASH", "status": "COMPLETED"},
            format="json",
        )
        o_check2 = self.client.get(f"/api/orders/{order_id}/")
        self.assertEqual(o_check2.data["payment_status"], "PAID")
        self.assertEqual(Decimal(o_check2.data["balance_due"]), Decimal("0.00"))

        # Update order status
        st_res = self.client.patch(
            f"/api/orders/{order_id}/update-status/",
            {"status": "COMPLETED", "note": "Delivered to door"},
            format="json",
        )
        self.assertEqual(st_res.status_code, status.HTTP_200_OK)
        self.assertEqual(st_res.data["status"], "COMPLETED")

        # Generate PDF receipt
        pdf_res = self.client.get(f"/api/orders/{order_id}/receipt/")
        self.assertEqual(pdf_res.status_code, status.HTTP_200_OK)
        self.assertEqual(pdf_res["Content-Type"], "application/pdf")
        self.assertTrue(pdf_res.content.startswith(b"%PDF"))

        # WhatsApp confirmation returns compliant manual share link when Cloud API not authorized
        wa_res = self.client.post(
            "/api/integrations/send-order-confirmation/",
            {"order": order_id},
            format="json",
        )
        self.assertEqual(wa_res.status_code, status.HTTP_200_OK)
        self.assertEqual(wa_res.data["mode"], "MANUAL_SHARE_LINK")
        self.assertFalse(wa_res.data["sent"])
        self.assertIn("https://wa.me/", wa_res.data["whatsapp_link"])

    def test_public_storefront_catalogue_and_checkout(self):
        Product.objects.create(
            business=self.business_a,
            name="Leather Wallet",
            base_price=Decimal("60.00"),
            stock_quantity=15,
            is_active=True,
        )
        self.client.credentials()  # Anonymous customer
        sf_res = self.client.get(f"/api/storefronts/{self.business_a.slug}/")
        self.assertEqual(sf_res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(sf_res.data["products"]), 1)
        prod_id = sf_res.data["products"][0]["id"]

        # Checkout with 2 items ($120 >= $100 free delivery threshold)
        checkout = self.client.post(
            f"/api/storefronts/{self.business_a.slug}/checkout/",
            {
                "customer_name": "Storefront Shopper",
                "customer_phone": "+15557778888",
                "delivery_address": "99 Market Rd",
                "items": [{"product": prod_id, "quantity": 2}],
            },
            format="json",
        )
        self.assertEqual(checkout.status_code, status.HTTP_201_CREATED)
        self.assertEqual(checkout.data["channel"], "STOREFRONT")
        self.assertEqual(Decimal(checkout.data["delivery_fee"]), Decimal("0.00"))
        self.assertEqual(Decimal(checkout.data["total_amount"]), Decimal("120.00"))

    def test_analytics_exports_and_admin_permissions(self):
        # Seller can access dashboard, CSV, and PDF exports
        self.auth(self.token_a)
        dash = self.client.get("/api/analytics/dashboard/")
        self.assertEqual(dash.status_code, status.HTTP_200_OK)
        self.assertIn("kpis", dash.data)

        csv_res = self.client.get("/api/analytics/export/csv/?type=sales")
        self.assertEqual(csv_res.status_code, status.HTTP_200_OK)
        self.assertIn("text/csv", csv_res["Content-Type"])

        pdf_res = self.client.get("/api/analytics/export/pdf/")
        self.assertEqual(pdf_res.status_code, status.HTTP_200_OK)
        self.assertTrue(pdf_res.content.startswith(b"%PDF"))

        # Seller is forbidden from Platform Admin endpoints
        admin_denied = self.client.get("/api/admin/overview/")
        self.assertEqual(admin_denied.status_code, status.HTTP_403_FORBIDDEN)

        # Platform Admin can access overview and suspend business
        self.auth(self.token_admin)
        admin_ok = self.client.get("/api/admin/overview/")
        self.assertEqual(admin_ok.status_code, status.HTTP_200_OK)
        self.assertGreaterEqual(admin_ok.data["total_businesses"], 2)

    def test_promos_public_tracking_my_orders_dispatch_and_tax(self):
        self.auth(self.token_a)
        # Set 10% tax rate on Business A
        biz_patch = self.client.patch(
            "/api/businesses/current/", {"tax_rate": "10.00", "currency": "USD"}, format="json"
        )
        self.assertEqual(biz_patch.status_code, status.HTTP_200_OK)

        # Create a 20% promo code
        promo_res = self.client.post(
            "/api/promo-codes/",
            {"code": "VIP20", "discount_type": "PERCENTAGE", "discount_value": "20.00"},
            format="json",
        )
        self.assertEqual(promo_res.status_code, status.HTTP_201_CREATED)

        product = Product.objects.create(
            business=self.business_a,
            name="Designer Clutch",
            base_price=Decimal("100.00"),
            stock_quantity=10,
        )

        # Anonymous storefront checkout with VIP20 promo ($100 - $20 = $80; +10% tax = $88)
        self.client.credentials()
        val_res = self.client.post(
            "/api/promo-codes/validate/",
            {"business_slug": self.business_a.slug, "code": "VIP20", "subtotal": "100.00"},
            format="json",
        )
        self.assertEqual(val_res.status_code, status.HTTP_200_OK)
        self.assertEqual(Decimal(val_res.data["discount_amount"]), Decimal("20.00"))

        checkout = self.client.post(
            f"/api/storefronts/{self.business_a.slug}/checkout/",
            {
                "customer_name": "Nina Buyer",
                "customer_phone": "+15554443333",
                "delivery_address": "500 Broadway, NY",
                "promo_code": "VIP20",
                "items": [{"product": str(product.id), "quantity": 1}],
            },
            format="json",
        )
        self.assertEqual(checkout.status_code, status.HTTP_201_CREATED)
        order_num = checkout.data["order_number"]
        order_id = checkout.data["id"]
        self.assertEqual(Decimal(checkout.data["discount_total"]), Decimal("20.00"))
        self.assertEqual(Decimal(checkout.data["tax_amount"]), Decimal("8.00"))
        self.assertEqual(Decimal(checkout.data["total_amount"]), Decimal("88.00"))

        # Public Order Tracking + Public Receipt PDF
        track = self.client.get(f"/api/track/{order_num}/")
        self.assertEqual(track.status_code, status.HTTP_200_OK)
        self.assertEqual(track.data["order_number"], order_num)

        pub_pdf = self.client.get(f"/api/track/{order_num}/receipt/")
        self.assertEqual(pub_pdf.status_code, status.HTTP_200_OK)
        self.assertTrue(pub_pdf.content.startswith(b"%PDF"))

        # Customer "My Orders" Lookup
        my_orders = self.client.post(
            f"/api/storefronts/{self.business_a.slug}/my-orders/",
            {"contact": "+15554443333"},
            format="json",
        )
        self.assertEqual(my_orders.status_code, status.HTTP_200_OK)
        self.assertEqual(len(my_orders.data), 1)

        # Courier Dispatch & Packing Slip PDF (as Seller A)
        self.auth(self.token_a)
        dispatch = self.client.patch(
            f"/api/orders/{order_id}/update-delivery/",
            {"courier_name": "DHL Express", "tracking_number": "DHL-9988", "mark_shipped": True},
            format="json",
        )
        self.assertEqual(dispatch.status_code, status.HTTP_200_OK)
        self.assertEqual(dispatch.data["status"], "SHIPPED")
        self.assertEqual(dispatch.data["courier_name"], "DHL Express")

        slip = self.client.get(f"/api/orders/{order_id}/packing-slip/")
        self.assertEqual(slip.status_code, status.HTTP_200_OK)
        self.assertTrue(slip.content.startswith(b"%PDF"))
