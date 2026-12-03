"""Money maths — single source of truth for every bill (online, walk-in, modify, check-out).

All amounts are whole rupees; rounding is half-up (matches the frontend's Math.round)."""
from datetime import date
from types import SimpleNamespace
from decimal import ROUND_HALF_UP, Decimal

from ..config import settings
from ..models import Coupon, RoomCategory


def rnd(x: float | Decimal) -> int:
    return int(Decimal(str(x)).quantize(Decimal("1"), rounding=ROUND_HALF_UP))


def booking_coupon(db, b):
    """The coupon terms an existing booking is billed with: the copy stored on the booking when it was made."""
    if not b.coupon_code:
        return None
    if b.coupon_type:
        return SimpleNamespace(code=b.coupon_code, type=b.coupon_type, value=b.coupon_value or 0, category_id=b.coupon_category, active=True)
    return db.get(Coupon, b.coupon_code)  # bookings made before terms were stored (filled in on upgrade)


def nights(check_in: date, check_out: date) -> int:
    return max(0, (check_out - check_in).days)


def coupon_discount(coupon: Coupon | None, category_id: str, room_amount: int, booked: bool = False) -> int:
    """`booked`: the bill of a booking that already exists. Its coupon was valid when it was made, so the guest keeps
    the discount even if the coupon has since been switched off."""
    if not coupon or (not coupon.active and not booked):
        return 0
    if coupon.category_id and coupon.category_id != category_id:
        return 0
    if coupon.type == "percent":
        return rnd(room_amount * coupon.value / 100)
    return min(coupon.value, room_amount)


def calc_bill(category: RoomCategory, check_in: date, check_out: date, services: list[tuple[int, int]],
              coupon: Coupon | None = None, extra_discount: int = 0, booked: bool = False) -> dict:
    """services: list of (unit_price, qty)."""
    n = nights(check_in, check_out)
    room = category.rate * n
    svc = sum(price * qty for price, qty in services)
    discount = coupon_discount(coupon, category.id, room, booked) + max(0, extra_discount)
    taxable = max(0, room + svc - discount)
    tax = rnd(taxable * settings.TAX_RATE)
    return {"nights": n, "rate": category.rate, "room": room, "svc": svc, "discount": discount, "tax": tax, "total": taxable + tax}


def with_tax(amount: int) -> int:
    return amount + rnd(amount * settings.TAX_RATE)


def refund_pct(check_in: date, today: date) -> int:
    """Cancellation policy: >7 days 100%, 3–7 days 80%, 1–3 days 50%, <24h / no-show 0%."""
    days = (check_in - today).days
    if days > 7:
        return 100
    if days >= 3:
        return 80
    if days >= 1:
        return 50
    return 0


def advance_amount(total: int) -> int:
    return rnd(total * settings.ADVANCE_PCT / 100)
