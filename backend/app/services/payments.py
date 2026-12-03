"""Payment gateway abstraction.

* MockGateway  – development: orders are created locally and any signature "mock" is accepted.
* RazorpayGateway – production: real order creation + HMAC-SHA256 signature verification
  (signature = HMAC(key_secret, f"{order_id}|{payment_id}")) and refunds API."""
import hashlib
import hmac
import secrets

import httpx

from ..config import settings


class GatewayError(Exception):
    pass


class MockGateway:
    name = "mock"

    def create_order(self, amount: int, receipt: str) -> dict:
        return {"orderId": f"order_mock_{secrets.token_hex(6)}", "amount": amount, "currency": "INR", "provider": self.name, "key": "mock"}

    def verify(self, order_id: str, payment_id: str, signature: str) -> bool:
        return order_id.startswith("order_mock_") and signature == "mock"

    def refund(self, payment_ref: str | None, amount: int) -> str:
        return f"rfnd_mock_{secrets.token_hex(5)}"


class RazorpayGateway:
    name = "razorpay"
    base = "https://api.razorpay.com/v1"

    def __init__(self) -> None:
        if not (settings.RAZORPAY_KEY_ID and settings.RAZORPAY_KEY_SECRET):
            raise GatewayError("Razorpay keys are not configured")
        self.auth = (settings.RAZORPAY_KEY_ID, settings.RAZORPAY_KEY_SECRET)

    def create_order(self, amount: int, receipt: str) -> dict:
        r = httpx.post(f"{self.base}/orders", json={"amount": amount * 100, "currency": "INR", "receipt": receipt}, auth=self.auth, timeout=20)
        if r.status_code >= 400:
            raise GatewayError(r.text)
        data = r.json()
        return {"orderId": data["id"], "amount": amount, "currency": "INR", "provider": self.name, "key": settings.RAZORPAY_KEY_ID}

    def verify(self, order_id: str, payment_id: str, signature: str) -> bool:
        expected = hmac.new(settings.RAZORPAY_KEY_SECRET.encode(), f"{order_id}|{payment_id}".encode(), hashlib.sha256).hexdigest()
        return hmac.compare_digest(expected, signature)

    def refund(self, payment_ref: str | None, amount: int) -> str:
        if not payment_ref:
            raise GatewayError("No gateway payment reference to refund")
        r = httpx.post(f"{self.base}/payments/{payment_ref}/refund", json={"amount": amount * 100}, auth=self.auth, timeout=20)
        if r.status_code >= 400:
            raise GatewayError(r.text)
        return r.json()["id"]


def gateway():
    return RazorpayGateway() if settings.PAYMENT_PROVIDER == "razorpay" else MockGateway()
