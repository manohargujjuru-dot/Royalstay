"""Public website data: hotel info, categories, services, availability, coupon validation."""
from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import FileResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import serializers as S
from ..database import get_db
from ..config import settings
from ..models import ContactMessage, Coupon, HotelSettings, Room, RoomCategory, Service
from ..schemas import ContactIn
from ..services import engine
from ..services.events import hub
from ..services.notify import channel_ready, notify
from ..services.storage import media_path

router = APIRouter(tags=["Public website"])


@router.get("/hotel")
def hotel(db: Session = Depends(get_db)):
    return S.hotel(db.get(HotelSettings, 1))


@router.get("/media/{name}")
def media(name: str):
    return FileResponse(media_path(name))


@router.get("/categories")
def categories(db: Session = Depends(get_db)):
    return [S.category(c) for c in db.scalars(select(RoomCategory).order_by(RoomCategory.rate)).all()]


@router.get("/categories/{cid}")
def category(cid: str, db: Session = Depends(get_db)):
    c = db.get(RoomCategory, cid)
    if not c:
        raise HTTPException(404, "Category not found")
    return S.category(c)


@router.get("/services")
def services(db: Session = Depends(get_db)):
    return [S.service(s) for s in db.scalars(select(Service).order_by(Service.name)).all()]


@router.get("/availability")
def availability(check_in: date = Query(..., alias="checkIn"), check_out: date = Query(..., alias="checkOut"),
                 adults: int = 1, children: int = 0, db: Session = Depends(get_db)):
    if check_out <= check_in:
        raise HTTPException(400, "Check-out must be after check-in")
    return engine.availability(db, check_in, check_out, adults, children)


@router.get("/availability/rooms")
def available_rooms(category_id: str = Query(..., alias="categoryId"), check_in: date = Query(..., alias="checkIn"),
                    check_out: date = Query(..., alias="checkOut"), db: Session = Depends(get_db)):
    """All room numbers of a type, each with its own 360° view (or the type's) and whether it can be chosen for these dates."""
    if check_out <= check_in:
        raise HTTPException(400, "Check-out must be after check-in")
    cat = db.get(RoomCategory, category_id)
    if not cat or cat.status != "Active":
        raise HTTPException(404, "Room category not available")
    free = {r.no for r in engine.assignable_rooms(db, cat.id, check_in, check_out)}
    rooms = db.scalars(select(Room).where(Room.category_id == cat.id).order_by(Room.no)).all()
    # every room of the type is listed (so guests can look around any of them); only free ones can be chosen
    return [{"no": r.no, "floor": r.floor, "pano": r.pano or cat.pano or "", "ownPano": bool(r.pano), "available": r.no in free}
            for r in rooms]


@router.get("/availability/blocks")
def availability_blocks(db: Session = Depends(get_db)):
    """Room inventory + anonymised occupied date ranges, so the UI can compute availability instantly."""
    return engine.blocks(db)


@router.get("/coupons/validate")
def validate_coupon(code: str, category: str | None = None, db: Session = Depends(get_db)):
    c = db.get(Coupon, code.strip().upper())
    if not c or not c.active:
        raise HTTPException(404, "Invalid coupon code")
    if c.category_id and category and c.category_id != category:
        raise HTTPException(400, f"{c.code} is only valid for {db.get(RoomCategory, c.category_id).name}")
    return S.coupon(c)


@router.post("/contact", status_code=201)
def contact(body: ContactIn, db: Session = Depends(get_db)):
    same = db.scalar(select(ContactMessage.id).where(ContactMessage.email == body.email.lower(), ContactMessage.message == body.message, ContactMessage.handled.is_(False)))
    if not same:  # a double click must not create two enquiries
        db.add(ContactMessage(name=body.name, email=body.email.lower(), phone=body.phone, subject=body.subject, message=body.message))
        db.commit()
        notify("website_enquiry", "Front Office", settings.STAFF_ALERT_EMAIL, settings.STAFF_ALERT_PHONE, channels=["Email"],
               label="Website enquiry", message=f"{body.subject} from {body.name} ({body.phone}, {body.email}): {body.message}")
        # WhatsApp: the details to the hotel's enquiry number, and an acknowledgement to the visitor
        notify("website_enquiry", "Enquiry Desk", phone=settings.ENQUIRY_WHATSAPP, channels=["WhatsApp"], label="Enquiry alert",
               message=(f"*Royal Stay - New Enquiry*\nSubject: {body.subject}\nName: {body.name}\nMobile: {body.phone}\n"
                        f"Email: {body.email}\n\nMessage:\n{body.message}"))
        notify("website_enquiry", body.name, phone=body.phone, channels=["WhatsApp"], label="Enquiry acknowledgement",
               message=(f"Dear {body.name},\nThank you for contacting *Royal Stay*. We have received your enquiry about "
                        f"{body.subject} and our team will contact you within 24 hours.\n\nFor quick help: +91 {settings.ENQUIRY_WHATSAPP}"))
        hub.publish("notifications", f"New website enquiry from {body.name}")
    return {"ok": True}


@router.get("/messaging")
def messaging():
    """Which channels really send, so the website never claims a message went out when it did not."""
    return {"email": channel_ready("Email"), "sms": channel_ready("SMS"), "whatsapp": channel_ready("WhatsApp")}


@router.get("/coupons/offers")
def coupon_offers(db: Session = Depends(get_db)):
    """Active coupons marked "show on website", for the home-page offer slider and the booking page."""
    return [S.coupon(c) for c in db.scalars(select(Coupon).where(Coupon.active.is_(True), Coupon.show_on_site.is_(True)).order_by(Coupon.code)).all()]


@router.get("/coupons/active/{code}")
def coupon_if_active(code: str, db: Session = Depends(get_db)):
    c = db.get(Coupon, code.strip().upper())
    return S.coupon(c) if c and c.active else None
