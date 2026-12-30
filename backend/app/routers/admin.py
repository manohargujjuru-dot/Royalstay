"""Users & roles, payments ledger, dashboard, reports, notifications, audit, hotel settings, real-time socket."""
import secrets
from datetime import date, timedelta

from fastapi import APIRouter, Depends, HTTPException, Query, WebSocket, WebSocketDisconnect
from fastapi.responses import Response
from sqlalchemy import func, select
from sqlalchemy.orm import lazyload, selectinload
from sqlalchemy.orm import Session

from .. import serializers as S
from ..config import settings
from ..database import SessionLocal, get_db
from ..models import (AuditLog, Booking, ContactMessage, HotelSettings, NotificationLog, NotificationTemplate, Room, ServiceRequest,
                      Transaction, User)
from ..schemas import BroadcastIn, HotelIn, TemplateToggleIn, UserIn
from ..security import MANAGERS, STAFF_ROLES, hash_password, phone_in_use, require_roles, require_staff, user_from_token
from ..services import reports
from ..services.audit import audit
from ..services.cache import cached_json
from ..services.events import hub
from ..services.notify import notify

router = APIRouter(tags=["Administration"])


# ---------------------------------------------------------------- users & roles
@router.get("/users")
def users(_: User = Depends(require_roles("super_admin")), db: Session = Depends(get_db)):
    return [S.user(u) for u in db.scalars(select(User).where(User.role != "customer").order_by(User.id)).all()]


@router.get("/users/staff")
def staff_directory(_: User = Depends(require_staff), db: Session = Depends(get_db)):
    """Minimal staff list (name/role/status) for task assignment dropdowns."""
    return [S.user(u, full=False) for u in db.scalars(select(User).where(User.role.in_(STAFF_ROLES)).order_by(User.name)).all()]


@router.post("/users", status_code=201)
def create_user(body: UserIn, actor: User = Depends(require_roles("super_admin")), db: Session = Depends(get_db)):
    if db.scalar(select(User).where(User.email == body.email.lower())):
        raise HTTPException(409, "Email already registered")
    if phone_in_use(db, body.phone):
        raise HTTPException(409, "This mobile number is already used by another account")
    temp = body.password or f"Rs@{secrets.token_urlsafe(6)}"
    u = User(name=body.name, email=body.email.lower(), phone=body.phone, role=body.role, status=body.status, verified=True, password_hash=hash_password(temp))
    db.add(u)
    audit(db, actor.name, "User", f"{u.name} ({u.role}) created")
    db.commit()
    notify("staff_invite", u.name, u.email, u.phone, channels=["Email"], label="Staff account invitation",
           message=f"Welcome to Royal Stay, {u.name}! Sign in at the staff portal with {u.email} / temporary password {temp}")
    out = S.user(u)
    if settings.DEMO_MODE and not body.password:
        out["tempPassword"] = temp
    return out


@router.patch("/users/{uid}")
def update_user(uid: int, body: UserIn, actor: User = Depends(require_roles("super_admin")), db: Session = Depends(get_db)):
    u = db.get(User, uid)
    if not u or u.role == "customer":
        raise HTTPException(404, "User not found")
    if u.id == actor.id and (body.status != "Active" or body.role != "super_admin"):
        raise HTTPException(400, "You cannot deactivate or demote your own account")
    if phone_in_use(db, body.phone, exclude_id=u.id):
        raise HTTPException(409, "This mobile number is already used by another account")
    u.name, u.email, u.phone, u.role, u.status = body.name, body.email.lower(), body.phone, body.role, body.status
    if body.password:
        u.password_hash = hash_password(body.password)
    audit(db, actor.name, "User", f"{u.name} updated → {u.role}, {u.status}")
    db.commit()
    return S.user(u)


# ---------------------------------------------------------------- payments ledger
@router.get("/payments/transactions")
def transactions(_: User = Depends(require_roles(*MANAGERS, "accounts", "receptionist")), db: Session = Depends(get_db)):
    q = select(Transaction).options(selectinload(Transaction.booking).options(lazyload(Booking.services), lazyload(Booking.additional_guests), lazyload(Booking.kyc))).where(Transaction.status != "Initiated").order_by(Transaction.id.desc())
    return cached_json("transactions", lambda: [S.txn(t) for t in db.scalars(q).all()])


@router.post("/payments/transactions/{code}/verify")
def verify_txn(code: str, user: User = Depends(require_roles(*MANAGERS, "accounts")), db: Session = Depends(get_db)):
    t = db.scalar(select(Transaction).where(Transaction.code == code))
    if not t or t.status != "Pending":
        raise HTTPException(404, "Pending transaction not found")
    t.status = "Verified"
    audit(db, user.name, "Payment", f"{code} verified (₹{t.amount} {t.method})", "payment")
    db.commit()
    hub.publish("payments")
    return S.txn(t)


@router.post("/payments/reminders/{code}")
def payment_reminder(code: str, user: User = Depends(require_roles(*MANAGERS, "accounts", "receptionist")), db: Session = Depends(get_db)):
    b = db.scalar(select(Booking).where(Booking.code == code))
    if not b:
        raise HTTPException(404, "Booking not found")
    notify("payment_reminder", b.guest_name, b.guest_email, b.guest_phone, code=b.code, balance=f"₹{max(0, b.total - b.paid):,}")
    return {"ok": True}


# ---------------------------------------------------------------- dashboard
@router.get("/dashboard/summary")
def summary(_: User = Depends(require_staff), db: Session = Depends(get_db)):
    return cached_json(f"summary:{date.today()}", lambda: _summary(db))


def _summary(db: Session) -> dict:
    today = date.today()
    rooms = db.scalars(select(Room)).all()
    count = lambda s: sum(r.status == s for r in rooms)  # noqa: E731
    bookings = db.scalars(select(Booking).where(Booking.status != "Expired")).all()
    live = [b for b in bookings if b.status not in ("Cancelled", "Pending")]
    paid = db.scalar(select(func.coalesce(func.sum(Transaction.amount), 0)).where(Transaction.type == "Payment", Transaction.status.in_(("Verified", "Pending")))) or 0
    refunded = db.scalar(select(func.coalesce(func.sum(Transaction.amount), 0)).where(Transaction.type == "Refund")) or 0
    return {
        "rooms": {"total": len(rooms), **{s.lower(): count(s) for s in ("Available", "Occupied", "Reserved", "Cleaning", "Maintenance", "Blocked")}},
        "bookings": {"today": sum(b.created_at.date() == today for b in bookings), "total": len(bookings), "cancelled": sum(b.status == "Cancelled" for b in bookings),
                     "arrivals": sum(b.check_in == today and b.status in ("Confirmed", "Checked-in") for b in bookings),
                     "departures": sum(b.check_out == today and b.status in ("Checked-in", "Checked-out") for b in bookings)},
        "revenue": {"total": paid - refunded, "pending": sum(max(0, b.total - b.paid) for b in live),
                    "services": db.scalar(select(func.coalesce(func.sum(ServiceRequest.charge), 0)).where(ServiceRequest.status != "Cancelled")) or 0},
        "monthly": reports.monthly(db),
    }


# ---------------------------------------------------------------- reports
@router.get("/reports/{kind}")
def report(kind: str, date_from: date = Query(None, alias="from"), date_to: date = Query(None, alias="to"), format: str = "json",
           _: User = Depends(require_roles(*MANAGERS, "accounts")), db: Session = Depends(get_db)):
    if kind not in reports.REPORTS:
        raise HTTPException(404, f"Unknown report. Available: {', '.join(reports.REPORTS)}")
    f, t = date_from or date.today() - timedelta(days=180), date_to or date.today() + timedelta(days=60)
    rows = reports.build(db, kind, f, t)
    title = reports.REPORTS[kind]
    if format == "xlsx":
        return Response(reports.to_xlsx(title, rows), media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                        headers={"Content-Disposition": f'attachment; filename="{kind}-report.xlsx"'})
    if format == "pdf":
        return Response(reports.to_pdf(title, f"{f:%b %d, %Y} – {t:%b %d, %Y} · {len(rows)} records", rows), media_type="application/pdf",
                        headers={"Content-Disposition": f'attachment; filename="{kind}-report.pdf"'})
    return {"title": title, "from": f.isoformat(), "to": t.isoformat(), "rows": rows}


# ---------------------------------------------------------------- notifications
@router.get("/notifications/templates")
def templates(_: User = Depends(require_roles(*MANAGERS)), db: Session = Depends(get_db)):
    return [S.template(t) for t in db.scalars(select(NotificationTemplate).order_by(NotificationTemplate.id)).all()]


@router.patch("/notifications/templates/{tid}")
def toggle_template(tid: int, body: TemplateToggleIn, user: User = Depends(require_roles(*MANAGERS)), db: Session = Depends(get_db)):
    t = db.get(NotificationTemplate, tid)
    if not t:
        raise HTTPException(404, "Template not found")
    setattr(t, body.ch, not getattr(t, body.ch))
    audit(db, user.name, "Notifications", f"{t.label}: {body.ch} {'on' if getattr(t, body.ch) else 'off'}")
    db.commit()
    return S.template(t)


@router.get("/notifications/log")
def notification_log(_: User = Depends(require_staff), db: Session = Depends(get_db)):
    return [S.notif(n) for n in db.scalars(select(NotificationLog).order_by(NotificationLog.id.desc()).limit(200)).all()]


@router.post("/notifications/broadcast")
def broadcast(body: BroadcastIn, user: User = Depends(require_roles(*MANAGERS)), db: Session = Depends(get_db)):
    today = date.today()
    if body.to == "All staff":
        people = [(u.name, u.email, u.phone) for u in db.scalars(select(User).where(User.role.in_(STAFF_ROLES), User.status == "Active"))]
    else:
        q = select(Booking)
        if body.to == "All in-house guests":
            q = q.where(Booking.status == "Checked-in")
        elif body.to == "Arrivals today":
            q = q.where(Booking.check_in == today, Booking.status == "Confirmed")
        else:
            q = q.where(Booking.status == "Confirmed", Booking.check_in >= today)
        people = [(b.guest_name, b.guest_email, b.guest_phone) for b in db.scalars(q)]
    for name, email, phone in people:
        notify("hotel_update", name, email, phone, channels=[body.channel], label="Hotel Update", message=body.msg)
    audit(db, user.name, "Broadcast", f"'{body.msg[:60]}' → {body.to} via {body.channel} ({len(people)})")
    db.commit()
    return {"sent": len(people)}


# ---------------------------------------------------------------- website enquiries
def _enquiry(m: ContactMessage) -> dict:
    return {"id": m.id, "name": m.name, "email": m.email, "phone": m.phone, "subject": m.subject, "message": m.message, "handled": m.handled, "time": S.iso(m.created_at)}


@router.get("/contact-messages")
def enquiries(_: User = Depends(require_roles(*MANAGERS)), db: Session = Depends(get_db)):
    return [_enquiry(m) for m in db.scalars(select(ContactMessage).order_by(ContactMessage.id.desc()).limit(300)).all()]


@router.post("/contact-messages/{mid}/handled")
def enquiry_handled(mid: int, user: User = Depends(require_roles(*MANAGERS)), db: Session = Depends(get_db)):
    m = db.get(ContactMessage, mid)
    if not m:
        raise HTTPException(404, "Message not found")
    m.handled = True
    audit(db, user.name, "Enquiry", f"Replied to {m.name} ({m.subject})")
    db.commit()
    return _enquiry(m)


# ---------------------------------------------------------------- audit & settings
@router.get("/audit")
def audit_log(limit: int = 300, _: User = Depends(require_roles("super_admin")), db: Session = Depends(get_db)):
    return [S.audit(a) for a in db.scalars(select(AuditLog).order_by(AuditLog.id.desc()).limit(min(limit, 2000))).all()]


@router.put("/hotel")
def update_hotel(body: HotelIn, user: User = Depends(require_roles(*MANAGERS)), db: Session = Depends(get_db)):
    h = db.get(HotelSettings, 1)
    for k, v in body.model_dump(exclude_none=True).items():
        setattr(h, k, v)
    audit(db, user.name, "Settings", "Hotel settings updated")
    db.commit()
    return S.hotel(h)


@router.post("/admin/reset-demo")
def reset_demo(_: User = Depends(require_roles("super_admin"))):
    if not settings.DEMO_MODE:
        raise HTTPException(403, "Demo reset is disabled")
    from ..seed import reset_and_seed
    reset_and_seed()
    hub.publish("reset", "Demo data was reset")
    return {"ok": True}


# ---------------------------------------------------------------- real-time
@router.websocket("/ws")
async def ws(websocket: WebSocket, token: str = ""):
    db = SessionLocal()
    try:
        user = user_from_token(db, token)
    finally:
        db.close()
    if not user or user.role not in STAFF_ROLES:
        await websocket.close(code=4401)
        return
    await hub.connect(websocket)
    try:
        while True:
            await websocket.receive_text()  # keep-alive pings from the client
    except WebSocketDisconnect:
        hub.disconnect(websocket)
