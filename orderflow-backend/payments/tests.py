import hashlib
import hmac
import json
import os
from decimal import Decimal
from unittest.mock import patch
from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APITestCase
from businesses.models import Business, BusinessMembership
from payments.models import Payment
from products.models import Product

User = get_user_model()


class Phase6PaymentsWebhooksRefundsTests(APITestCase):
    def setUp(self):
        reg = self.client.post(
            "/api/v1/auth/register/",
            {
                "email": "payments.owner@orderflowng.test",
                "password": "Password123!",
                "first_name": "Kemi",
                "last_name": "Ogunleye",
                "role": "BUSINESS_OWNER",
                "business_name": "Kemi Scents NG",
                "whatsapp_number": "2348055551111",
            },
            format="json",
        )
        self.assertEqual(reg.status_code, status.HTTP_201_CREATED)
        self.owner_token = reg.data["access"]
        self.business = Business.objects.get(owner__email="payments.owner@orderflowng.test")

        # Sales staff has payments.view, NOT payments.confirm
        self.sales_user = User.objects.create_user(
            username="sales_pay_tester",
            email="sales.pay@orderflowng.test",
            password="Password123!",
            role=User.Role.SALES_STAFF,
        )
        BusinessMembership.objects.create(
            user=self.sales_user,
            business=self.business,
            role=BusinessMembership.Role.SALES,
            is_active=True,
        )
        sales_login = self.client.post(
            "/api/v1/auth/login/",
            {"email": "sales.pay@orderflowng.test", "password": "Password123!"},
            format="json",
        )
        self.sales_token = sales_login.data["access"]

        self.product = Product.objects.create(
            business=self.business,
            name="Royal Oud Parfum 100ml",
            base_price=Decimal("50000.00"),
            cost_price=Decimal("25000.00"),
            stock_quantity=30,
        )

    def auth(self, token):
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")

    def _create_order(self, quantity=2):
        self.auth(self.owner_token)
        res = self.client.post(
            "/api/v1/orders/",
            {
                "customer_name": "Adebayo Cole",
                "customer_phone": "+2348066667777",
                "customer_email": "adebayo@buyer.ng",
                "channel": "WHATSAPP",
                "items": [{"product": str(self.product.id), "quantity": quantity}],
            },
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        return res.data

    def test_public_bank_transfer_never_trusts_buyer_until_owner_confirms(self):
        order = self._create_order(quantity=2)  # ₦100,000.00
        order_id = order["id"]
        order_number = order["order_number"]

        # Anonymous buyer submits bank transfer claim
        self.client.credentials()
        sub_res = self.client.post(
            "/api/v1/payments/submit-bank-transfer/",
            {
                "order_number": order_number,
                "sender_name": "Adebayo Cole",
                "bank_name": "GTBank",
                "transfer_reference": "NIP-GTB-990011",
                "amount": "100000.00",
            },
            format="json",
        )
        self.assertEqual(sub_res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(sub_res.data["status"], "PENDING")

        # Duplicate transfer reference must be rejected
        dup_res = self.client.post(
            "/api/v1/payments/submit-bank-transfer/",
            {
                "order_number": order_number,
                "sender_name": "Adebayo Cole",
                "bank_name": "GTBank",
                "transfer_reference": "NIP-GTB-990011",
            },
            format="json",
        )
        self.assertEqual(dup_res.status_code, status.HTTP_400_BAD_REQUEST)

        # Order MUST remain UNPAID while transfer is unverified
        self.auth(self.sales_token)
        order_check = self.client.get(f"/api/v1/orders/{order_id}/")
        self.assertEqual(order_check.data["payment_status"], "UNPAID")
        self.assertEqual(Decimal(order_check.data["balance_due"]), Decimal("100000.00"))

        payment_id = Payment.objects.get(provider_reference="NIP-GTB-990011").id

        # Sales Staff (without payments.confirm) cannot confirm bank transfers
        forbidden_confirm = self.client.post(f"/api/v1/payments/{payment_id}/confirm/")
        self.assertEqual(forbidden_confirm.status_code, status.HTTP_403_FORBIDDEN)

        # Business Owner confirms bank statement receipt -> payment COMPLETED & order PAID
        self.auth(self.owner_token)
        ok_confirm = self.client.post(
            f"/api/v1/payments/{payment_id}/confirm/",
            {"note": "Verified on GTBank corporate alert"},
            format="json",
        )
        self.assertEqual(ok_confirm.status_code, status.HTTP_200_OK)
        self.assertEqual(ok_confirm.data["status"], "COMPLETED")
        self.assertTrue(ok_confirm.data["is_verified"])

        order_paid = self.client.get(f"/api/v1/orders/{order_id}/")
        self.assertEqual(order_paid.data["payment_status"], "PAID")
        self.assertEqual(Decimal(order_paid.data["balance_due"]), Decimal("0.00"))

    def test_paystack_webhook_hmac_verification_amount_guard_and_idempotency(self):
        order = self._create_order(quantity=2)  # ₦100,000.00
        order_id = order["id"]
        order_number = order["order_number"]

        # Manual POST /payments/ cannot spoof a COMPLETED Paystack payment
        self.auth(self.owner_token)
        spoof_res = self.client.post(
            "/api/v1/payments/",
            {
                "order": order_id,
                "amount": "100000.00",
                "method": "PAYSTACK",
                "status": "COMPLETED",
            },
            format="json",
        )
        self.assertEqual(spoof_res.status_code, status.HTTP_400_BAD_REQUEST)

        # Initialize public Paystack payment (creates PENDING payment)
        self.client.credentials()
        init_res = self.client.post(
            "/api/v1/payments/public-paystack-init/",
            {"order_number": order_number},
            format="json",
        )
        self.assertEqual(init_res.status_code, status.HTTP_201_CREATED)
        reference = init_res.data["reference"]

        # Unsigned webhook when secret key is missing returns 503 (never trusts unsigned payload)
        with patch.dict(os.environ, {"PAYSTACK_SECRET_KEY": ""}):
            no_secret = self.client.post(
                "/api/v1/payments/webhook/",
                {"event": "charge.success", "data": {"reference": reference}},
                format="json",
            )
            self.assertEqual(no_secret.status_code, status.HTTP_503_SERVICE_UNAVAILABLE)

        secret = "sk_test_orderflow_ng_webhook_secret"
        with patch.dict(os.environ, {"PAYSTACK_SECRET_KEY": secret}):
            # Forged signature -> 401 Unauthorized
            bad_body = json.dumps(
                {
                    "event": "charge.success",
                    "data": {"id": 901, "reference": reference, "amount": 10000000},
                }
            ).encode("utf-8")
            forged_res = self.client.post(
                "/api/v1/payments/webhook/",
                data=bad_body,
                content_type="application/json",
                HTTP_X_PAYSTACK_SIGNATURE="forged_signature_hex",
            )
            self.assertEqual(forged_res.status_code, status.HTTP_401_UNAUTHORIZED)

            # Underpaid tampered amount -> 400 Bad Request
            underpaid_body = json.dumps(
                {
                    "event": "charge.success",
                    "data": {"id": 902, "reference": reference, "amount": 50000},
                }
            ).encode("utf-8")
            underpaid_sig = hmac.new(
                secret.encode("utf-8"), underpaid_body, hashlib.sha512
            ).hexdigest()
            underpaid_res = self.client.post(
                "/api/v1/payments/webhook/",
                data=underpaid_body,
                content_type="application/json",
                HTTP_X_PAYSTACK_SIGNATURE=underpaid_sig,
            )
            self.assertEqual(underpaid_res.status_code, status.HTTP_400_BAD_REQUEST)

            # Valid signed charge.success (10,000,000 kobo = ₦100,000.00, fee = ₦1,500.00)
            valid_body = json.dumps(
                {
                    "event": "charge.success",
                    "data": {
                        "id": 903,
                        "reference": reference,
                        "amount": 10000000,
                        "fees": 150000,
                    },
                }
            ).encode("utf-8")
            valid_sig = hmac.new(
                secret.encode("utf-8"), valid_body, hashlib.sha512
            ).hexdigest()
            ok_webhook = self.client.post(
                "/api/v1/payments/webhook/",
                data=valid_body,
                content_type="application/json",
                HTTP_X_PAYSTACK_SIGNATURE=valid_sig,
            )
            self.assertEqual(ok_webhook.status_code, status.HTTP_200_OK)
            self.assertEqual(ok_webhook.data["status"], "processed")

            # Replay exact same webhook -> idempotent duplicate_ignored
            replay_res = self.client.post(
                "/api/v1/payments/webhook/",
                data=valid_body,
                content_type="application/json",
                HTTP_X_PAYSTACK_SIGNATURE=valid_sig,
            )
            self.assertEqual(replay_res.status_code, status.HTTP_200_OK)
            self.assertEqual(replay_res.data["status"], "duplicate_ignored")

        payment = Payment.objects.get(provider_reference=reference)
        self.assertEqual(payment.status, Payment.Status.COMPLETED)
        self.assertEqual(payment.gateway_fee, Decimal("1500.00"))

        self.auth(self.owner_token)
        ord_res = self.client.get(f"/api/v1/orders/{order_id}/")
        self.assertEqual(ord_res.data["payment_status"], "PAID")

    def test_partial_and_full_refunds_and_reconciliation_report(self):
        order = self._create_order(quantity=2)  # ₦100,000.00
        order_id = order["id"]

        self.auth(self.owner_token)
        pay_res = self.client.post(
            "/api/v1/payments/",
            {
                "order": order_id,
                "amount": "100000.00",
                "method": "BANK_TRANSFER",
                "status": "COMPLETED",
                "provider_reference": "ZENITH-TRF-5001",
            },
            format="json",
        )
        self.assertEqual(pay_res.status_code, status.HTTP_201_CREATED)
        payment_id = pay_res.data["id"]

        # Partial refund of ₦30,000 -> order becomes PARTIAL (net paid ₦70,000)
        ref1 = self.client.post(
            "/api/v1/refunds/",
            {
                "order": order_id,
                "payment": payment_id,
                "amount": "30000.00",
                "reason": "1 bottle damaged in transit",
                "method": "BANK_TRANSFER",
            },
            format="json",
        )
        self.assertEqual(ref1.status_code, status.HTTP_201_CREATED)

        ord_partial = self.client.get(f"/api/v1/orders/{order_id}/")
        self.assertEqual(ord_partial.data["payment_status"], "PARTIAL")
        self.assertEqual(Decimal(ord_partial.data["amount_paid"]), Decimal("70000.00"))
        self.assertEqual(Decimal(ord_partial.data["balance_due"]), Decimal("30000.00"))

        # Over-refund above remaining ₦70,000 must fail
        over_ref = self.client.post(
            "/api/v1/refunds/",
            {
                "order": order_id,
                "payment": payment_id,
                "amount": "80000.00",
                "reason": "Over-refund attempt",
                "method": "BANK_TRANSFER",
            },
            format="json",
        )
        self.assertEqual(over_ref.status_code, status.HTTP_400_BAD_REQUEST)

        # Reconcile payment & inspect reconciliation summary
        rec_toggle = self.client.post(
            f"/api/v1/payments/{payment_id}/reconcile/",
            {"reconciled": True},
            format="json",
        )
        self.assertEqual(rec_toggle.status_code, status.HTTP_200_OK)
        self.assertTrue(rec_toggle.data["reconciled"])

        summary = self.client.get("/api/v1/payments/reconciliation/")
        self.assertEqual(summary.status_code, status.HTTP_200_OK)
        self.assertEqual(Decimal(summary.data["gross_collected"]), Decimal("100000.00"))
        self.assertEqual(Decimal(summary.data["total_refunded"]), Decimal("30000.00"))
        self.assertEqual(Decimal(summary.data["net_settled_revenue"]), Decimal("70000.00"))
        self.assertEqual(summary.data["reconciled_count"], 1)
        self.assertEqual(summary.data["unreconciled_count"], 0)

        # Remaining ₦70,000 refund -> full REFUNDED status on payment & order
        ref2 = self.client.post(
            "/api/v1/refunds/",
            {
                "order": order_id,
                "payment": payment_id,
                "amount": "70000.00",
                "reason": "Full return completed",
                "method": "BANK_TRANSFER",
            },
            format="json",
        )
        self.assertEqual(ref2.status_code, status.HTTP_201_CREATED)

        ord_full = self.client.get(f"/api/v1/orders/{order_id}/")
        self.assertEqual(ord_full.data["payment_status"], "REFUNDED")
        self.assertEqual(ord_full.data["status"], "REFUNDED")
        self.assertEqual(Decimal(ord_full.data["amount_paid"]), Decimal("0.00"))
        self.assertEqual(Decimal(ord_full.data["balance_due"]), Decimal("0.00"))
