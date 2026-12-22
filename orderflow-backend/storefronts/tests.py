from decimal import Decimal
from rest_framework import status
from rest_framework.test import APITestCase
from businesses.models import Business
from categories.models import Category
from products.models import Product, ProductVariation


class Phase4StorefrontAndGuestCheckoutTests(APITestCase):
    def setUp(self):
        reg = self.client.post(
            "/api/v1/auth/register/",
            {
                "email": "funke@funkeboutique.ng",
                "password": "StrongPassword123!",
                "first_name": "Funke",
                "last_name": "Akinde",
                "role": "BUSINESS_OWNER",
                "business_name": "Funke Boutique",
                "currency": "NGN",
            },
            format="json",
        )
        self.assertEqual(reg.status_code, status.HTTP_201_CREATED)
        self.business = Business.objects.get(owner__email="funke@funkeboutique.ng")
        self.business.state = "Lagos"
        self.business.city = "Lekki"
        self.business.delivery_preferences = {
            "offers_pickup": True,
            "pickup_address": "10 Admiralty Way, Lekki, Lagos",
            "offers_nationwide_delivery": True,
            "default_within_city_fee": 2500,
            "default_interstate_fee": 5500,
            "free_delivery_threshold": 150000,
        }
        self.business.save()

        self.cat_dresses = Category.objects.create(business=self.business, name="Dresses")
        self.cat_bags = Category.objects.create(business=self.business, name="Bags")

        self.dress = Product.objects.create(
            business=self.business,
            category=self.cat_dresses,
            name="Aso-Ebi Lace Dress",
            base_price=Decimal("45000.00"),
            cost_price=Decimal("26000.00"),
            stock_quantity=5,
            is_featured=True,
        )
        ProductVariation.objects.create(
            product=self.dress,
            name="Size",
            option_value="Medium",
            price_adjustment=Decimal("0.00"),
            cost_price=Decimal("26000.00"),
            stock_quantity=5,
        )

        self.bag = Product.objects.create(
            business=self.business,
            category=self.cat_bags,
            name="Mini Beaded Bag",
            base_price=Decimal("20000.00"),
            cost_price=Decimal("11000.00"),
            stock_quantity=3,
        )

    def test_public_storefront_never_leaks_cost_price_or_margins(self):
        res = self.client.get(f"/api/v1/public/stores/{self.business.slug}/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(res.data["products"]), 2)

        first = res.data["products"][0]
        self.assertNotIn("cost_price", first)
        self.assertNotIn("unit_profit", first)
        self.assertNotIn("profit_margin_pct", first)
        if first["variations"]:
            self.assertNotIn("cost_price", first["variations"][0])
            self.assertNotIn("effective_cost", first["variations"][0])

        # Single product endpoint also strips confidential COGS fields
        detail = self.client.get(
            f"/api/v1/public/stores/{self.business.slug}/products/{self.dress.slug}/"
        )
        self.assertEqual(detail.status_code, status.HTTP_200_OK)
        self.assertEqual(detail.data["name"], "Aso-Ebi Lace Dress")
        self.assertNotIn("cost_price", detail.data)

    def test_public_filtering_and_price_sorting(self):
        by_cat = self.client.get(
            f"/api/v1/public/stores/{self.business.slug}/?category={self.cat_bags.slug}"
        )
        self.assertEqual(len(by_cat.data["products"]), 1)
        self.assertEqual(by_cat.data["products"][0]["name"], "Mini Beaded Bag")

        asc = self.client.get(
            f"/api/v1/public/stores/{self.business.slug}/?sort=price_asc"
        )
        prices = [Decimal(p["effective_price"]) for p in asc.data["products"]]
        self.assertEqual(prices, [Decimal("20000.00"), Decimal("45000.00")])

    def test_guest_checkout_server_side_delivery_zones_pickup_and_oversell_guard(self):
        # 1. Oversell check (requesting 10 when only 3 in stock)
        oversell = self.client.post(
            f"/api/v1/public/stores/{self.business.slug}/checkout/",
            {
                "customer_name": "Bisi Ade",
                "customer_phone": "+2348011223344",
                "fulfillment_type": "DELIVERY",
                "delivery_state": "Lagos",
                "delivery_address": "22 Glover Rd, Ikoyi",
                "items": [{"product": str(self.bag.id), "quantity": 10}],
            },
            format="json",
        )
        self.assertEqual(oversell.status_code, status.HTTP_400_BAD_REQUEST)

        # 2. Within-city delivery (Lagos -> Lagos = 2500, ignoring tampered delivery_fee=0)
        lagos_order = self.client.post(
            f"/api/v1/public/stores/{self.business.slug}/checkout/",
            {
                "customer_name": "Bisi Ade",
                "customer_phone": "+2348011223344",
                "fulfillment_type": "DELIVERY",
                "delivery_state": "Lagos",
                "delivery_city": "Ikoyi",
                "delivery_address": "22 Glover Rd",
                "delivery_fee": "0.00",
                "items": [{"product": str(self.bag.id), "quantity": 1}],
            },
            format="json",
        )
        self.assertEqual(lagos_order.status_code, status.HTTP_201_CREATED)
        self.assertEqual(Decimal(lagos_order.data["delivery_fee"]), Decimal("2500.00"))
        self.assertEqual(Decimal(lagos_order.data["total_amount"]), Decimal("22500.00"))

        # 3. Interstate delivery (Lagos -> FCT - Abuja = 5500)
        abuja_order = self.client.post(
            f"/api/v1/public/stores/{self.business.slug}/checkout/",
            {
                "customer_name": "Musa Ibrahim",
                "customer_phone": "+2348099887766",
                "fulfillment_type": "DELIVERY",
                "delivery_state": "FCT - Abuja",
                "delivery_city": "Maitama",
                "delivery_address": "8 Gana Street",
                "items": [{"product": str(self.bag.id), "quantity": 1}],
            },
            format="json",
        )
        self.assertEqual(abuja_order.status_code, status.HTTP_201_CREATED)
        self.assertEqual(Decimal(abuja_order.data["delivery_fee"]), Decimal("5500.00"))
        self.assertEqual(Decimal(abuja_order.data["total_amount"]), Decimal("25500.00"))

        # 4. Store Pickup -> 0.00 delivery fee
        pickup_order = self.client.post(
            f"/api/v1/public/stores/{self.business.slug}/checkout/",
            {
                "customer_name": "Kelechi Eze",
                "customer_phone": "+2348033445566",
                "fulfillment_type": "PICKUP",
                "items": [{"product": str(self.bag.id), "quantity": 1}],
            },
            format="json",
        )
        self.assertEqual(pickup_order.status_code, status.HTTP_201_CREATED)
        self.assertEqual(Decimal(pickup_order.data["delivery_fee"]), Decimal("0.00"))
        self.assertIn("STORE PICKUP", pickup_order.data["delivery_address"])
