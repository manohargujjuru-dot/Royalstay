"""Booking confirmation messages: room, stay, add-on services and bill, shaped for each channel."""
from html import escape

from sqlalchemy import select
from sqlalchemy.orm import Session, object_session

from ..models import Booking, HotelSettings, RoomCategory, Service, ServiceRequest
from . import invoice
from .pricing import calc_bill


def _inr(v: int) -> str:
    return f"₹{v:,}"


def _facts(db: Session, b: Booking) -> dict:
    cat = db.get(RoomCategory, b.category_id)
    hotel = db.get(HotelSettings, 1)
    names = {s.id: s.name for s in db.scalars(select(Service)).all()}
    # the chosen date and time of each add-on are stored on its service request
    when = {r.service_id: r.schedule for r in db.scalars(select(ServiceRequest).where(ServiceRequest.booking_id == b.id, ServiceRequest.extra.is_(False)))}
    addons = [(names.get(s.service_id, s.service_id) + (f" ({s.option})" if s.option else ""), s.qty, when.get(s.service_id) or (s.service_date.isoformat() if s.service_date else ""), s.unit_price * s.qty)
              for s in b.services]
    from .pricing import booking_coupon

    coupon = booking_coupon(db, b)
    bill = calc_bill(cat, b.check_in, b.check_out, [(s.unit_price, s.qty) for s in b.services], coupon, b.extra_discount, booked=True)
    return {"cat": cat, "hotel": hotel, "names": names, "addons": addons, "bill": bill}


def booking_confirmation(b: Booking) -> dict:
    """Returns {"bodies": {channel: text}, "html": str, "attachment": (filename, pdf bytes)}."""
    db = object_session(b)
    f = _facts(db, b)
    cat, hotel, bill = f["cat"], f["hotel"], f["bill"]
    stay = f"{b.check_in:%b %d, %Y} to {b.check_out:%b %d, %Y} ({bill['nights']} night{'s' if bill['nights'] != 1 else ''})"
    guests = f"{b.adults} adult(s), {b.children} child(ren)"
    balance = max(0, b.total - b.paid)

    rows = [("Booking ID", b.code), ("Room", f"{cat.name}{f' · Room {b.room_no}' if b.room_no else ''}"), ("Stay", stay),
            ("Check-in / out", f"{hotel.check_in_time} / {hotel.check_out_time}"), ("Guests", guests)]
    money = [(f"Room charges ({bill['nights']} × {_inr(bill['rate'])})", _inr(bill["room"]))]
    money += [(f"{name} × {qty}{f' ({at})' if at else ''}", _inr(amount)) for name, qty, at, amount in f["addons"]]
    if bill["discount"]:
        money.append(("Discount", f"- {_inr(bill['discount'])}"))
    money += [("GST (12%)", _inr(bill["tax"])), ("Total", _inr(b.total)), ("Paid", _inr(b.paid)), ("Balance due at hotel", _inr(balance))]

    addons_text = [f"• {name} × {qty}{f' on {at}' if at else ''}: {_inr(amount)}" for name, qty, at, amount in f["addons"]] or ["• None"]
    footer = f"{hotel.name}, {hotel.address}\nPhone {hotel.phone}"

    email = "\n".join([f"Dear {b.guest_name},", "", f"Your booking at {hotel.name} is confirmed.", "",
                       *[f"{k}: {v}" for k, v in rows], "", "Bill", *[f"{k}: {v}" for k, v in money], "",
                       "Please carry the photo ID you uploaded and show your Booking ID at check-in.", "", footer])
    whatsapp = "\n".join([f"*{hotel.name}: booking confirmed* ✅", f"Dear {b.guest_name},", "",
                          *[f"*{k}:* {v}" for k, v in rows], "", "*Add-on services*", *addons_text, "",
                          f"*Total:* {_inr(b.total)}  |  *Paid:* {_inr(b.paid)}  |  *Balance:* {_inr(balance)}", "", "Show this Booking ID at check-in.", footer])
    short = ", ".join(f"{name} x{qty}" for name, qty, _, _ in f["addons"])
    sms = (f"{hotel.name}: Booking {b.code} confirmed. {cat.name}, {b.check_in:%b %d}-{b.check_out:%b %d}. "
           f"{f'Add-ons: {short}. ' if short else ''}Total Rs.{b.total:,}, paid Rs.{b.paid:,}, balance Rs.{balance:,}.")

    def table(items, strong=()):
        return "".join(
            f'<tr><td style="padding:7px 12px;border-bottom:1px solid #eee;color:#6b7280">{escape(k)}</td>'
            f'<td style="padding:7px 12px;border-bottom:1px solid #eee;text-align:right;{"font-weight:700;color:#0b2d52" if k in strong else ""}">{escape(str(v))}</td></tr>'
            for k, v in items)

    html = (f'<div style="font-family:Arial,sans-serif;max-width:620px;margin:auto;border:1px solid #d4af37;background:#fcf8ee">'
            f'<div style="background:#0b2d52;color:#fff;padding:20px 24px"><div style="font-size:22px;font-weight:700;color:#d4af37">{escape(hotel.name)}</div>'
            f'<div>Booking confirmed</div></div><div style="padding:20px 24px"><p>Dear {escape(b.guest_name)}, your royal stay is reserved.</p>'
            f'<table style="width:100%;border-collapse:collapse;background:#fff">{table(rows, ("Booking ID",))}</table>'
            f'<h3 style="color:#0b2d52">Your bill</h3><table style="width:100%;border-collapse:collapse;background:#fff">{table(money, ("Total", "Balance due at hotel"))}</table>'
            f'<p style="margin-top:18px">Please carry the photo ID you uploaded and show your Booking ID at check-in. Your invoice is attached.</p>'
            f'<p style="color:#6b7280;font-size:12px">{escape(footer).replace(chr(10), "<br>")}</p></div></div>')

    pdf = invoice.render(b, cat, hotel, {**bill, "extras": 0}, f["names"])
    return {"bodies": {"Email": email, "WhatsApp": whatsapp, "SMS": sms}, "html": html, "attachment": (f"invoice-{b.code}.pdf", pdf)}
