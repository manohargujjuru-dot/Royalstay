"""Bookings (online + walk-in), KYC, payments confirmation, check-in/out, invoices."""
from datetime import date, datetime

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from fastapi.responses import FileResponse, Response
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from .. import serializers as S
from ..database import get_db
from ..models import Booking, HotelSettings, RoomCategory, Service, ServiceRequest, Transaction, User
from ..schemas import AddonIn, BookingCreateIn, BookingUpdateIn, CheckInIn, CheckOutIn, KycReuseIn, KycVerifyIn, OfflinePaymentIn, PaymentConfirmIn, RefundIn
from ..security import FRONT_DESK, MANAGERS, STAFF_ROLES, get_current_user, require_roles
from ..services import engine, invoice
from ..services.audit import audit
from ..services.cache import cached_json
from ..services.events import hub
from ..services.notify import notify, notify_booking
from ..services.payments import gateway
from ..services.storage import kyc_path, save_kyc

router = APIRouter(prefix="/bookings", tags=["Bookings & front desk"])
BOOKING_VIEWERS = ("super_admin", "admin", "receptionist", "accounts")


def _owned(db: Session, code: str, user: User) -> Booking:
    b = engine.get_booking(db, code)
    if user.role == "customer" and b.customer_id != user.id:
        raise HTTPException(404, f"Booking {code} not found")
    if user.role not in ("customer",) + BOOKING_VIEWERS + ("service", "housekeeping"):
        raise HTTPException(403, "Not allowed")
    return b


def _changed(b: Booking, msg: str = "") -> dict:
    hub.publish("bookings", msg, id=b.code)
    return S.booking(b)


@router.get("")
def list_bookings(q: str = "", status: str = "", channel: str = "", date_type: str = Query("stay", alias="dateType"),
                  date_from: date | None = Query(None, alias="from"), date_to: date | None = Query(None, alias="to"),
                  user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    stmt = select(Booking).where(Booking.code.is_not(None)).order_by(Booking.id.desc())
    if user.role == "customer":
        stmt = stmt.where(or_(Booking.customer_id == user.id, Booking.guest_email == user.email))
    elif user.role not in BOOKING_VIEWERS:
        raise HTTPException(403, "Your role cannot list bookings")
    if q:
        like = f"%{q.strip()}%"
        stmt = stmt.where(or_(Booking.code.ilike(like), Booking.guest_name.ilike(like), Booking.guest_email.ilike(like), Booking.guest_phone.ilike(like)))
    if status:
        stmt = stmt.where(Booking.status == status)
    if channel:
        stmt = stmt.where(Booking.channel == channel)
    col = Booking.check_in if date_type == "stay" else Booking.created_at
    if date_from:
        stmt = stmt.where(col >= date_from)
    if date_to:
        stmt = stmt.where(col <= (date_to if date_type == "stay" else datetime.combine(date_to, datetime.max.time())))
    build = lambda: [S.booking(b) for b in db.scalars(stmt).all()]  # noqa: E731
    # the unfiltered staff list is identical for everyone who may see it
    if user.role in BOOKING_VIEWERS and not (q or status or channel or date_from or date_to):
        return cached_json("bookings", build)
    return build()


@router.post("", status_code=201)
def create(body: BookingCreateIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if user.role not in ("customer",) + FRONT_DESK:
        raise HTTPException(403, "Your role cannot create bookings")
    b, order = engine.create_booking(db, body, user)
    hub.publish("bookings", f"New {b.channel.lower()} booking {b.code} — {b.guest_name}" if b.status == "Confirmed" else "", id=b.code)
    return {"booking": S.booking(b), "order": order}


@router.get("/{code}")
def get_one(code: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return S.booking(_owned(db, code, user))


@router.patch("/{code}")
def modify(code: str, body: BookingUpdateIn, user: User = Depends(require_roles(*FRONT_DESK)), db: Session = Depends(get_db)):
    b = engine.modify_booking(db, engine.get_booking(db, code), body.check_in, body.check_out, body.category_id, body.adults, body.children, user)
    return _changed(b, f"Booking {b.code} modified")


@router.post("/{code}/cancel")
def cancel(code: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    b = _owned(db, code, user)
    if user.role not in ("customer",) + FRONT_DESK:
        raise HTTPException(403, "Not allowed")
    b, refund = engine.cancel_booking(db, b, user)
    hub.publish("bookings", f"Booking {b.code} cancelled", id=b.code)
    return {"booking": S.booking(b), "refund": refund}


# ---------------------------------------------------------------- add-on services after booking
def _addons(db: Session, b: Booking) -> list[dict]:
    q = select(ServiceRequest).where(ServiceRequest.booking_id == b.id, ServiceRequest.extra.is_(True)).order_by(ServiceRequest.id.desc())
    return [S.service_request(r) for r in db.scalars(q).all()]


@router.get("/{code}/addons")
def list_addons(code: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Services added to this booking after it was made (billed at check-out)."""
    return _addons(db, _owned(db, code, user))


@router.post("/{code}/addons", status_code=201)
def add_addon(code: str, body: AddonIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    b = _owned(db, code, user)
    if user.role not in ("customer",) + FRONT_DESK:
        raise HTTPException(403, "Your role cannot add services to a booking")
    if b.status not in ("Confirmed", "Checked-in"):
        raise HTTPException(400, "Services can only be added to a confirmed or checked-in booking")
    if b.check_out < date.today() or (b.status == "Confirmed" and b.check_out <= date.today()):
        raise HTTPException(400, "This stay has already ended")
    svc = db.get(Service, body.service_id)
    if not svc or not svc.available:
        raise HTTPException(404, "This service is not available")
    if svc.options and not body.option:
        raise HTTPException(400, f"Choose an option from the {svc.name} rate list")
    if not (b.check_in <= body.date <= b.check_out):
        raise HTTPException(400, "Pick a date within your stay")
    if body.date < date.today():
        raise HTTPException(400, "Pick today or a later date")
    engine.check_service_qty(svc, [(body.option, body.qty)], b.adults + b.children, engine.nights(b.check_in, b.check_out), engine.service_ordered(db, b, svc))
    charge = engine.unit_price(svc, b.category, body.option) * body.qty
    r = ServiceRequest(booking_id=b.id, service_id=svc.id, schedule=f"{body.date.isoformat()} {body.time}".strip(),
                       details=engine.line_details(svc, body.option, body.qty), charge=charge, extra=True, status="Pending")
    db.add(r)
    db.flush()
    audit(db, user.name, "Service", f"SR-{r.id} {svc.name} added to {b.code} by {'guest' if user.role == 'customer' else 'staff'} (₹{charge}, billed at check-out)")
    db.commit()
    notify("service_confirmed", b.guest_name, b.guest_email, b.guest_phone, service=f"{svc.name} (₹{charge:,}, booking {b.code})", schedule=r.schedule or "as requested")
    hub.publish("services", f"New service request: {svc.name} for {b.guest_name}")
    return S.service_request(r)


@router.post("/{code}/addons/{rid}/cancel")
def cancel_addon(code: str, rid: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    b = _owned(db, code, user)
    if user.role not in ("customer",) + FRONT_DESK:
        raise HTTPException(403, "Not allowed")
    r = db.get(ServiceRequest, rid)
    if not r or r.booking_id != b.id or not r.extra:
        raise HTTPException(404, "Service request not found")
    if r.status != "Pending":
        raise HTTPException(400, "Only a service that has not started yet can be cancelled")
    r.status = "Cancelled"
    audit(db, user.name, "Service", f"SR-{r.id} cancelled on {b.code}")
    db.commit()
    hub.publish("services", id=b.code)
    return S.service_request(r)


# ---------------------------------------------------------------- KYC
@router.post("/{code}/kyc")
def upload_kyc(code: str, file: UploadFile = File(...), user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    b = _owned(db, code, user)
    if user.role not in ("customer",) + FRONT_DESK:
        raise HTTPException(403, "Not allowed")
    if b.status in ("Checked-out", "Cancelled", "Expired"):
        raise HTTPException(400, "KYC cannot be changed for this booking")
    rel, original = save_kyc(file, b.code)
    b.kyc.file_path, b.kyc.original_name = rel, original
    if user.role in FRONT_DESK:  # original sighted at the counter
        b.kyc.status, b.kyc.verified_by, b.kyc.verified_at = "Verified", user.name, datetime.now()
    else:
        b.kyc.status = "Pending"
    audit(db, user.name, "KYC", f"{b.code} document uploaded ({b.kyc.doc_type})", "kyc")
    db.commit()
    return _changed(b)


@router.post("/{code}/kyc/reuse")
def reuse_kyc(code: str, body: KycReuseIn, user: User = Depends(require_roles(*FRONT_DESK)), db: Session = Depends(get_db)):
    """Attach a returning guest's previously uploaded document (matched on mobile number)."""
    b, old = engine.get_booking(db, code), engine.get_booking(db, body.from_booking)
    if b.status in ("Checked-out", "Cancelled", "Expired"):
        raise HTTPException(400, "KYC cannot be changed for this booking")
    if old.guest_phone != b.guest_phone:
        raise HTTPException(400, "That document belongs to a different guest")
    if not old.kyc or not old.kyc.file_path or old.kyc.status == "Rejected":
        raise HTTPException(404, "No reusable document on that booking")
    k = old.kyc
    b.kyc.doc_type, b.kyc.doc_number, b.kyc.file_path, b.kyc.original_name = k.doc_type, k.doc_number, k.file_path, k.original_name
    b.kyc.status, b.kyc.verified_by, b.kyc.verified_at = "Verified", user.name, datetime.now()
    audit(db, user.name, "KYC", f"{b.code} reused document from {old.code}", "kyc")
    db.commit()
    return _changed(b)


@router.get("/{code}/kyc/file")
def kyc_file(code: str, user: User = Depends(require_roles(*FRONT_DESK)), db: Session = Depends(get_db)):
    b = engine.get_booking(db, code)
    if not b.kyc or not b.kyc.file_path:
        raise HTTPException(404, "No document uploaded")
    audit(db, user.name, "KYC View", f"{b.code} document viewed", "kyc")
    db.commit()
    return FileResponse(kyc_path(b.kyc.file_path), filename=b.kyc.original_name)


@router.post("/{code}/kyc/verify")
def verify_kyc(code: str, body: KycVerifyIn, user: User = Depends(require_roles(*FRONT_DESK)), db: Session = Depends(get_db)):
    b = engine.get_booking(db, code)
    b.kyc.status, b.kyc.verified_by, b.kyc.verified_at = body.status, user.name, datetime.now()
    audit(db, user.name, "KYC", f"{b.code} KYC {body.status}", "kyc")
    db.commit()
    return _changed(b)


# ---------------------------------------------------------------- payments
@router.post("/{code}/payments/confirm")
def confirm_payment(code: str, body: PaymentConfirmIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    b = engine.confirm_online_payment(db, _owned(db, code, user), body.order_id, body.payment_id, body.signature)
    return _changed(b, f"New online booking {b.code} — {b.guest_name}")


@router.post("/{code}/payments")
def add_payment(code: str, body: OfflinePaymentIn, user: User = Depends(require_roles(*FRONT_DESK, "accounts")), db: Session = Depends(get_db)):
    b = engine.get_booking(db, code)
    if b.status in ("Cancelled", "Expired"):
        raise HTTPException(400, "Booking is not active")
    balance = engine.checkout_bill(db, b)["balance"] if b.status == "Checked-in" else max(0, b.total - b.paid)
    if body.amount > balance:
        raise HTTPException(400, f"Amount exceeds the balance due (₹{balance:,})")
    db.add(Transaction(code=engine.next_code(db, "TX", Transaction), booking_id=b.id, type="Payment", amount=body.amount, method=body.method,
                       status="Verified" if user.role in ("accounts",) + MANAGERS else "Pending", created_by=user.name, note=body.note))
    b.paid += body.amount
    b.pay_method = body.method
    audit(db, user.name, "Payment", f"{b.code} ₹{body.amount} via {body.method}", "payment")
    db.commit()
    notify_booking("payment_confirmed", b, amount=f"₹{body.amount:,}")
    hub.publish("payments")
    return _changed(b)


@router.post("/{code}/refunds")
def refund(code: str, body: RefundIn, user: User = Depends(require_roles(*MANAGERS, "accounts")), db: Session = Depends(get_db)):
    b = engine.get_booking(db, code)
    if body.amount > b.paid - b.refunded:
        raise HTTPException(400, f"Refund exceeds refundable amount (₹{b.paid - b.refunded:,})")
    online = db.scalar(select(Transaction).where(Transaction.booking_id == b.id, Transaction.type == "Payment", Transaction.status == "Verified").order_by(Transaction.id))
    ref = gateway().refund(online.gateway_ref if online else None, body.amount) if b.channel == "Online" else None
    db.add(Transaction(code=engine.next_code(db, "RF", Transaction), booking_id=b.id, type="Refund", amount=body.amount, method=b.pay_method,
                       status="Processed", gateway_ref=ref, created_by=user.name, note=body.reason))
    b.refunded += body.amount
    audit(db, user.name, "Refund", f"{b.code} refunded ₹{body.amount} — {body.reason}", "payment")
    db.commit()
    hub.publish("payments")
    return _changed(b)


# ---------------------------------------------------------------- front desk
@router.get("/{code}/assignable-rooms")
def assignable(code: str, _: User = Depends(require_roles(*FRONT_DESK)), db: Session = Depends(get_db)):
    b = engine.get_booking(db, code)
    return [S.room(r) for r in engine.assignable_rooms(db, b.category_id, b.check_in, b.check_out, b)]


@router.post("/{code}/check-in")
def check_in(code: str, body: CheckInIn, user: User = Depends(require_roles(*FRONT_DESK)), db: Session = Depends(get_db)):
    b = engine.check_in(db, engine.get_booking(db, code), body.room_no, user)
    hub.publish("rooms")
    return _changed(b, f"{b.guest_name} checked in to Room {b.room_no}")


@router.get("/{code}/bill")
def bill(code: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return engine.checkout_bill(db, _owned(db, code, user))


@router.post("/{code}/check-out")
def check_out(code: str, body: CheckOutIn, user: User = Depends(require_roles(*FRONT_DESK)), db: Session = Depends(get_db)):
    b = engine.get_booking(db, code)
    result = engine.check_out(db, b, body.method, user)
    hub.publish("rooms")
    hub.publish("housekeeping", f"Room {b.room_no} needs cleaning")
    return {"booking": _changed(b, f"{b.guest_name} checked out of Room {b.room_no}"), "bill": result}


@router.get("/{code}/invoice.pdf")
def invoice_pdf(code: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    b = _owned(db, code, user)
    if user.role not in ("customer",) + BOOKING_VIEWERS:
        raise HTTPException(403, "Not allowed")
    bill_data = engine.checkout_bill(db, b) if b.status in ("Checked-in", "Checked-out") else {**engine.bill_for(db, b), "extras": 0}
    names = {s.id: s.name for s in db.scalars(select(Service)).all()}
    pdf = invoice.render(b, db.get(RoomCategory, b.category_id), db.get(HotelSettings, 1), bill_data, names)
    return Response(pdf, media_type="application/pdf", headers={"Content-Disposition": f'inline; filename="invoice-{b.code}.pdf"'})
