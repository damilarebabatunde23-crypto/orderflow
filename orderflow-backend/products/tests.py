import io
from decimal import Decimal
from django.core.files.uploadedfile import SimpleUploadedFile
from PIL import Image
from rest_framework import status
from rest_framework.test import APITestCase
from businesses.models import Business
from orders.models import OrderItem
from products.models import Product, StockMovement


def make_png(name="item.png", rgb=(124, 58, 237)) -> SimpleUploadedFile:
    buf = io.BytesIO()
    Image.new("RGB", (80, 80), color=rgb).save(buf, format="PNG")
    buf.seek(0)
    return SimpleUploadedFile(name, buf.read(), content_type="image/png")


class Phase3CatalogAndInventoryTests(APITestCase):
    def setUp(self):
        reg = self.client.post(
            "/api/v1/auth/register/",
            {
                "email": "zainab@zainabcosmetics.ng",
                "password": "StrongPassword123!",
                "first_name": "Zainab",
                "last_name": "Musa",
                "role": "BUSINESS_OWNER",
                "business_name": "Zainab Cosmetics",
                "currency": "NGN",
            },
            format="json",
        )
        self.assertEqual(reg.status_code, status.HTTP_201_CREATED)
        self.owner_token = reg.data["access"]
        self.business = Business.objects.get(owner__email="zainab@zainabcosmetics.ng")
        sub = self.business.subscription
        sub.plan.max_staff = 10
        sub.plan.save()

    def auth(self, token):
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")

    def test_product_cogs_margin_variations_and_initial_stock_ledger(self):
        self.auth(self.owner_token)
        cat_res = self.client.post(
            "/api/v1/categories/",
            {"name": "Body Oils & Serums", "description": "Organic glow oils"},
            format="json",
        )
        self.assertEqual(cat_res.status_code, status.HTTP_201_CREATED)
        cat_id = cat_res.data["id"]

        prod_res = self.client.post(
            "/api/v1/products/",
            {
                "name": "Shea Glow Elixir",
                "category": cat_id,
                "sku": "ZC-OIL-001",
                "base_price": "15000.00",
                "cost_price": "9000.00",
                "stock_quantity": 20,
                "low_stock_threshold": 5,
                "is_featured": True,
                "variations": [
                    {
                        "name": "Size",
                        "option_value": "100ml",
                        "sku": "ZC-OIL-100",
                        "price_adjustment": "0.00",
                        "stock_quantity": 12,
                    },
                    {
                        "name": "Size",
                        "option_value": "200ml",
                        "sku": "ZC-OIL-200",
                        "price_adjustment": "8000.00",
                        "cost_price": "14000.00",
                        "stock_quantity": 8,
                    },
                ],
            },
            format="json",
        )
        self.assertEqual(prod_res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(Decimal(prod_res.data["unit_profit"]), Decimal("6000.00"))
        self.assertEqual(Decimal(prod_res.data["profit_margin_pct"]), Decimal("40.0"))

        # Verify INITIAL stock movements logged for product + 2 variations
        movements = StockMovement.objects.filter(product_id=prod_res.data["id"])
        self.assertEqual(movements.count(), 3)
        self.assertTrue(all(m.reason == "INITIAL" for m in movements))

    def test_multi_image_upload_primary_switch_and_delete(self):
        self.auth(self.owner_token)
        p = Product.objects.create(
            business=self.business,
            name="Oud Perfume Oil",
            base_price=Decimal("30000.00"),
            cost_price=Decimal("18000.00"),
            stock_quantity=10,
        )

        img1 = self.client.post(
            f"/api/v1/products/{p.id}/upload-image/",
            {"image": make_png("oud1.png"), "is_primary": "true"},
            format="multipart",
        )
        self.assertEqual(img1.status_code, status.HTTP_201_CREATED)
        self.assertTrue(img1.data["is_primary"])

        img2 = self.client.post(
            f"/api/v1/products/{p.id}/upload-image/",
            {"image": make_png("oud2.png", rgb=(15, 23, 42)), "is_primary": "false"},
            format="multipart",
        )
        self.assertEqual(img2.status_code, status.HTTP_201_CREATED)
        self.assertFalse(img2.data["is_primary"])

        # Switch img2 to primary
        switch_res = self.client.patch(
            f"/api/v1/products/{p.id}/images/{img2.data['id']}/"
        )
        self.assertEqual(switch_res.status_code, status.HTTP_200_OK)
        self.assertTrue(switch_res.data["is_primary"])

        # Delete img2 -> img1 automatically promoted back to primary
        del_res = self.client.delete(
            f"/api/v1/products/{p.id}/images/{img2.data['id']}/"
        )
        self.assertEqual(del_res.status_code, status.HTTP_204_NO_CONTENT)
        p.refresh_from_db()
        self.assertEqual(p.images.count(), 1)
        self.assertTrue(p.images.first().is_primary)

    def test_stock_adjustments_sale_ledger_archive_and_valuation(self):
        self.auth(self.owner_token)
        # Invite Inventory Staff & Sales Staff
        self.client.post(
            "/api/v1/businesses/invite-staff/",
            {"email": "inv@zainab.ng", "role": "INVENTORY", "password": "StaffPassword123!"},
            format="json",
        )
        self.client.post(
            "/api/v1/businesses/invite-staff/",
            {"email": "sales@zainab.ng", "role": "SALES", "password": "StaffPassword123!"},
            format="json",
        )
        inv_token = self.client.post(
            "/api/v1/auth/login/",
            {"email": "inv@zainab.ng", "password": "StaffPassword123!"},
            format="json",
        ).data["access"]
        sales_token = self.client.post(
            "/api/v1/auth/login/",
            {"email": "sales@zainab.ng", "password": "StaffPassword123!"},
            format="json",
        ).data["access"]

        # Inventory staff creates product (4 in stock, threshold 5 -> immediately low stock!)
        self.auth(inv_token)
        create_res = self.client.post(
            "/api/v1/products/",
            {
                "name": "Vitamin C Face Mist",
                "sku": "ZC-MST-09",
                "base_price": "10000.00",
                "cost_price": "6000.00",
                "stock_quantity": 4,
                "low_stock_threshold": 5,
            },
            format="json",
        )
        self.assertEqual(create_res.status_code, status.HTTP_201_CREATED)
        prod_id = create_res.data["id"]

        # Low-stock alert includes it
        low_res = self.client.get("/api/v1/products/low-stock/")
        self.assertEqual(low_res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(low_res.data), 1)

        # Sales staff cannot adjust stock (403)
        self.auth(sales_token)
        blocked_adj = self.client.patch(
            f"/api/v1/products/{prod_id}/adjust-stock/",
            {"delta": 10, "reason": "RESTOCK"},
            format="json",
        )
        self.assertEqual(blocked_adj.status_code, status.HTTP_403_FORBIDDEN)

        # Inventory staff restocks +10 -> 14
        self.auth(inv_token)
        ok_adj = self.client.patch(
            f"/api/v1/products/{prod_id}/adjust-stock/",
            {"delta": 10, "reason": "RESTOCK", "reference": "PO-2026-01", "note": "Supplier delivery"},
            format="json",
        )
        self.assertEqual(ok_adj.status_code, status.HTTP_200_OK)
        self.assertEqual(ok_adj.data["stock_quantity"], 14)

        # Sales staff places an order for 2 units -> stock becomes 12, unit_cost snapshotted, SALE movement logged
        self.auth(sales_token)
        order_res = self.client.post(
            "/api/v1/orders/",
            {
                "customer_name": "Halima Danjuma",
                "customer_phone": "+2348077788899",
                "channel": "INSTAGRAM",
                "items": [{"product": prod_id, "quantity": 2}],
            },
            format="json",
        )
        self.assertEqual(order_res.status_code, status.HTTP_201_CREATED)
        item = OrderItem.objects.get(order_id=order_res.data["id"])
        self.assertEqual(item.unit_cost, Decimal("6000.00"))

        # Check StockMovement ledger (INITIAL +4, RESTOCK +10, SALE -2)
        self.auth(inv_token)
        ledger = self.client.get(f"/api/v1/stock-movements/?product={prod_id}")
        self.assertEqual(ledger.status_code, status.HTTP_200_OK)
        reasons = [row["reason"] for row in ledger.data["results"]]
        self.assertEqual(reasons, ["SALE", "RESTOCK", "INITIAL"])

        # Inventory valuation summary: 12 units * 6000 cost = 72000; 12 * 10000 retail = 120000
        summary = self.client.get("/api/v1/products/inventory-summary/")
        self.assertEqual(summary.status_code, status.HTTP_200_OK)
        self.assertEqual(summary.data["inventory_cost_value"], 72000.0)
        self.assertEqual(summary.data["inventory_retail_value"], 120000.0)
        self.assertEqual(summary.data["projected_gross_profit"], 48000.0)

        # Archive hides product from public storefront; restore brings it back
        arch = self.client.post(f"/api/v1/products/{prod_id}/archive/")
        self.assertEqual(arch.status_code, status.HTTP_200_OK)
        self.assertEqual(arch.data["status"], "ARCHIVED")

        self.client.credentials()
        sf = self.client.get(f"/api/v1/storefronts/{self.business.slug}/")
        self.assertEqual(len(sf.data["products"]), 0)

        self.auth(inv_token)
        rest = self.client.post(f"/api/v1/products/{prod_id}/restore/")
        self.assertEqual(rest.status_code, status.HTTP_200_OK)
        self.assertEqual(rest.data["status"], "ACTIVE")
