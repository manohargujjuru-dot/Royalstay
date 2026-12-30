"""Shared booking engine — the single source of truth used by BOTH the website (online)
and the reception desk (walk-in). Implements availability, double-booking prevention,
the guest lifecycle (book → KYC → pay → check-in → check-out) and room status rules."""
import re
import secrets
import threading
from datetime import date, datetime, timedelta

from fastapi import HTTPException
from sqlalchemy import and_, func, or_, select
from sqlalchemy.orm import Session

from ..config import settings
from ..models import (AdditionalGuest, Booking, BookingService, Coupon, HousekeepingTask, KycDocument, Room,
                      RoomCategory, Service, ServiceRequest, Transaction, User)
from ..schemas import BookingCreateIn
from . import validate
from .audit import audit
from .notify import notify, notify_booking, notify_housekeeping_booked
from .payments import gateway
from .pricing import advance_amount, booking_coupon, calc_bill, nights, refund_pct, with_tax

# Serialises availability-check + insert within this process. On PostgreSQL the
# SELECT ... FOR UPDATE on the category row additionally serialises across workers.
_booking_lock = threading.Lock()

UNSELLABLE = ("Maintenance", "Blocked")


def today() -> date:
    return date.today()


def now() -> datetime:
    return datetime.now()


# ------------------------------------------------------------------ helpers
def get_booking(db: Session, code: str) -> Booking:
    b = db.scalar(select(Booking).where(Booking.code == code))
    if not b:
        raise HTTPException(404, f"Booking {code} not found")
    return b


def next_code(db: Session, prefix: str, model) -> str:
    """Short unique human-readable code, e.g. TX-7F3A9C (collision-checked)."""
    while True:
        code = f"{prefix}-{secrets.token_hex(3).upper()}"
        if not db.scalar(select(model.id).where(model.code == code)):
            return code


def active_filter(at: datetime | None = None):
    """Bookings that hold inventory: Confirmed / Checked-in, and Pending ones still inside the payment hold window."""
    hold_from = (at or now()) - timedelta(minutes=settings.BOOKING_HOLD_MINUTES)
    return or_(Booking.status.in_(("Confirmed", "Checked-in")), and_(Booking.status == "Pending", Booking.created_at >= hold_from))


def overlap(ci: date, co: date):
    return and_(Booking.check_in < co, Booking.check_out > ci)


def expire_holds(db: Session) -> int:
    """Release unpaid online bookings whose hold window has passed."""
    cutoff = now() - timedelta(minutes=settings.BOOKING_HOLD_MINUTES)
    stale = db.scalars(select(Booking).where(Booking.status == "Pending", Booking.created_at < cutoff)).all()
    for b in stale:
        b.status = "Expired"
        for t in db.scalars(select(Transaction).where(Transaction.booking_id == b.id, Transaction.status == "Initiated")):
            t.status = "Failed"
    if stale:
        db.commit()
    return len(stale)


def stay_end(b: Booking) -> date:
    """A checked-in guest holds the room until they are checked out, even past the planned date."""
    return max(b.check_out, today() + timedelta(days=1)) if b.status == "Checked-in" else b.check_out


def _clash(stays: list, ci: date, co: date) -> bool:
    return any(i < co and o > ci for i, o in stays)


class _Snapshot:
    """Sellable rooms and inventory-holding bookings, loaded once per request.
    The database is remote (Neon), so every query costs a network round trip: availability used to ask
    several questions per room; now it asks two and works out the rest in memory."""

    def __init__(self, db: Session, category_ids, since: date):
        ids = list(category_ids)
        self.rooms: dict[str, list[Room]] = {c: [] for c in ids}
        self.books: dict[str, list[Booking]] = {c: [] for c in ids}
        for r in db.scalars(select(Room).where(Room.category_id.in_(ids), Room.status.not_in(UNSELLABLE)).order_by(Room.no)):
            self.rooms[r.category_id].append(r)
        for b in db.scalars(select(Booking).where(Booking.category_id.in_(ids), active_filter(),
                                                   or_(Booking.check_out > since, Booking.status == "Checked-in"))):
            self.books[b.category_id].append(b)


def _place(db: Session, category_id: str, ci: date, co: date, exclude_id: int | None = None, pin: str | None = None,
           snap: _Snapshot | None = None) -> tuple[list[str], int]:
    """Give every booking that holds inventory one physical room for its whole stay (guests never swap rooms).
    Returns the rooms still free for all of [ci, co), and how many overlapping bookings could not be placed.
    `pin` reserves that room for [ci, co) first, to test whether handing it out leaves a room for everyone else."""
    since = min(ci, today())
    snap = snap or _Snapshot(db, [category_id], since)
    plan = {r.no: [] for r in snap.rooms.get(category_id, [])}
    if pin:
        plan[pin].append((ci, co))
    waiting = []  # no room number yet
    for b in snap.books.get(category_id, []):
        if b.id == exclude_id or not (b.check_out > since or b.status == "Checked-in"):
            continue
        if b.room_no in plan:
            plan[b.room_no].append((b.check_in, stay_end(b)))
        else:
            waiting.append((b.check_in, stay_end(b)))
    unplaced = 0
    for i, o in sorted(waiting):
        fits = [no for no, stays in plan.items() if not _clash(stays, i, o)]
        if not fits:
            unplaced += _clash([(i, o)], ci, co)
            continue
        # share rooms already used during the requested dates, then pack back-to-back
        best = min(fits, key=lambda no: (not _clash(plan[no], ci, co), min([(i - end).days for _, end in plan[no] if end <= i], default=10_000)))
        plan[best].append((i, o))
    return [no for no, stays in plan.items() if not _clash(stays, ci, co)], unplaced


def sync_reserved(db: Session) -> int:
    """A room a guest picked shows as Reserved from their arrival day until check-in (only while it is free and clean)."""
    n = 0
    q = select(Booking).where(Booking.status == "Confirmed", Booking.room_no.is_not(None), Booking.check_in <= today(), Booking.check_out > today())
    for b in db.scalars(q):
        room = db.get(Room, b.room_no)
        if room and room.status == "Available":
            room.status, n = "Reserved", n + 1
    if n:
        db.commit()
    return n


def available_count(db: Session, category_id: str, ci: date, co: date, exclude_id: int | None = None, snap: _Snapshot | None = None) -> int:
    """How many more bookings of this category can be taken for the whole of [ci, co)."""
    free, unplaced = _place(db, category_id, ci, co, exclude_id, snap=snap)
    return max(0, len(free) - unplaced)


# One child more than the room is meant for is accepted; the website suggests an extra bed.
EXTRA_CHILDREN = 1


def availability(db: Session, ci: date, co: date, adults: int = 1, children: int = 0) -> list[dict]:
    expire_holds(db)
    cats = db.scalars(select(RoomCategory).where(RoomCategory.status == "Active")).all()
    snap = _Snapshot(db, [c.id for c in cats], min(ci, today()))
    out = []
    for c in cats:
        fits = c.max_adults >= adults and c.max_children + EXTRA_CHILDREN >= children
        n = nights(ci, co)
        out.append({"categoryId": c.id, "available": available_count(db, c.id, ci, co, snap=snap) if fits else 0, "fits": fits,
                    "nights": n, "rate": c.rate, "roomTotal": c.rate * n})
    return out


def assignable_rooms(db: Session, category_id: str, ci: date, co: date, booking: Booking | None = None) -> list[Room]:
    """Room numbers that can be given to this stay without leaving another booking roomless.
    For an arrival today the room must also be ready now; for a later arrival today's housekeeping state does not matter."""
    ex = booking.id if booking else None
    start = max(ci, today())
    snap = _Snapshot(db, [category_id], min(start, today()))
    _, short = _place(db, category_id, start, co, ex, snap=snap)
    out = []
    for r in snap.rooms.get(category_id, []):
        own = booking is not None and booking.room_no == r.no
        if ci <= today() and not (r.status == "Available" or (r.status == "Reserved" and own)):
            continue
        held = [b for b in snap.books.get(category_id, []) if b.room_no == r.no and b.id != ex and (b.check_out > start or b.status == "Checked-in")]
        if any(b.check_in < co and stay_end(b) > start for b in held):
            continue
        if _place(db, category_id, start, co, ex, pin=r.no, snap=snap)[1] <= short:
            out.append(r)
    return out


def _coupon(db: Session, code: str | None, category_id: str) -> Coupon | None:
    if not code:
        return None
    c = db.get(Coupon, code.upper())
    if not c or not c.active:
        raise HTTPException(400, "Invalid or expired coupon code")
    if c.category_id and c.category_id != category_id:
        raise HTTPException(400, f"Coupon {c.code} is only valid for a different room category")
    return c


def bill_for(db: Session, b: Booking, category: RoomCategory | None = None) -> dict:
    cat = category or db.get(RoomCategory, b.category_id)
    coupon = booking_coupon(db, b)
    return calc_bill(cat, b.check_in, b.check_out, [(s.unit_price, s.qty) for s in b.services], coupon, b.extra_discount, booked=True)


def rate_for(svc: Service, option: str) -> dict | None:
    """The chosen entry of a service's rate list. Prices always come from the server, never from the browser."""
    if not option:
        return None
    rate = next((r for r in (svc.options or []) if r["label"] == option), None)
    if not rate:
        raise HTTPException(400, f"'{option}' is not on the {svc.name} rate list")
    return rate


def unit_price(svc: Service, category: RoomCategory, option: str = "") -> int:
    """Rate-list entry if one is chosen; the extra bed follows the room category; otherwise the single price."""
    rate = rate_for(svc, option)
    if rate:
        return rate["price"]
    return category.extra_bed if svc.id == "extrabed" and category.extra_bed else svc.price


def line_details(svc: Service, option: str, qty: int) -> str:
    rate = rate_for(svc, option)
    if not rate:
        return f"Qty {qty}"
    return f"{option}: {qty} km" if rate.get("perKm") else f"{option} × {qty}"


def option_qty(details: str) -> tuple[str, int]:
    """Reads back line_details(): "Full day (8 hours) × 2", "Other distance: 12 km" or "Qty 3" (staff notes may follow " · ")."""
    head = (details or "").split(" · ")[0]
    m = re.match(r"^(.*?)(?: × (\d+)|: (\d+) km)$", head)
    if m:
        return m.group(1), int(m.group(2) or m.group(3))
    q = re.match(r"^Qty (\d+)$", head)
    return "", int(q.group(1)) if q else 1


def service_ordered(db: Session, b: Booking, svc: Service) -> list[tuple[str, int]]:
    """What a booking already has of one service: booked with the room, plus active add-ons."""
    have = [(s.option or "", s.qty) for s in b.services if s.service_id == svc.id]
    for r in db.scalars(select(ServiceRequest).where(ServiceRequest.booking_id == b.id, ServiceRequest.service_id == svc.id,
                                                     ServiceRequest.extra.is_(True), ServiceRequest.status != "Cancelled")):
        option, qty = option_qty(r.details)
        have.append((option if svc.options else "", qty))
    return have


def check_service_qty(svc: Service, lines: list[tuple[str, int]], guests: int, nights: int, ordered: list[tuple[str, int]] = ()) -> None:
    """How much of an add-on one booking may have, by the service's rule (as on hotel booking sites).
    `lines` are the (option, qty) being added now; `ordered` what the booking already has of this service."""
    rule = svc.qty_rule or "items"
    days = max(1, nights)
    allq = list(ordered) + list(lines)
    total = sum(q for _, q in allq)
    if any(q < 1 for _, q in lines):
        raise HTTPException(400, f"{svc.name}: quantity must be at least 1")
    if rule == "items":
        for option, q in lines:
            rate = rate_for(svc, option)
            if q > (500 if rate and rate.get("perKm") else 50):
                raise HTTPException(400, f"{svc.name} quantity cannot be more than {500 if rate and rate.get('perKm') else 50}")
    elif rule == "per_person":
        if total > guests:
            raise HTTPException(400, f"{svc.name} is per person: at most {guests} for the {guests} guest(s) on this booking")
    elif rule == "once":
        options = [o for o, _ in allq]
        if any(q != 1 for _, q in lines) or len(options) != len(set(options)):
            raise HTTPException(400, f"{svc.name}: each option can be booked once per booking" + (" — it is already added" if ordered else ""))
    elif rule == "per_day":
        if len({o for o, _ in allq}) > 1:
            raise HTTPException(400, f"{svc.name}: choose one package per booking")
        if total > days:
            raise HTTPException(400, f"{svc.name}: at most {days} day(s) for a {nights}-night stay")
    elif rule == "per_person_night":
        if len(allq) > 1:
            raise HTTPException(400, f"{svc.name}: one plan covers the whole stay — it is already on this booking" if ordered else f"{svc.name}: choose one plan")
        if total > guests * days:
            raise HTTPException(400, f"{svc.name}: at most {guests} guest(s) × {days} night(s)")
    elif rule == "per_night":
        if total > days:
            raise HTTPException(400, f"{svc.name}: at most one per night ({days})")


# ------------------------------------------------------------------ create
def create_booking(db: Session, data: BookingCreateIn, actor: User) -> tuple[Booking, dict | None]:
    is_staff = actor.role != "customer"
    channel = "Walk-in" if is_staff else "Online"
    ci, co = data.check_in, data.check_out
    if co <= ci:
        raise HTTPException(400, "Check-out must be after check-in")
    if ci < today():
        raise HTTPException(400, "Check-in date cannot be in the past")
    if nights(ci, co) > 30:
        raise HTTPException(400, "Maximum stay is 30 nights per booking")
    validate.booking_details(data, online=not is_staff)
    if data.kyc.from_booking:
        if not is_staff:
            raise HTTPException(403, "Only reception can reuse a stored ID")
        old = get_booking(db, data.kyc.from_booking)
        if old.guest_phone != data.guest.phone or not old.kyc:
            raise HTTPException(400, "That document belongs to a different guest")
        doc_type, doc_number = old.kyc.doc_type, old.kyc.doc_number
    else:
        doc_type, doc_number = data.kyc.type, validate.id_number(data.kyc.type, data.kyc.number)

    with _booking_lock:
        expire_holds(db)
        cat = db.scalar(select(RoomCategory).where(RoomCategory.id == data.category_id).with_for_update())
        if not cat or cat.status != "Active":
            raise HTTPException(404, "Room category not available")
        if data.adults > cat.max_adults or data.children > cat.max_children + EXTRA_CHILDREN:
            raise HTTPException(400, f"{cat.name} allows max {cat.max_adults} adults and {cat.max_children + EXTRA_CHILDREN} children")
        if available_count(db, cat.id, ci, co) < 1:
            raise HTTPException(409, f"Sorry — {cat.name} is sold out for the selected dates")
        if data.room_no:  # reception, or an online guest who picked a room number on the website
            if data.room_no not in {r.no for r in assignable_rooms(db, cat.id, ci, co)}:
                raise HTTPException(409, f"Room {data.room_no} is not available for these dates")

        coupon = _coupon(db, data.coupon, cat.id)
        svc_rows = []
        for s in data.services:
            svc = db.get(Service, s.id)
            if not svc or not svc.available:
                raise HTTPException(400, f"Service '{s.id}' is not available")
            if s.date and not (ci <= s.date <= co):
                raise HTTPException(400, f"{svc.name} date must be within the stay")
            svc_rows.append((svc, s.qty, s.date or ci, s.time, s.option))
        for sid in {svc.id for svc, *_ in svc_rows}:
            mine = [(o, q) for svc, q, _, _, o in svc_rows if svc.id == sid]
            check_service_qty(next(svc for svc, *_ in svc_rows if svc.id == sid), mine, data.adults + data.children, nights(ci, co))

        extra_discount = data.extra_discount if is_staff else 0
        bill = calc_bill(cat, ci, co, [(unit_price(svc, cat, o), q) for svc, q, _, _, o in svc_rows], coupon, extra_discount)
        if extra_discount and actor.role == "receptionist" and extra_discount > bill["room"] * settings.WALKIN_DISCOUNT_LIMIT_PCT / 100:
            raise HTTPException(403, f"Discounts above {settings.WALKIN_DISCOUNT_LIMIT_PCT}% need manager approval")

        g = data.guest
        b = Booking(
            customer_id=None if is_staff else actor.id, category_id=cat.id, room_no=data.room_no, check_in=ci, check_out=co,
            adults=data.adults, children=data.children, channel=channel, status="Confirmed" if is_staff else "Pending",
            guest_name=g.name, guest_email=g.email or (actor.email if not is_staff else ""), guest_phone=g.phone, guest_gender=g.gender,
            guest_age=g.age, guest_address=g.address, coupon_code=coupon.code if coupon else None, extra_discount=extra_discount,
            coupon_type=coupon.type if coupon else None, coupon_value=coupon.value if coupon else None,
            coupon_category=coupon.category_id if coupon else None,
            total=bill["total"], created_by=actor.name,
            created_at=now(),  # local time: the payment hold is measured from this
        )
        db.add(b)
        db.flush()
        b.code = f"RS-{today().year}-{1000 + b.id}"
        for svc, qty, d, _, o in svc_rows:
            b.services.append(BookingService(service_id=svc.id, qty=qty, service_date=d, unit_price=unit_price(svc, cat, o), option=o))
        for ag in data.additional_guests:
            b.additional_guests.append(AdditionalGuest(name=ag.name, age=ag.age, gender=ag.gender, contact=ag.contact, address=ag.address))
        b.kyc = KycDocument(doc_type=doc_type, doc_number=doc_number, status="Pending")
        for svc, qty, d, at, o in svc_rows:
            db.add(ServiceRequest(booking_id=b.id, service_id=svc.id, schedule=f"{d.isoformat()} {at}".strip(), details=line_details(svc, o, qty), charge=unit_price(svc, cat, o) * qty, extra=False))

        order = None
        if is_staff:
            if data.room_no and ci <= today():  # a later arrival must not tie the room up today
                db.get(Room, data.room_no).status = "Reserved"
            amount = data.payment.amount or 0
            if amount > b.total:
                raise HTTPException(400, f"Amount collected cannot be more than the total (Rs {b.total:,})")
            if amount > 0:
                db.add(Transaction(code=next_code(db, "TX", Transaction), booking_id=b.id, type="Payment", amount=amount,
                                   method=data.payment.method, status="Pending", created_by=actor.name, note="Collected at front desk"))
                db.flush()
                b.paid, b.pay_method = amount, data.payment.method
        else:
            amount = b.total if data.payment.mode == "full" else advance_amount(b.total)
            order = gateway().create_order(amount, b.code)
            b.gateway_order_id = order["orderId"]
            b.pay_method = data.payment.method
            db.add(Transaction(code=next_code(db, "TX", Transaction), booking_id=b.id, type="Payment", amount=amount,
                               method=data.payment.method, status="Initiated", gateway_ref=order["orderId"], created_by=actor.name))
        audit(db, actor.name, "Booking", f"{b.code} created ({channel}) — {cat.name}, {ci}→{co}, ₹{b.total}", "booking")
        db.commit()

    if is_staff:
        notify_booking("booking_confirmed", b)
        notify_housekeeping_booked(b)
        if b.paid:
            notify_booking("payment_confirmed", b)
    return b, order


def confirm_online_payment(db: Session, b: Booking, order_id: str, payment_id: str, signature: str) -> Booking:
    if b.status not in ("Pending", "Expired"):
        raise HTTPException(400, f"Booking is {b.status}; payment cannot be confirmed")
    if order_id != b.gateway_order_id:
        raise HTTPException(400, "Order does not belong to this booking")
    if not gateway().verify(order_id, payment_id, signature):
        raise HTTPException(400, "Payment signature verification failed")
    if not (b.kyc and b.kyc.file_path):
        raise HTTPException(400, "Please upload your ID document before payment")
    with _booking_lock:
        db.refresh(b)
        txn = db.scalar(select(Transaction).where(Transaction.booking_id == b.id, Transaction.gateway_ref == order_id))
        if not txn or b.status not in ("Pending", "Expired"):
            raise HTTPException(400, "This payment has already been processed")
        lapsed = b.status == "Expired" or b.created_at < now() - timedelta(minutes=settings.BOOKING_HOLD_MINUTES)
        # paid after the hold ran out: accept only if the room has not been sold in the meantime
        if lapsed and (b.check_in < today() or available_count(db, b.category_id, b.check_in, b.check_out, exclude_id=b.id) < 1):
            ref = gateway().refund(payment_id, txn.amount)
            b.status, txn.status = "Expired", "Failed"
            audit(db, b.guest_name, "Payment", f"{b.code} paid after the hold expired and the room was gone; Rs {txn.amount} refunded ({ref})", "payment")
            db.commit()
            raise HTTPException(409, "Your payment time ran out and the room has been taken. The amount will be refunded.")
        txn.status, txn.gateway_ref, txn.method = "Verified", payment_id, b.pay_method
        b.paid += txn.amount
        b.status = "Confirmed"
        if b.room_no and b.check_in <= today() and db.get(Room, b.room_no).status == "Available":
            db.get(Room, b.room_no).status = "Reserved"  # the room the guest picked is held for them
        db.commit()
    audit(db, b.guest_name, "Payment", f"{b.code} paid ₹{txn.amount} online ({payment_id})", "payment")
    db.commit()
    notify_booking("booking_confirmed", b)
    notify_booking("payment_confirmed", b, amount=f"₹{txn.amount:,}")
    notify("new_booking_alert", "Front Office", settings.STAFF_ALERT_EMAIL, settings.STAFF_ALERT_PHONE, code=b.code, guest=b.guest_name)
    notify_housekeeping_booked(b)
    return b


# ------------------------------------------------------------------ modify / cancel
def modify_booking(db: Session, b: Booking, ci: date | None, co: date | None, category_id: str | None, adults: int | None, children: int | None, actor: User) -> Booking:
    if b.status != "Confirmed":
        raise HTTPException(400, "Only confirmed (not yet checked-in) bookings can be modified")
    ci, co = ci or b.check_in, co or b.check_out
    category_id = category_id or b.category_id
    if co <= ci:
        raise HTTPException(400, "Check-out must be after check-in")
    if ci != b.check_in and ci < today():
        raise HTTPException(400, "Check-in date cannot be in the past")
    if co <= today():
        raise HTTPException(400, "Check-out must be after today")
    if nights(ci, co) > 30:
        raise HTTPException(400, "Maximum stay is 30 nights per booking")
    with _booking_lock:
        expire_holds(db)
        cat = db.get(RoomCategory, category_id)
        if not cat:
            raise HTTPException(404, "Category not found")
        a, c = adults or b.adults, b.children if children is None else children
        if a > cat.max_adults or c > cat.max_children + EXTRA_CHILDREN:
            raise HTTPException(400, f"{cat.name} allows max {cat.max_adults} adults and {cat.max_children + EXTRA_CHILDREN} children")
        if available_count(db, cat.id, ci, co, exclude_id=b.id) < 1:
            raise HTTPException(409, "No availability for the new dates / category")
        if b.room_no and (category_id != b.category_id or b.room_no not in {r.no for r in assignable_rooms(db, category_id, ci, co, b)}):
            room = db.get(Room, b.room_no)
            if room.status == "Reserved":
                room.status = "Available"
            b.room_no = None
        old = f"{b.category_id} {b.check_in}→{b.check_out}"
        if category_id != b.category_id:
            for line in b.services:
                if line.service_id == "extrabed" and cat.extra_bed:
                    line.unit_price = cat.extra_bed
        b.check_in, b.check_out, b.category_id, b.adults, b.children = ci, co, category_id, a, c
        b.total = bill_for(db, b, cat)["total"]
        audit(db, actor.name, "Modify", f"{b.code}: {old} ⇒ {category_id} {ci}→{co}, new total ₹{b.total}", "booking")
        db.commit()
    notify_booking("booking_modified", b)
    return b


def cancel_booking(db: Session, b: Booking, actor: User) -> tuple[Booking, int]:
    if b.status not in ("Pending", "Confirmed"):
        raise HTTPException(400, f"A {b.status.lower()} booking cannot be cancelled")
    refund = 0
    if b.status == "Confirmed" and b.paid:
        refund = int(b.paid * refund_pct(b.check_in, today()) / 100)
    if refund:
        online = db.scalar(select(Transaction).where(Transaction.booking_id == b.id, Transaction.type == "Payment", Transaction.status == "Verified").order_by(Transaction.id))
        ref = gateway().refund(online.gateway_ref if online else None, refund) if b.channel == "Online" else None
        db.add(Transaction(code=next_code(db, "RF", Transaction), booking_id=b.id, type="Refund", amount=refund, method=b.pay_method,
                           status="Processed", gateway_ref=ref, created_by=actor.name, note="Cancellation as per policy"))
        b.refunded += refund
    if b.room_no:
        room = db.get(Room, b.room_no)
        if room.status == "Reserved":
            room.status = "Available"
    for r in db.scalars(select(ServiceRequest).where(ServiceRequest.booking_id == b.id, ServiceRequest.status != "Completed")):
        r.status = "Cancelled"
    b.status, b.cancelled_at = "Cancelled", now()
    audit(db, actor.name, "Cancellation", f"{b.code} cancelled, refund ₹{refund}", "booking")
    db.commit()
    notify_booking("booking_cancelled", b, refund=f"₹{refund:,}")
    return b, refund


# ------------------------------------------------------------------ check-in / check-out
def check_in(db: Session, b: Booking, room_no: str, actor: User) -> Booking:
    if b.status != "Confirmed":
        raise HTTPException(400, f"Booking is {b.status}; check-in not possible")
    if b.check_in > today():
        raise HTTPException(400, f"Arrival date is {b.check_in:%b %d, %Y}; early check-in is not allowed")
    if b.check_out <= today():
        raise HTTPException(400, f"This stay ended on {b.check_out:%b %d, %Y}; cancel it or make a new booking")
    if not b.kyc or b.kyc.status != "Verified":
        raise HTTPException(400, "Verify the guest's KYC document before check-in")
    with _booking_lock:
        if room_no not in {r.no for r in assignable_rooms(db, b.category_id, b.check_in, b.check_out, b)}:
            raise HTTPException(409, f"Room {room_no} is not clean/available for this stay")
        if b.room_no and b.room_no != room_no:
            prev = db.get(Room, b.room_no)
            if prev.status == "Reserved":
                prev.status = "Available"
        db.get(Room, room_no).status = "Occupied"
        b.room_no, b.status, b.checked_in_at = room_no, "Checked-in", now()
        audit(db, actor.name, "Check-in", f"{b.code} → Room {room_no}", "booking")
        db.commit()
    notify_booking("checkin", b)
    return b


def checkout_bill(db: Session, b: Booking) -> dict:
    bill = bill_for(db, b)
    extras = sum(r.charge for r in db.scalars(select(ServiceRequest).where(ServiceRequest.booking_id == b.id, ServiceRequest.extra.is_(True), ServiceRequest.status != "Cancelled")))
    extras_tax = with_tax(extras) - extras
    total = bill["total"] + extras + extras_tax
    return {**bill, "extras": extras, "extrasTax": extras_tax, "tax": bill["tax"] + extras_tax, "total": total,
            "paid": b.paid, "refunded": b.refunded, "balance": max(0, total - b.paid)}


def check_out(db: Session, b: Booking, method: str, actor: User) -> dict:
    if b.status != "Checked-in":
        raise HTTPException(400, "Only checked-in guests can be checked out")
    bill = checkout_bill(db, b)
    if bill["balance"] > 0:
        db.add(Transaction(code=next_code(db, "TX", Transaction), booking_id=b.id, type="Payment", amount=bill["balance"], method=method,
                           status="Verified", created_by=actor.name, note="Final settlement at check-out"))
        b.paid += bill["balance"]
        b.pay_method = method
    b.total, b.status, b.checked_out_at = bill["total"], "Checked-out", now()
    room = db.get(Room, b.room_no)
    room.status = "Cleaning"
    for t in db.scalars(select(HousekeepingTask).where(HousekeepingTask.room_no == room.no, HousekeepingTask.status != "Done")):
        t.status = "Done"
    db.add(HousekeepingTask(room_no=room.no, type="Checkout Clean", status="Pending"))
    audit(db, actor.name, "Check-out", f"{b.code} – Room {room.no} → Cleaning Required, collected ₹{bill['balance']}", "booking")
    db.commit()
    notify_booking("checkout", b)
    notify("room_cleaning", "Housekeeping", settings.STAFF_ALERT_EMAIL, settings.STAFF_ALERT_PHONE, room=room.no)
    return {**bill, "collected": bill["balance"], "balance": 0}


# ------------------------------------------------------------------ public availability blocks (no PII)
def blocks(db: Session) -> dict:
    expire_holds(db)
    rows = db.scalars(select(Booking).where(active_filter(), or_(Booking.check_out >= today(), Booking.status == "Checked-in"))).all()
    return {
        "rooms": [{"no": r.no, "categoryId": r.category_id, "floor": r.floor, "status": r.status} for r in db.scalars(select(Room)).all()],
        "bookings": [{"categoryId": b.category_id, "roomNo": b.room_no, "checkIn": b.check_in.isoformat(), "checkOut": stay_end(b).isoformat(), "status": "Confirmed"} for b in rows],
    }
