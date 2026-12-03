"""Room categories, physical rooms, services catalogue and coupons (management)."""
import re

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .. import serializers as S
from ..database import get_db
from ..models import Booking, Coupon, Room, RoomCategory, Service, User
from ..schemas import CategoryIn, CouponIn, RoomIn, RoomPanoIn, RoomStatusIn, ServiceIn
from ..security import FRONT_DESK, MANAGERS, STAFF_ROLES, require_roles, require_staff
from ..services import engine
from ..services.audit import audit
from ..services.events import hub
from ..services.storage import save_media

router = APIRouter(tags=["Inventory"])


def slug(name: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")[:40]


# ---------------------------------------------------------------- website media
@router.post("/media", status_code=201)
def upload_media(file: UploadFile = File(...), user: User = Depends(require_roles(*MANAGERS)), db: Session = Depends(get_db)):
    name = save_media(file)
    audit(db, user.name, "Media", f"Uploaded {file.filename}")
    db.commit()
    return {"url": f"/api/v1/media/{name}"}


# ---------------------------------------------------------------- categories
@router.post("/categories", status_code=201)
def create_category(body: CategoryIn, user: User = Depends(require_roles(*MANAGERS)), db: Session = Depends(get_db)):
    cid = body.id or slug(body.name)
    if db.get(RoomCategory, cid):
        raise HTTPException(409, "Category already exists")
    if db.scalar(select(RoomCategory).where(func.lower(RoomCategory.name) == body.name.strip().lower())):
        raise HTTPException(409, f'A category named "{body.name.strip()}" already exists; edit that one instead')
    c = RoomCategory(id=cid)
    _apply_category(c, body)
    db.add(c)
    audit(db, user.name, "Category", f"{c.name} created at ₹{c.rate}")
    db.commit()
    hub.publish("inventory")
    return S.category(c)


@router.put("/categories/{cid}")
def update_category(cid: str, body: CategoryIn, user: User = Depends(require_roles(*MANAGERS)), db: Session = Depends(get_db)):
    c = db.get(RoomCategory, cid)
    if not c:
        raise HTTPException(404, "Category not found")
    old_rate = c.rate
    _apply_category(c, body)
    audit(db, user.name, "Category", f"{c.name} updated" + (f" (rate ₹{old_rate} → ₹{c.rate})" if old_rate != c.rate else ""))
    db.commit()
    hub.publish("inventory")
    return S.category(c)


@router.delete("/categories/{cid}")
def delete_category(cid: str, user: User = Depends(require_roles(*MANAGERS)), db: Session = Depends(get_db)):
    """Only an unused category can be deleted; one with rooms, bookings or coupons is kept so history stays intact."""
    c = db.get(RoomCategory, cid)
    if not c:
        raise HTTPException(404, "Category not found")
    rooms = db.scalar(select(func.count()).select_from(Room).where(Room.category_id == cid))
    if rooms:
        raise HTTPException(409, f"{c.name} still has {rooms} room(s). Move them to another category or remove them first")
    bookings = db.scalar(select(func.count()).select_from(Booking).where(Booking.category_id == cid))
    if bookings:
        raise HTTPException(409, f"{c.name} has {bookings} booking(s) in its history, so it cannot be deleted. Set its status to Inactive to hide it from the website")
    coupon = db.scalar(select(Coupon.code).where(Coupon.category_id == cid))
    if coupon:
        raise HTTPException(409, f"Coupon {coupon} is limited to {c.name}. Change or remove that coupon first")
    db.delete(c)
    audit(db, user.name, "Category", f"{c.name} ({cid}) deleted")
    db.commit()
    hub.publish("inventory")
    return {"ok": True}


def _apply_category(c: RoomCategory, b: CategoryIn) -> None:
    c.name, c.rate, c.extra_bed, c.max_adults, c.max_children = b.name, b.rate, b.extra_bed, b.adults, b.children
    c.bed_type, c.size_sqft, c.description, c.amenities, c.status = b.bed, b.size, b.desc, b.amenities, b.status
    c.images, c.videos, c.pano = b.images or c.images or [], b.videos or c.videos or [], b.pano or c.pano or ""


# ---------------------------------------------------------------- rooms
@router.get("/rooms")
def rooms(_: User = Depends(require_staff), db: Session = Depends(get_db)):
    engine.sync_reserved(db)
    return [S.room(r) for r in db.scalars(select(Room).order_by(Room.no)).all()]


@router.post("/rooms", status_code=201)
def add_room(body: RoomIn, user: User = Depends(require_roles(*MANAGERS)), db: Session = Depends(get_db)):
    if db.get(Room, body.no):
        raise HTTPException(409, "Room number already exists")
    if not db.get(RoomCategory, body.category_id):
        raise HTTPException(404, "Category not found")
    r = Room(no=body.no, category_id=body.category_id, floor=int(body.no[:-2] or 0), status=body.status)
    db.add(r)
    audit(db, user.name, "Room", f"Room {r.no} added to {r.category_id}")
    db.commit()
    hub.publish("rooms")
    return S.room(r)


@router.patch("/rooms/{no}")
def set_room_status(no: str, body: RoomStatusIn, user: User = Depends(require_roles(*FRONT_DESK, "housekeeping")), db: Session = Depends(get_db)):
    r = db.get(Room, no)
    if not r:
        raise HTTPException(404, "Room not found")
    in_house = db.scalar(select(Booking).where(Booking.room_no == no, Booking.status == "Checked-in"))
    if in_house and body.status != "Occupied":
        raise HTTPException(409, f"Room {no} has an in-house guest ({in_house.code}); check them out first")
    if body.status == "Occupied" and not in_house:
        raise HTTPException(409, "Rooms become Occupied only through check-in")
    old, r.status = r.status, body.status
    audit(db, user.name, "Room Status", f"Room {no}: {old} → {body.status}")
    db.commit()
    hub.publish("rooms", f"Room {no} → {body.status}")
    return S.room(r)


@router.put("/rooms/{no}/pano")
def set_room_pano(no: str, body: RoomPanoIn, user: User = Depends(require_roles(*MANAGERS)), db: Session = Depends(get_db)):
    """Give one room number its own 360° view (empty = use the room type's view)."""
    r = db.get(Room, no)
    if not r:
        raise HTTPException(404, "Room not found")
    if body.pano and not body.pano.startswith(("/", "https://")):
        raise HTTPException(400, "Upload the 360° photo, or give an https:// link")
    r.pano = body.pano
    audit(db, user.name, "Room", f"Room {no} 360° view {'set' if body.pano else 'removed'}")
    db.commit()
    hub.publish("rooms")
    return S.room(r)


@router.delete("/rooms/{no}")
def delete_room(no: str, user: User = Depends(require_roles(*MANAGERS)), db: Session = Depends(get_db)):
    r = db.get(Room, no)
    if not r:
        raise HTTPException(404, "Room not found")
    if db.scalar(select(Booking).where(Booking.room_no == no)):
        raise HTTPException(409, "Room has booking history; set it to Blocked instead of deleting")
    db.delete(r)
    audit(db, user.name, "Room", f"Room {no} removed")
    db.commit()
    hub.publish("rooms")
    return {"ok": True}


# ---------------------------------------------------------------- services
@router.post("/services", status_code=201)
def create_service(body: ServiceIn, user: User = Depends(require_roles(*MANAGERS)), db: Session = Depends(get_db)):
    sid = body.id or slug(body.name)
    if db.get(Service, sid):
        raise HTTPException(409, "Service already exists")
    s = Service(id=sid)
    _apply_service(s, body)
    db.add(s)
    audit(db, user.name, "Service", f"{s.name} created at ₹{s.price}")
    db.commit()
    hub.publish("inventory")
    return S.service(s)


@router.put("/services/{sid}")
def update_service(sid: str, body: ServiceIn, user: User = Depends(require_roles(*MANAGERS)), db: Session = Depends(get_db)):
    s = db.get(Service, sid)
    if not s:
        raise HTTPException(404, "Service not found")
    _apply_service(s, body)
    audit(db, user.name, "Service", f"{s.name} updated (₹{s.price}, {'available' if s.available else 'unavailable'})")
    db.commit()
    hub.publish("inventory")
    return S.service(s)


def _apply_service(s: Service, b: ServiceIn) -> None:
    s.name, s.description, s.price, s.unit, s.category, s.available = b.name, b.desc, b.price, b.unit, b.category, b.available
    s.image = b.image or s.image or ""
    s.qty_rule = b.qty_rule
    if b.options is not None:
        s.options = [{"label": o.label, "price": o.price, **({"perKm": True} if o.per_km else {})} for o in b.options]


# ---------------------------------------------------------------- coupons
@router.get("/coupons")
def coupons(_: User = Depends(require_roles(*STAFF_ROLES)), db: Session = Depends(get_db)):
    return [S.coupon(c) for c in db.scalars(select(Coupon)).all()]


def _apply_coupon(c: Coupon, body: CouponIn) -> None:
    c.type, c.value, c.label, c.category_id, c.active, c.show_on_site = body.type, body.value, body.label, body.category, body.active, body.show_on_site
    if c.type == "percent" and c.value > 100:
        raise HTTPException(400, "Percentage cannot exceed 100")


def _describe_change(old: dict | None, c: Coupon) -> str:
    if old is None:
        return f"created ({c.type} {c.value})"
    if old["active"] != c.active and (old["type"], old["value"], old["category"]) == (c.type, c.value, c.category_id):
        return "activated" if c.active else "deactivated"
    return f"updated ({c.type} {c.value})"


@router.post("/coupons", status_code=201)
def upsert_coupon(body: CouponIn, user: User = Depends(require_roles(*MANAGERS, "accounts")), db: Session = Depends(get_db)):
    existing = db.get(Coupon, body.code)
    old = {"active": existing.active, "type": existing.type, "value": existing.value, "category": existing.category_id} if existing else None
    c = existing or Coupon(code=body.code)
    _apply_coupon(c, body)
    db.add(c)
    audit(db, user.name, "Coupon", f"{c.code} {_describe_change(old, c)}")
    db.commit()
    hub.publish("inventory")
    return S.coupon(c)


@router.put("/coupons/{code}")
def edit_coupon(code: str, body: CouponIn, user: User = Depends(require_roles(*MANAGERS, "accounts")), db: Session = Depends(get_db)):
    """Edit everything, including the code itself. Existing bookings keep the terms they were made with."""
    c = db.get(Coupon, code.strip().upper())
    if not c:
        raise HTTPException(404, "Coupon not found")
    old = {"active": c.active, "type": c.type, "value": c.value, "category": c.category_id}
    if body.code != c.code:
        if db.get(Coupon, body.code):
            raise HTTPException(409, f"A coupon named {body.code} already exists")
        renamed = Coupon(code=body.code)
        _apply_coupon(renamed, body)
        db.delete(c)
        db.add(renamed)
        audit(db, user.name, "Coupon", f"{code} renamed to {body.code} ({renamed.type} {renamed.value})")
        db.commit()
        hub.publish("inventory")
        return S.coupon(renamed)
    _apply_coupon(c, body)
    audit(db, user.name, "Coupon", f"{c.code} {_describe_change(old, c)}")
    db.commit()
    hub.publish("inventory")
    return S.coupon(c)


@router.delete("/coupons/{code}")
def delete_coupon(code: str, user: User = Depends(require_roles(*MANAGERS, "accounts")), db: Session = Depends(get_db)):
    c = db.get(Coupon, code.strip().upper())
    if not c:
        raise HTTPException(404, "Coupon not found")
    db.delete(c)
    audit(db, user.name, "Coupon", f"{c.code} deleted")
    db.commit()
    hub.publish("inventory")
    return {"ok": True}
