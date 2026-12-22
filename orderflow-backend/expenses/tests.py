from decimal import Decimal
from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase
from businesses.models import Business
from deliveries.models import Delivery
from products.models import Product

User = get_user_model()


class Phase8ExpensesAndProfitBITests(APITestCase):
    def setUp(self):
        reg = self.client.post(
            "/api/v1/auth/register/",
            {
                "email": "bi.owner@orderflowng.test",
                "password": "Password123!",
                "first_name": "Dami",
                "last_name": "Ola",
                "role": "BUSINESS_OWNER",
                "business_name": "Dami Luxury Scents",
                "currency": "NGN",
            },
            format="json",
        )
        self.assertEqual(reg.status_code, status.HTTP_201_CREATED)
        self.owner_token = reg.data["access"]
        self.business = Business.objects.get(owner__email="bi.owner@orderflowng.test")
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.owner_token}")

        self.product = Product.objects.create(
            business=self.business,
            name="Signature Oud 50ml",
            base_price=Decimal("40000.00"),
            cost_price=Decimal("15000.00"),
            stock_quantity=20,
        )

    def test_expense_idempotency_duplicate_guard_and_exact_profit_loss_math(self):
        today_str = timezone.localdate().isoformat()

        # Default expense categories auto-seed on GET
        cats_res = self.client.get("/api/v1/expense-categories/")
        self.assertEqual(cats_res.status_code, status.HTTP_200_OK)
        self.assertGreaterEqual(len(cats_res.data["results"]), 5)

        # Create order: 2 units @ ₦40,000 = ₦80,000 product sales, COGS = 2 * ₦15,000 = ₦30,000
        # Delivery fee billed = ₦3,000 -> Total billed = ₦83,000
        ord_res = self.client.post(
            "/api/v1/orders/",
            {
                "customer_name": "Tope Ade",
                "customer_phone": "+2348091234567",
                "channel": "INSTAGRAM",
                "delivery_fee": "3000.00",
                "items": [{"product": str(self.product.id), "quantity": 2}],
            },
            format="json",
        )
        self.assertEqual(ord_res.status_code, status.HTTP_201_CREATED)
        order_id = ord_res.data["id"]

        # Record partial verified payment of ₦50,000 -> Cash Received = ₦50,000, Receivable = ₦33,000
        pay_res = self.client.post(
            "/api/v1/payments/",
            {
                "order": order_id,
                "amount": "50000.00",
                "method": "BANK_TRANSFER",
                "status": "COMPLETED",
                "provider_reference": "BI-TRF-001",
            },
            format="json",
        )
        self.assertEqual(pay_res.status_code, status.HTTP_201_CREATED)

        # Create delivery with rider payout cost ₦2,500
        Delivery.objects.create(
            business=self.business,
            order_id=order_id,
            delivery_charge=Decimal("3000.00"),
            rider_payout_cost=Decimal("2500.00"),
        )

        # Record Packaging expense (₦4,000) with Idempotency-Key
        exp1 = self.client.post(
            "/api/v1/expenses/",
            {
                "title": "Branded Gift Boxes",
                "expense_type": "PACKAGING",
                "amount": "4000.00",
                "expense_date": today_str,
                "reference": "EXP-PKG-101",
            },
            format="json",
            HTTP_IDEMPOTENCY_KEY="idem-pkg-101",
        )
        self.assertEqual(exp1.status_code, status.HTTP_201_CREATED)

        # Replaying same Idempotency-Key must be rejected
        dup_idem = self.client.post(
            "/api/v1/expenses/",
            {
                "title": "Branded Gift Boxes 2",
                "expense_type": "PACKAGING",
                "amount": "4000.00",
                "expense_date": today_str,
            },
            format="json",
            HTTP_IDEMPOTENCY_KEY="idem-pkg-101",
        )
        self.assertEqual(dup_idem.status_code, status.HTTP_400_BAD_REQUEST)

        # Record Advertising expense (₦6,000)
        exp2 = self.client.post(
            "/api/v1/expenses/",
            {
                "title": "Instagram Reels Boost",
                "expense_type": "ADVERTISING",
                "amount": "6000.00",
                "expense_date": today_str,
            },
            format="json",
        )
        self.assertEqual(exp2.status_code, status.HTTP_201_CREATED)

        # Duplicate exact (title, amount, date) without allow_duplicate must fail
        dup_exact = self.client.post(
            "/api/v1/expenses/",
            {
                "title": "Instagram Reels Boost",
                "expense_type": "ADVERTISING",
                "amount": "6000.00",
                "expense_date": today_str,
            },
            format="json",
        )
        self.assertEqual(dup_exact.status_code, status.HTTP_400_BAD_REQUEST)

        # Verify P&L math:
        # product_sales = 80,000 | cogs = 30,000 | gross_profit = 50,000
        # expenses = 2,500 (rider) + 4,000 (packaging) + 6,000 (ads) = 12,500
        # net_operating_profit = 50,000 - 12,500 = 37,500
        # cash_received = 50,000 | unpaid_receivables = 33,000
        pnl = self.client.get("/api/v1/analytics/profit-loss/?range=today")
        self.assertEqual(pnl.status_code, status.HTTP_200_OK)
        self.assertEqual(pnl.data["product_sales"], 80000.0)
        self.assertEqual(pnl.data["cogs"], 30000.0)
        self.assertEqual(pnl.data["gross_profit"], 50000.0)
        self.assertEqual(pnl.data["expenses"]["total_expenses"], 12500.0)
        self.assertEqual(pnl.data["net_operating_profit"], 37500.0)
        self.assertEqual(pnl.data["cash_received"], 50000.0)
        self.assertEqual(pnl.data["unpaid_receivables"], 33000.0)

        # Verify CSV & PDF P&L exports
        csv_pnl = self.client.get("/api/v1/analytics/export/csv/?type=profit_loss&range=today")
        self.assertEqual(csv_pnl.status_code, status.HTTP_200_OK)
        self.assertIn("Net Operating Profit", csv_pnl.content.decode("utf-8"))

        csv_exp = self.client.get("/api/v1/analytics/export/csv/?type=expenses&range=30d")
        self.assertEqual(csv_exp.status_code, status.HTTP_200_OK)
        self.assertIn("Branded Gift Boxes", csv_exp.content.decode("utf-8"))

        pdf_pnl = self.client.get("/api/v1/analytics/export/pdf/?range=30d")
        self.assertEqual(pdf_pnl.status_code, status.HTTP_200_OK)
        self.assertTrue(pdf_pnl.content.startswith(b"%PDF"))

        # Check gross_sales, discounts_total, net_sales, yesterday preset & product profitability
        self.assertEqual(pnl.data["gross_sales"], 80000.0)
        self.assertEqual(pnl.data["discounts_total"], 0.0)
        self.assertEqual(pnl.data["net_sales"], 80000.0)

        yest = self.client.get("/api/v1/analytics/profit-loss/?range=yesterday")
        self.assertEqual(yest.status_code, status.HTTP_200_OK)
        self.assertEqual(yest.data["preset"], "yesterday")

        prof = self.client.get("/api/v1/analytics/product-profitability/?range=today")
        self.assertEqual(prof.status_code, status.HTTP_200_OK)
        self.assertEqual(prof.data["products"][0]["gross_profit"], 50000.0)

        csv_prof = self.client.get("/api/v1/analytics/export/csv/?type=product_profitability&range=today")
        self.assertEqual(csv_prof.status_code, status.HTTP_200_OK)
        self.assertIn("Margin (%)", csv_prof.content.decode("utf-8"))
