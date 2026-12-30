"""Model → JSON shapes consumed by the React frontend (camelCase, same structure as the UI store)."""
from datetime import date, datetime

from . import models as m


def iso(d: date | datetime | None) -> str | None:
    if d is None:
        return None
    if isinstance(d, datetime):
        return d.strftime("%Y-%m-%d %H:%M")
    return d.isoformat()


def user(u: m.User, full: bool = True) -> dict:
    data = {"id": u.id, "name": u.name, "role": u.role, "status": u.status}
    if full:
        data |= {"email": u.email, "phone": u.phone, "verified": u.verified, "address": u.address, "city": u.city, "lastLogin": iso(u.last_login) or "—"}
    return data


def hotel(h: m.HotelSettings) -> dict:
    return {
        "name": h.name, "tagline": h.tagline, "description": h.description, "logo": h.logo, "phone": h.phone, "email": h.email,
        "address": h.address, "checkInTime": h.check_in_time, "checkOutTime": h.check_out_time, "mapEmbed": h.map_embed,
        "gstin": h.gstin, "photos": h.photos or [], "facilities": h.facilities or [], "policies": h.policies or {},
    }


def category(c: m.RoomCategory) -> dict:
    return {
        "id": c.id, "name": c.name, "rate": c.rate, "extraBed": c.extra_bed, "adults": c.max_adults, "children": c.max_children,
        "bed": c.bed_type, "size": c.size_sqft, "desc": c.description, "amenities": c.amenities or [], "images": c.images or [],
        "videos": c.videos or [], "pano": c.pano, "status": c.status,
    }


def room(r: m.Room) -> dict:
    return {"no": r.no, "categoryId": r.category_id, "floor": r.floor, "status": r.status, "pano": r.pano or ""}


def service(s: m.Service) -> dict:
    return {"id": s.id, "name": s.name, "desc": s.description, "price": s.price, "options": s.options or [], "unit": s.unit, "image": s.image, "available": s.available, "category": s.category, "qtyRule": s.qty_rule or "items"}


def coupon(c: m.Coupon) -> dict:
    return {"code": c.code, "type": c.type, "value": c.value, "label": c.label, "category": c.category_id, "active": c.active,
            "showOnSite": c.show_on_site is not False}


def kyc(k: m.KycDocument | None) -> dict:
    if not k:
        return {"type": "—", "number": "—", "status": "Pending", "file": None, "hasFile": False}
    return {"type": k.doc_type, "number": mask(k.doc_number), "status": k.status, "file": k.original_name or None, "hasFile": bool(k.file_path), "verifiedBy": k.verified_by}


def mask(num: str) -> str:
    """Never expose full ID numbers in list payloads."""
    num = num or ""
    return num if len(num) <= 4 else "X" * (len(num) - 4) + num[-4:]


def booking(b: m.Booking) -> dict:
    return {
        "id": b.code, "pk": b.id, "customerId": b.customer_id, "categoryId": b.category_id, "roomNo": b.room_no,
        "checkIn": iso(b.check_in), "checkOut": iso(b.check_out), "adults": b.adults, "children": b.children,
        "channel": b.channel, "status": b.status, "coupon": b.coupon_code, "extraDiscount": b.extra_discount,
        "couponTerms": {"type": b.coupon_type, "value": b.coupon_value, "category": b.coupon_category} if b.coupon_type else None,
        "guest": {"name": b.guest_name, "email": b.guest_email, "phone": b.guest_phone, "gender": b.guest_gender, "age": b.guest_age, "address": b.guest_address},
        "additionalGuests": [{"name": g.name, "age": g.age, "gender": g.gender, "contact": g.contact, "address": g.address} for g in b.additional_guests],
        "services": [{"id": s.service_id, "qty": s.qty, "date": iso(s.service_date), "price": s.unit_price, "option": s.option} for s in b.services],
        "payment": {"total": b.total, "paid": b.paid, "method": b.pay_method, "refunded": b.refunded},
        "kyc": kyc(b.kyc),
        "createdAt": iso(b.created_at.date()) if b.created_at else None, "bookedAt": iso(b.created_at), "createdBy": b.created_by,
        "checkedInAt": iso(b.checked_in_at), "checkedOutAt": iso(b.checked_out_at),
    }


def txn(t: m.Transaction) -> dict:
    return {
        "id": t.code, "bookingId": t.booking.code, "guest": t.booking.guest_name, "amount": t.amount, "method": t.method,
        "type": t.type, "date": iso(t.created_at.date()) if t.created_at else None, "status": t.status, "note": t.note, "by": t.created_by,
    }


def hk_task(t: m.HousekeepingTask) -> dict:
    return {"id": t.id, "room": t.room_no, "type": t.type, "assignedTo": t.assigned_to.name if t.assigned_to else "", "status": t.status, "since": t.created_at.strftime("%H:%M") if t.created_at else ""}


def ticket(t: m.MaintenanceTicket) -> dict:
    return {"id": f"MT-{t.id}", "pk": t.id, "room": t.room_no, "issue": t.issue, "priority": t.priority, "reportedBy": t.reported_by, "date": iso(t.created_at.date()) if t.created_at else None, "status": t.status, "blocked": t.blocked}


def service_request(r: m.ServiceRequest) -> dict:
    return {
        "id": f"SR-{r.id}", "pk": r.id, "bookingId": r.booking.code, "serviceId": r.service_id, "guest": r.booking.guest_name,
        "room": r.booking.room_no or "—", "schedule": r.schedule, "details": r.details, "assignedTo": r.assigned_to.name if r.assigned_to else "",
        "status": r.status, "charge": r.charge, "extra": r.extra,
    }


def template(t: m.NotificationTemplate) -> dict:
    return {"id": t.id, "key": t.event, "event": t.label, "audience": t.audience, "email": t.email, "sms": t.sms, "whatsapp": t.whatsapp, "subject": t.subject, "body": t.body}


def notif(n: m.NotificationLog) -> dict:
    return {"id": n.id, "to": n.recipient, "event": n.event, "channel": n.channel, "time": iso(n.created_at), "status": n.status, "error": n.error, "msg": n.message}


def audit(a: m.AuditLog) -> dict:
    return {"time": iso(a.created_at), "user": a.user_name, "action": a.action, "detail": a.detail}
