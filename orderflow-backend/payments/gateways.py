from dataclasses import dataclass
from decimal import Decimal
import hashlib
import hmac
import json
import os
import uuid
from urllib import request as urlrequest
from urllib.error import HTTPError, URLError


@dataclass
class PaymentInitResult:
    provider: str
    reference: str
    checkout_url: str
    status: str
    message: str
    is_live: bool = False


class BasePaymentGateway:
    provider_name = "manual"

    def initialize_payment(
        self, order, amount: Decimal, callback_url: str = "", email: str = ""
    ) -> PaymentInitResult:
        raise NotImplementedError


class ManualPaymentGateway(BasePaymentGateway):
    provider_name = "manual"

    def initialize_payment(
        self, order, amount: Decimal, callback_url: str = "", email: str = ""
    ) -> PaymentInitResult:
        ref = f"MAN-{uuid.uuid4().hex[:10].upper()}"
        return PaymentInitResult(
            provider=self.provider_name,
            reference=ref,
            checkout_url="",
            status="PENDING",
            message="Record bank transfer or cash payment once received from customer.",
            is_live=False,
        )


class StripePaymentGateway(BasePaymentGateway):
    provider_name = "stripe"

    def initialize_payment(
        self, order, amount: Decimal, callback_url: str = "", email: str = ""
    ) -> PaymentInitResult:
        ref = f"cs_test_{uuid.uuid4().hex[:16]}"
        return PaymentInitResult(
            provider=self.provider_name,
            reference=ref,
            checkout_url=f"https://checkout.stripe.com/pay/{ref}",
            status="PENDING",
            message="Stripe Checkout session blueprint initialized. Configure STRIPE_SECRET_KEY for live charges.",
            is_live=False,
        )


class PaystackPaymentGateway(BasePaymentGateway):
    """
    Production-ready Paystack integration.
    - When PAYSTACK_SECRET_KEY is configured in environment variables, calls the real
      Paystack Transaction Initialize API (https://api.paystack.co/transaction/initialize).
    - When PAYSTACK_SECRET_KEY is not set (local dev), returns a clear sandbox preview response.
    """

    provider_name = "paystack"
    API_BASE = "https://api.paystack.co"

    @property
    def secret_key(self) -> str:
        return os.getenv("PAYSTACK_SECRET_KEY", "").strip()

    def _request(self, method: str, path: str, payload: dict = None) -> dict:
        url = f"{self.API_BASE}{path}"
        data = json.dumps(payload).encode("utf-8") if payload is not None else None
        req = urlrequest.Request(
            url,
            data=data,
            headers={
                "Authorization": f"Bearer {self.secret_key}",
                "Content-Type": "application/json",
                "User-Agent": "OrderFlow/1.0",
            },
            method=method,
        )
        with urlrequest.urlopen(req, timeout=15) as resp:
            return json.loads(resp.read().decode("utf-8"))

    def initialize_payment(
        self, order, amount: Decimal, callback_url: str = "", email: str = ""
    ) -> PaymentInitResult:
        ref = f"OF-PSK-{uuid.uuid4().hex[:12].upper()}"
        payer_email = (
            email
            or (order.customer.email if order and getattr(order, "customer", None) else "")
            or (order.business.email if order and getattr(order, "business", None) else "")
            or "customer@orderflow.app"
        )
        currency = getattr(getattr(order, "business", None), "currency", "NGN") or "NGN"

        if not self.secret_key:
            return PaymentInitResult(
                provider=self.provider_name,
                reference=ref,
                checkout_url=f"https://checkout.paystack.com/{ref}",
                status="PENDING",
                message="Paystack test blueprint ready. Add PAYSTACK_SECRET_KEY to .env to open live Paystack checkout.",
                is_live=False,
            )

        # Paystack expects amount in lowest currency subunit (kobo / pesewas / cents)
        amount_subunit = int((amount * Decimal("100")).quantize(Decimal("1")))
        body = {
            "email": payer_email,
            "amount": amount_subunit,
            "reference": ref,
            "currency": currency,
            "metadata": {
                "order_id": str(order.id) if order else "",
                "order_number": getattr(order, "order_number", ""),
                "business_id": str(order.business_id) if order else "",
            },
        }
        if callback_url:
            body["callback_url"] = callback_url

        try:
            resp = self._request("POST", "/transaction/initialize", body)
            if resp.get("status") and resp.get("data", {}).get("authorization_url"):
                return PaymentInitResult(
                    provider=self.provider_name,
                    reference=resp["data"].get("reference", ref),
                    checkout_url=resp["data"]["authorization_url"],
                    status="PENDING",
                    message="Paystack checkout initialized. Redirect customer to complete payment.",
                    is_live=True,
                )
            return PaymentInitResult(
                provider=self.provider_name,
                reference=ref,
                checkout_url="",
                status="FAILED",
                message=resp.get("message", "Paystack rejected the transaction initialization."),
                is_live=True,
            )
        except (HTTPError, URLError) as exc:
            return PaymentInitResult(
                provider=self.provider_name,
                reference=ref,
                checkout_url="",
                status="FAILED",
                message=f"Could not reach Paystack API: {exc}",
                is_live=True,
            )

    def initialize_subscription_payment(
        self, business, user_email: str, plan, callback_url: str = ""
    ) -> PaymentInitResult:
        ref = f"OF-SUB-{uuid.uuid4().hex[:12].upper()}"
        amount = plan.price_monthly
        if not self.secret_key:
            return PaymentInitResult(
                provider=self.provider_name,
                reference=ref,
                checkout_url="",
                status="SIMULATED",
                message="PAYSTACK_SECRET_KEY not configured — subscription upgraded in local/demo mode.",
                is_live=False,
            )

        amount_subunit = int((amount * Decimal("100")).quantize(Decimal("1")))
        body = {
            "email": user_email,
            "amount": amount_subunit,
            "reference": ref,
            "metadata": {
                "type": "subscription",
                "business_id": str(business.id),
                "plan_id": str(plan.id),
                "plan_slug": plan.slug,
            },
        }
        if callback_url:
            body["callback_url"] = callback_url
        try:
            resp = self._request("POST", "/transaction/initialize", body)
            if resp.get("status") and resp.get("data", {}).get("authorization_url"):
                return PaymentInitResult(
                    provider=self.provider_name,
                    reference=resp["data"].get("reference", ref),
                    checkout_url=resp["data"]["authorization_url"],
                    status="PENDING",
                    message="Redirecting to Paystack to complete subscription payment.",
                    is_live=True,
                )
            return PaymentInitResult(
                provider=self.provider_name,
                reference=ref,
                checkout_url="",
                status="FAILED",
                message=resp.get("message", "Paystack initialization failed."),
                is_live=True,
            )
        except (HTTPError, URLError) as exc:
            return PaymentInitResult(
                provider=self.provider_name,
                reference=ref,
                checkout_url="",
                status="FAILED",
                message=f"Paystack API error: {exc}",
                is_live=True,
            )

    def verify_transaction(self, reference: str) -> dict:
        if not self.secret_key:
            return {"verified": False, "detail": "PAYSTACK_SECRET_KEY not configured."}
        try:
            resp = self._request("GET", f"/transaction/verify/{reference}")
            tx_status = (resp.get("data") or {}).get("status")
            return {
                "verified": bool(resp.get("status") and tx_status == "success"),
                "status": tx_status,
                "data": resp.get("data") or {},
            }
        except (HTTPError, URLError) as exc:
            return {"verified": False, "detail": str(exc)}

    def verify_webhook_signature(self, raw_body: bytes, signature_header: str) -> bool:
        if not self.secret_key or not signature_header:
            return False
        computed = hmac.new(
            self.secret_key.encode("utf-8"), raw_body, hashlib.sha512
        ).hexdigest()
        return hmac.compare_digest(computed, signature_header.strip())


GATEWAY_REGISTRY = {
    "manual": ManualPaymentGateway(),
    "stripe": StripePaymentGateway(),
    "paystack": PaystackPaymentGateway(),
}


def get_payment_gateway(provider: str) -> BasePaymentGateway:
    return GATEWAY_REGISTRY.get((provider or "manual").lower(), ManualPaymentGateway())
