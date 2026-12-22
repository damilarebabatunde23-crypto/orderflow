from decimal import Decimal
from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APITestCase
from businesses.models import Business, BusinessMembership
from customers.models import Customer
from products.models import Product, ProductVariation, StockMovement

User = get_user_model()


class Phase5OrdersAndCrmTests(APITestCase):
    def setUp(self):
        reg = self.client.post(
            "/api/v1/auth/register/",
            {
                "email": "lara@fashionng.test",
                "password": "Password123!",
                "first_name": "Lara",
                "last_name": "Adeyemi",
                "role": "BUSINESS_OWNER",
                "business_name": "Lara Fashion NG",
                "whatsapp_number": "2348012345678",
            },
            format="json",
        )
        self.assertEqual(reg.status_code, status.HTTP_201_CREATED)
        self.owner_token = reg.data["access"]
        self.business = Business.objects.get(owner__email="lara@fashionng.test")

        # Create two Sales Staff members in the same workspace
        self.sales_a = User.objects.create_user(
            username="sales_a",
            email="sales.a@fashionng.test",
            password="Password123!",
            first_name="Tunde",
            last_name="Sales",
            role=User.Role.SALES_STAFF,
        )
        BusinessMembership.objects.create(
            user=self.sales_a,
            business=self.business,
            role=BusinessMembership.Role.SALES,
            is_active=True,
        )
        login_a = self.client.post(
            "/api/v1/auth/login/",
            {"email": "sales.a@fashionng.test", "password": "Password123!"},
            format="json",
        )
        self.sales_a_token = login_a.data["access"]

        self.sales_b = User.objects.create_user(
            username="sales_b",
            email="sales.b@fashionng.test",
            password="Password123!",
            first_name="Ngozi",
            last_name="Sales",
            role=User.Role.SALES_STAFF,
        )
        BusinessMembership.objects.create(
            user=self.sales_b,
            business=self.business,
            role=BusinessMembership.Role.SALES,
            is_active=True,
        )
        login_b = self.client.post(
            "/api/v1/auth/login/",
            {"email": "sales.b@fashionng.test", "password": "Password123!"},
            format="json",
        )
        self.sales_b_token = login_b.data["access"]

        # Create an Inventory-only staff member (should not manage orders/customers)
        self.inv_user = User.objects.create_user(
            username="inv_staff",
            email="inv@fashionng.test",
            password="Password123!",
            role=User.Role.INVENTORY_STAFF,
        )
        BusinessMembership.objects.create(
            user=self.inv_user,
            business=self.business,
            role=BusinessMembership.Role.INVENTORY,
            is_active=True,
        )
        login_inv = self.client.post(
            "/api/v1/auth/login/",
            {"email": "inv@fashionng.test", "password": "Password123!"},
            format="json",
        )
        self.inv_token = login_inv.data["access"]

        self.product = Product.objects.create(
            business=self.business,
            name="Adire Silk Boubou",
            base_price=Decimal("45000.00"),
            cost_price=Decimal("22000.00"),
            stock_quantity=20,
        )
        self.variation = ProductVariation.objects.create(
            product=self.product,
            name="Size",
            option_value="Large",
            price_adjustment=Decimal("5000.00"),
            cost_price=Decimal("24000.00"),
            stock_quantity=10,
        )

    def auth(self, token):
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")

    def test_full_section9_order_lifecycle_and_assignment_scoping(self):
        self.auth(self.owner_token)
        create_res = self.client.post(
            "/api/v1/orders/",
            {
                "customer_name": "Chioma Okafor",
                "customer_phone": "+2348099887766",
                "channel": "INSTAGRAM",
                "status": "NEW_ORDER",
                "delivery_fee": "3500.00",
                "delivery_address": "14 Admiralty Way, Lekki Phase 1, Lagos",
                "items": [
                    {
                        "product": str(self.product.id),
                        "variation": str(self.variation.id),
                        "quantity": 2,
                    }
                ],
            },
            format="json",
        )
        self.assertEqual(create_res.status_code, status.HTTP_201_CREATED)
        order_id = create_res.data["id"]
        self.assertEqual(create_res.data["status"], "NEW_ORDER")
        # 2 * (45000 + 5000) + 3500 = 103500
        self.assertEqual(Decimal(create_res.data["total_amount"]), Decimal("103500.00"))
        # Vendor OrderSerializer exposes unit_cost snapshot (24000.00)
        self.assertEqual(Decimal(create_res.data["items"][0]["unit_cost"]), Decimal("24000.00"))

        # Walk through complete Section 9 lifecycle including ON_HOLD
        transitions = [
            "AWAITING_CONFIRMATION",
            "CONFIRMED",
            "ON_HOLD",
            "PROCESSING",
            "READY_FOR_DISPATCH",
            "OUT_FOR_DELIVERY",
            "DELIVERED",
        ]
        for next_status in transitions:
            res = self.client.patch(
                f"/api/v1/orders/{order_id}/update-status/",
                {"status": next_status, "note": f"Moved to {next_status}"},
                format="json",
            )
            self.assertEqual(res.status_code, status.HTTP_200_OK)
            self.assertEqual(res.data["status"], next_status)

        self.assertEqual(len(res.data["status_history"]), len(transitions) + 1)

        # Assign order specifically to Sales Staff A
        assign_res = self.client.patch(
            f"/api/v1/orders/{order_id}/assign/",
            {"assigned_to": str(self.sales_a.id)},
            format="json",
        )
        self.assertEqual(assign_res.status_code, status.HTTP_200_OK)
        self.assertEqual(assign_res.data["assigned_to_email"], "sales.a@fashionng.test")

        # Sales Staff A sees the assigned order
        self.auth(self.sales_a_token)
        list_a = self.client.get("/api/v1/orders/")
        self.assertEqual(list_a.status_code, status.HTTP_200_OK)
        self.assertEqual(list_a.data["count"], 1)

        # Sales Staff B must NOT see an order assigned to Sales Staff A (and created by Owner)
        self.auth(self.sales_b_token)
        list_b = self.client.get("/api/v1/orders/")
        self.assertEqual(list_b.status_code, status.HTTP_200_OK)
        self.assertEqual(list_b.data["count"], 0)

        # Sales Staff cannot reassign orders (requires orders.manage)
        forbidden_assign = self.client.patch(
            f"/api/v1/orders/{order_id}/assign/",
            {"assigned_to": str(self.sales_b.id)},
            format="json",
        )
        self.assertEqual(forbidden_assign.status_code, status.HTTP_403_FORBIDDEN)

        # Inventory staff cannot access orders list
        self.auth(self.inv_token)
        inv_orders = self.client.get("/api/v1/orders/")
        self.assertEqual(inv_orders.status_code, status.HTTP_403_FORBIDDEN)

    def test_idempotent_stock_restoration_on_cancel_and_return(self):
        self.auth(self.owner_token)
        order_res = self.client.post(
            "/api/v1/orders/",
            {
                "customer_name": "Bola Martins",
                "customer_phone": "+2348022223333",
                "channel": "WHATSAPP",
                "items": [
                    {
                        "product": str(self.product.id),
                        "variation": str(self.variation.id),
                        "quantity": 3,
                    }
                ],
            },
            format="json",
        )
        self.assertEqual(order_res.status_code, status.HTTP_201_CREATED)
        order_id = order_res.data["id"]

        self.product.refresh_from_db()
        self.variation.refresh_from_db()
        self.assertEqual(self.product.stock_quantity, 17)
        self.assertEqual(self.variation.stock_quantity, 7)

        # Cancel order -> restores +3 to product and variation, records CANCEL StockMovement
        cancel_res = self.client.patch(
            f"/api/v1/orders/{order_id}/update-status/",
            {"status": "CANCELLED", "note": "Buyer changed mind"},
            format="json",
        )
        self.assertEqual(cancel_res.status_code, status.HTTP_200_OK)
        self.assertTrue(cancel_res.data["stock_restored"])
        self.assertEqual(Decimal(cancel_res.data["balance_due"]), Decimal("0.00"))

        self.product.refresh_from_db()
        self.variation.refresh_from_db()
        self.assertEqual(self.product.stock_quantity, 20)
        self.assertEqual(self.variation.stock_quantity, 10)

        cancel_movements = StockMovement.objects.filter(
            product=self.product, reason=StockMovement.Reason.CANCEL
        )
        self.assertEqual(cancel_movements.count(), 1)
        self.assertEqual(cancel_movements.first().delta, 3)

        # Transitioning again to RETURNED or CANCELLED must NOT double-restore stock
        again_res = self.client.patch(
            f"/api/v1/orders/{order_id}/update-status/",
            {"status": "RETURNED", "note": "Duplicate transition check"},
            format="json",
        )
        self.assertEqual(again_res.status_code, status.HTTP_200_OK)
        self.product.refresh_from_db()
        self.assertEqual(self.product.stock_quantity, 20)

    def test_crm_segmentation_repeat_detection_notes_and_summary(self):
        self.auth(self.owner_token)
        cust_res = self.client.post(
            "/api/v1/customers/",
            {
                "full_name": "Zainab Ibrahim",
                "phone": "+2348033334444",
                "whatsapp_number": "+2348033334444",
                "email": "zainab@client.ng",
                "state": "FCT - Abuja",
                "city": "Wuse 2",
                "shipping_address": "22 Aminu Kano Crescent, Wuse 2, Abuja",
                "segment": "VIP",
                "whatsapp_opt_in": True,
                "marketing_opt_in": True,
            },
            format="json",
        )
        self.assertEqual(cust_res.status_code, status.HTTP_201_CREATED)
        customer_id = cust_res.data["id"]
        self.assertFalse(cust_res.data["is_repeat_customer"])

        # Place two orders for Zainab so she becomes a Repeat Buyer
        for _ in range(2):
            o_res = self.client.post(
                "/api/v1/orders/",
                {
                    "customer": customer_id,
                    "channel": "WHATSAPP",
                    "items": [{"product": str(self.product.id), "quantity": 1}],
                },
                format="json",
            )
            self.assertEqual(o_res.status_code, status.HTTP_201_CREATED)

        # Sales Staff can add a structured CRM note
        self.auth(self.sales_a_token)
        note_res = self.client.post(
            f"/api/v1/customers/{customer_id}/notes/",
            {"body": "Prefers Saturday morning dispatch to Wuse 2."},
            format="json",
        )
        self.assertEqual(note_res.status_code, status.HTTP_201_CREATED)
        note_id = note_res.data["id"]
        self.assertEqual(note_res.data["author_name"], "Tunde Sales")

        # Retrieve customer profile -> verify repeat detection, balance, and note thread
        detail_res = self.client.get(f"/api/v1/customers/{customer_id}/")
        self.assertEqual(detail_res.status_code, status.HTTP_200_OK)
        self.assertEqual(detail_res.data["total_orders"], 2)
        self.assertTrue(detail_res.data["is_repeat_customer"])
        self.assertEqual(detail_res.data["purchase_frequency_label"], "Repeat Buyer")
        self.assertEqual(Decimal(detail_res.data["outstanding_balance"]), Decimal("90000.00"))
        self.assertEqual(len(detail_res.data["customer_notes"]), 1)

        # Check CRM Summary KPIs
        summary_res = self.client.get("/api/v1/customers/crm-summary/")
        self.assertEqual(summary_res.status_code, status.HTTP_200_OK)
        self.assertEqual(summary_res.data["total_customers"], 1)
        self.assertEqual(summary_res.data["repeat_customers"], 1)
        self.assertEqual(summary_res.data["vip_customers"], 1)
        self.assertEqual(summary_res.data["whatsapp_opted_in"], 1)
        self.assertEqual(
            Decimal(summary_res.data["total_outstanding_receivables"]),
            Decimal("90000.00"),
        )

        # Delete CRM note
        del_res = self.client.delete(f"/api/v1/customers/{customer_id}/notes/{note_id}/")
        self.assertEqual(del_res.status_code, status.HTTP_204_NO_CONTENT)
        self.assertEqual(Customer.objects.get(id=customer_id).customer_notes.count(), 0)
