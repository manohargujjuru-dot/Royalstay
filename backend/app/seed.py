"""Demo data — mirrors the frontend demo, with dates relative to *today*, plus 6 months of history
so dashboards and reports have realistic numbers.  Run:  python -m app.seed"""
import random
from datetime import date, datetime, time, timedelta
from pathlib import Path

from reportlab.lib.pagesizes import A6
from reportlab.pdfgen import canvas
from sqlalchemy import inspect, select, text

from .config import settings
from .database import Base, SessionLocal, engine
from .models import (AuditLog, Booking, BookingService, Coupon, HotelSettings, HousekeepingTask, KycDocument, MaintenanceTicket,
                     NotificationLog, NotificationTemplate, Room, RoomCategory, Service, ServiceRequest, Transaction, User)
from .security import hash_password
from .services.pricing import calc_bill

U = lambda pid, w=1200: f"https://images.unsplash.com/{pid}?auto=format&fit=crop&w={w}&q=80"  # noqa: E731

CATEGORIES = [
    dict(id="standard", name="Standard Room", rate=3499, extra_bed=800, max_adults=2, max_children=1, bed_type="Queen Bed", size_sqft=280,
         description="A refined, comfortable retreat with elegant interiors, perfect for solo travellers and couples on a short stay.",
         amenities=["Free Wi-Fi", "Air Conditioning", "Smart TV", "Tea / Coffee Maker", "Rain Shower", "Work Desk"],
         images=[U("photo-1631049307264-da0ec9d70304"), U("photo-1590490360182-c33d57733427"), U("photo-1595576508898-0ad5c879a061")], pano="/panos/standard-room.jpg"),
    dict(id="deluxe", name="Deluxe Room", rate=5499, extra_bed=1000, max_adults=2, max_children=2, bed_type="King Bed", size_sqft=360,
         description="Spacious king room with premium linens, a cosy seating nook and sweeping city views from floor-to-ceiling windows.",
         amenities=["Free Wi-Fi", "Air Conditioning", "Smart TV", "Mini Bar", "Room Service", "Safe Locker", "Rain Shower", "City View"],
         images=[U("photo-1611892440504-42a792e24d32"), U("photo-1582719478250-c89cae4dc85b"), U("photo-1595576508898-0ad5c879a061")], pano="/panos/deluxe-room.jpg"),
    dict(id="premium", name="Premium Room", rate=7999, extra_bed=1200, max_adults=3, max_children=2, bed_type="King Bed + Sofa Bed", size_sqft=450,
         description="Elevated comfort with a private balcony overlooking the pool, marble bathroom with bathtub and curated in-room bar.",
         amenities=["Free Wi-Fi", "Air Conditioning", "Smart TV", "Mini Bar", "Room Service", "Safe Locker", "Bathtub", "Pool View", "Private Balcony"],
         images=[U("photo-1618773928121-c32242e63f39"), U("photo-1596394516093-501ba68a0ba6"), U("photo-1591088398332-8a7791972843")], pano="/panos/premium-room.jpg"),
    dict(id="suite", name="Royal Suite", rate=14999, extra_bed=1500, max_adults=4, max_children=2, bed_type="Super King Bed", size_sqft=820,
         description="Our signature suite: separate living room, jacuzzi, dedicated butler and panoramic views — royalty, redefined.",
         amenities=["Free Wi-Fi", "Air Conditioning", "Smart TV", "Mini Bar", "Butler Service", "Living Area", "Jacuzzi", "Bathtub", "Private Balcony", "City View"],
         images=[U("photo-1578683010236-d716f9a3f461"), U("photo-1590490360182-c33d57733427"), U("photo-1560448204-e02f11c3d0e2")], pano="/panos/suite-lounge.jpg"),
]
ROOM_PLAN = {"standard": [101, 102, 103, 104, 105, 106], "deluxe": [201, 202, 203, 204, 205, 206], "premium": [301, 302, 303, 304], "suite": [401, 402]}
ROOM_STATUS = {102: "Occupied", 104: "Cleaning", 201: "Occupied", 203: "Reserved", 205: "Maintenance", 302: "Occupied", 304: "Cleaning", 401: "Occupied", 106: "Blocked"}

SERVICES = [
    ("spa", "Spa & Wellness", "Signature 60-minute Ayurvedic massage & aromatherapy session.", 2499, "per person", "photo-1544161515-4ab6ce6db874", "Wellness", True),
    ("cab", "Cab / Taxi", "Chauffeur-driven sedan. The fare depends on the distance you travel.", 2200, "per day", "photo-1449965408869-eaa3f722e40d", "Transport", True),
    ("airport", "Airport Pickup & Drop", "Luxury sedan transfer to/from Rajiv Gandhi International Airport.", 1499, "per trip", "photo-1436491865332-7a61a109cc05", "Transport", True),
    ("guide", "Tourist Guide", "Certified city guide for heritage walks — Charminar, Golconda & more.", 1800, "per day", "photo-1469854523086-cc02fe5d8800", "Experiences", True),
    ("food", "Restaurant & Food Package", "Breakfast, lunch & dinner buffet at The Royal Table.", 1999, "per person / day", "photo-1414235077428-338989a2e8c0", "Dining", True),
    ("laundry", "Laundry", "Same-day wash, dry-clean & press service.", 499, "per bag", "photo-1545173168-9f1947eebb7f", "Housekeeping", True),
    ("extrabed", "Extra Bed", "Rollaway bed with fresh linen and pillows.", 1000, "per night", "photo-1505693416388-ac5ce068fe85", "Room", True),
    ("candle", "Candlelight Dinner", "Private poolside dinner for two with a curated 5-course menu.", 5999, "per couple", "photo-1559339352-11d035aa65de", "Dining", False),
]

STAFF = [
    ("Arjun Rao", "superadmin@royalstay.com", "9000000001", "super_admin", "Active"),
    ("Meera Kapoor", "manager@royalstay.com", "9000000002", "admin", "Active"),
    ("Rahul Verma", "reception@royalstay.com", "9000000003", "receptionist", "Active"),
    ("Sneha Iyer", "reception2@royalstay.com", "9000000004", "receptionist", "Active"),
    ("Lakshmi Devi", "housekeeping@royalstay.com", "9000000005", "housekeeping", "Active"),
    ("Ravi Kumar", "hk2@royalstay.com", "9000000006", "housekeeping", "Active"),
    ("Imran Khan", "service@royalstay.com", "9000000007", "service", "Active"),
    ("Priya Nair", "accounts@royalstay.com", "9000000008", "accounts", "Active"),
    ("Vikram Shetty", "service2@royalstay.com", "9000000009", "service", "Inactive"),
]
STAFF_PASSWORD, CUSTOMER_PASSWORD = "staff@123", "Guest@123"

TEMPLATES = [
    ("customer_registration", "Customer Registration", "Customer", True, True, False, "Welcome to Royal Stay, {name}!", "Dear {name}, your Royal Stay account is ready. We look forward to hosting you."),
    ("booking_confirmed", "Booking Confirmation", "Customer", True, True, True, "Booking {code} confirmed", "Dear {name}, your booking {code} is confirmed for {check_in} – {check_out}. Total {total}, paid {paid}. Show this ID at check-in."),
    ("payment_confirmed", "Payment Confirmation", "Customer", True, True, True, "Payment received for {code}", "Dear {name}, we received your payment for booking {code}. Balance due: {balance}."),
    ("booking_cancelled", "Booking Cancellation", "Customer", True, True, True, "Booking {code} cancelled", "Dear {name}, booking {code} has been cancelled. Refund {refund} will reach your original payment method in 5–7 working days."),
    ("booking_modified", "Booking Modification", "Customer", True, True, True, "Booking {code} updated", "Dear {name}, booking {code} now runs {check_in} – {check_out}. New total {total}."),
    ("checkin", "Check-in Confirmation", "Customer", True, False, True, "Welcome to Royal Stay!", "Welcome {name}! You are checked in to Room {room}. Dial 9 for the front desk."),
    ("checkout", "Check-out & Invoice", "Customer", True, False, True, "Thank you for staying with us", "Dear {name}, thank you for staying at Royal Stay. Your invoice for {code} ({total}) has been emailed."),
    ("payment_reminder", "Payment Reminder", "Customer", True, True, True, "Payment reminder — {code}", "Dear {name}, a balance of {balance} is pending for booking {code}."),
    ("service_confirmed", "Additional Service Confirmation", "Customer", True, False, True, "{service} confirmed", "Dear {name}, your {service} is scheduled for {schedule}."),
    ("new_booking_alert", "New Booking Alert", "Staff", True, False, False, "New booking {code}", "New online booking {code} from {guest}."),
    ("room_booked", "Room Booked", "Staff", True, False, False, "Room booked — {code}", "{category}, room {room}, has been booked for {check_in} – {check_out} (booking {code}). Please plan housekeeping."),
    ("room_cleaning", "Room Ready for Cleaning", "Staff", False, True, False, "Room {room} needs cleaning", "Room {room} was checked out and needs cleaning."),
    ("service_assigned", "Service Request Assigned", "Staff", False, True, True, "New task: {service}", "Hi {name}, you have been assigned: {service} at {schedule}."),
]

POLICIES = {
    "terms": "Booking: All bookings are subject to availability and are confirmed only after a unique Booking ID is generated and shared with you.\nIdentity / KYC: A valid government-issued photo ID (Aadhaar, Passport, Driving Licence, Voter ID) is mandatory for every adult guest. Online bookings require ID upload during booking.\nCheck-in and check-out: Standard check-in is 12:00 PM and check-out is 11:00 AM. Early check-in or late check-out is subject to availability and may be chargeable.\nPayments: Advance, partial or full payment is accepted. Any outstanding balance must be settled at check-out. All prices are subject to applicable GST (12%).\nConduct: Guests are responsible for any damage to hotel property. The hotel reserves the right to refuse service in case of misconduct.",
    "privacy": "Information we collect: Name, contact details, ID documents, payment information and stay preferences provided during registration and booking.\nHow we use it: To process bookings, comply with legal guest-registration requirements, send confirmations and improve our services.\nKYC document security: Identity documents are stored privately and are accessible only to authorised front-office staff.\nSharing: We never sell your data. Information is shared only with payment processors and authorities when legally required.\nYour rights: You can view, update or request deletion of your personal data by contacting us.",
    "cancellation": "More than 7 days before check-in: 100% refund of the amount paid.\n3 to 7 days before check-in: 80% refund of the amount paid.\n24 hours to 3 days before check-in: 50% refund of the amount paid.\nLess than 24 hours or no-show: No refund.\nRefund timeline: Refunds are processed to the original payment method within 5–7 working days.",
    "hotel": "Smoking: Smoking is not permitted indoors.\nPets: Pets are not allowed.\nVisitors: All visitors must register at reception.",
}

FIRST = ["Aarav", "Vivaan", "Aditya", "Diya", "Ishaan", "Kiara", "Rohan", "Sara", "Arjun", "Myra", "Kabir", "Anika", "Reyansh", "Pari", "Vihaan", "Meera", "Sai", "Zara", "Dev", "Nisha", "John", "Emma", "Liam", "Olivia"]
LAST = ["Sharma", "Reddy", "Patel", "Iyer", "Gupta", "Khan", "Nair", "Rao", "Menon", "Singh", "Das", "Kapoor", "Smith", "Brown", "Joshi", "Bose"]


def _kyc_placeholder(code: str, doc_type: str) -> str:
    folder = Path(settings.UPLOAD_DIR) / "kyc"
    folder.mkdir(parents=True, exist_ok=True)
    path = folder / f"{code}-sample.pdf"
    c = canvas.Canvas(str(path), pagesize=A6)
    c.setFont("Helvetica-Bold", 12)
    c.drawString(20, 380, "SAMPLE ID DOCUMENT")
    c.setFont("Helvetica", 9)
    c.drawString(20, 360, f"{doc_type} — demo placeholder for {code}")
    c.drawString(20, 345, "Not a real identity document.")
    c.save()
    return f"kyc/{path.name}"


HOTEL_PHOTOS = [f"/images/hotel-{n}.jpg" for n in ("evening", "courtyard", "lobby", "seaside")]
DEFAULT_PANOS = {"standard": "/panos/standard-room.jpg", "deluxe": "/panos/deluxe-room.jpg", "premium": "/panos/premium-room.jpg", "suite": "/panos/suite-lounge.jpg"}


DEFAULT_RATES = {"cab": [{"label": "Up to 5 km", "price": 150}, {"label": "Up to 10 km", "price": 280}, {"label": "Up to 20 km", "price": 500}, {"label": "Up to 40 km", "price": 900}, {"label": "Full day, up to 80 km", "price": 2200}, {"label": "Other distance", "price": 25, "perKm": True}], "laundry": [{"label": "Shirt / T-shirt: wash & iron", "price": 60}, {"label": "Trousers / jeans: wash & iron", "price": 80}, {"label": "Saree: wash & iron", "price": 150}, {"label": "Suit (2 piece): dry clean", "price": 350}, {"label": "Jacket / dress: dry clean", "price": 220}, {"label": "Ironing only (per piece)", "price": 30}]}

# How much of each add-on one booking can order (like hotel booking sites):
#   per_person: up to the number of guests (spa)     once: each option at most once (airport pickup / drop)
#   per_day: one package for up to the stay's days (guide, candlelight dinner)
#   per_person_night: one meal plan for every guest for every night (food)    per_night: one per night (extra bed)
#   items: any number of each item or distance (laundry, cab)
QTY_RULES = {"spa": "per_person", "airport": "once", "guide": "per_day", "food": "per_person_night",
             "extrabed": "per_night", "candle": "per_day", "cab": "items", "laundry": "items"}
PACKAGES = {
    "airport": [{"label": "Pickup: airport to hotel", "price": 1499}, {"label": "Drop: hotel to airport", "price": 1499}],
    "guide": [{"label": "Half day (4 hours)", "price": 1000}, {"label": "Full day (8 hours)", "price": 1800}],
    "food": [{"label": "Breakfast only", "price": 499}, {"label": "Half board: breakfast + dinner", "price": 1299},
             {"label": "Full board: all meals", "price": 1999}],
}


def upgrade_db() -> None:
    """Bring a database created by an earlier version up to date without losing data."""
    columns = {c["name"] for c in inspect(engine).get_columns("additional_guests")}
    with engine.begin() as conn:
        if "contact" not in columns:
            conn.execute(text("ALTER TABLE additional_guests ADD COLUMN contact VARCHAR(20) NOT NULL DEFAULT ''"))
        if "address" not in columns:
            conn.execute(text("ALTER TABLE additional_guests ADD COLUMN address VARCHAR(300) NOT NULL DEFAULT ''"))
    service_columns = {c["name"] for c in inspect(engine).get_columns("services")}
    line_columns = {c["name"] for c in inspect(engine).get_columns("booking_services")}
    with engine.begin() as conn:
        if "options" not in service_columns:
            conn.execute(text("ALTER TABLE services ADD COLUMN options JSON"))
        if "option" not in line_columns:
            conn.execute(text("ALTER TABLE booking_services ADD COLUMN option VARCHAR(120) NOT NULL DEFAULT ''"))
    room_columns = {c["name"] for c in inspect(engine).get_columns("rooms")}
    if "pano" not in room_columns:
        with engine.begin() as conn:
            conn.execute(text("ALTER TABLE rooms ADD COLUMN pano VARCHAR(500) NOT NULL DEFAULT ''"))
    coupon_columns = {c["name"] for c in inspect(engine).get_columns("coupons")}
    booking_columns = {c["name"] for c in inspect(engine).get_columns("bookings")}
    with engine.begin() as conn:
        if "show_on_site" not in coupon_columns:
            conn.execute(text("ALTER TABLE coupons ADD COLUMN show_on_site BOOLEAN NOT NULL DEFAULT 1"))
        for name, kind in (("coupon_type", "VARCHAR(10)"), ("coupon_value", "INTEGER"), ("coupon_category", "VARCHAR(40)")):
            if name not in booking_columns:
                conn.execute(text(f"ALTER TABLE bookings ADD COLUMN {name} {kind}"))
        # bookings made before the terms were stored: copy them from the coupon as it is now (what they are billed at today)
        conn.execute(text("""UPDATE bookings SET coupon_type = (SELECT type FROM coupons WHERE coupons.code = bookings.coupon_code),
                                                  coupon_value = (SELECT value FROM coupons WHERE coupons.code = bookings.coupon_code),
                                                  coupon_category = (SELECT category_id FROM coupons WHERE coupons.code = bookings.coupon_code)
                             WHERE coupon_code IS NOT NULL AND coupon_type IS NULL
                               AND EXISTS (SELECT 1 FROM coupons WHERE coupons.code = bookings.coupon_code)"""))
    first_rules = "qty_rule" not in {c["name"] for c in inspect(engine).get_columns("services")}
    if first_rules:
        with engine.begin() as conn:
            conn.execute(text("ALTER TABLE services ADD COLUMN qty_rule VARCHAR(20) NOT NULL DEFAULT 'items'"))
    with SessionLocal() as db:
        for s in db.scalars(select(Service)):
            if first_rules:  # one-time: give each known add-on its booking rule and packages
                s.qty_rule = QTY_RULES.get(s.id, "items")
                if not s.options and s.id in PACKAGES:
                    s.options = PACKAGES[s.id]
            if s.options is None and s.id in DEFAULT_RATES:  # NULL = never set; [] = hotel removed its list
                s.options = DEFAULT_RATES[s.id]
            if s.id == "cab" and "8 hrs / 80 km" in (s.description or ""):
                s.description = "Chauffeur-driven sedan. The fare depends on the distance you travel."
        # the first version used flat stock photos as "panoramas"
        for c in db.scalars(select(RoomCategory)):
            if c.id in DEFAULT_PANOS and (not c.pano or "images.unsplash.com" in c.pano):
                c.pano = DEFAULT_PANOS[c.id]
        h = db.get(HotelSettings, 1)
        if h and not h.photos:
            h.photos = HOTEL_PHOTOS
        if h and "\n" not in (h.policies or {}).get("terms", ""):
            h.policies = POLICIES  # first version stored one paragraph per policy
        db.commit()


def seed(db) -> None:
    today = date.today()
    d = lambda n: today + timedelta(days=n)  # noqa: E731
    at = lambda n, h=10: datetime.combine(d(n), time(h, random.randint(0, 59)))  # noqa: E731
    random.seed(42)

    db.add(HotelSettings(id=1, name="Royal Stay", tagline="Luxury Hotel & Suites", phone="+91 98765 43210", email="reservations@royalstay.com",
                         address="12 Palace Road, Banjara Hills, Hyderabad, Telangana 500034", gstin="36ABCDE1234F1Z5",
                         description="Royal Stay blends heritage-inspired elegance with modern luxury in the heart of Hyderabad.",
                         map_embed="https://www.google.com/maps?q=Banjara+Hills+Hyderabad&output=embed", policies=POLICIES, photos=HOTEL_PHOTOS,
                         facilities=["Infinity Pool", "Royal Spa", "Fine Dining", "Fitness Centre", "High-Speed Wi-Fi", "Valet Parking", "Business Centre", "24×7 Concierge"]))
    cats = {}
    for c in CATEGORIES:
        cats[c["id"]] = RoomCategory(**c)
        db.add(cats[c["id"]])
    db.flush()
    for cid, nos in ROOM_PLAN.items():
        for no in nos:
            db.add(Room(no=str(no), category_id=cid, floor=no // 100, status=ROOM_STATUS.get(no, "Available")))
    svcs = {}
    for sid, name, desc, price, unit, img, cat, avail in SERVICES:
        svcs[sid] = Service(id=sid, options=DEFAULT_RATES.get(sid) or PACKAGES.get(sid, []), qty_rule=QTY_RULES.get(sid, "items"), name=name, description=desc, price=price, unit=unit, image=U(img), category=cat, available=avail)
        db.add(svcs[sid])
    db.flush()
    db.add_all([Coupon(code="ROYAL10", type="percent", value=10, label="10% off on room charges"),
                Coupon(code="WELCOME500", type="flat", value=500, label="₹500 off for new guests"),
                Coupon(code="SUITE20", type="percent", value=20, label="20% off on Royal Suite", category_id="suite")])
    for i, (ev, label, aud, e, s, w, subj, body) in enumerate(TEMPLATES, 1):
        db.add(NotificationTemplate(id=i, event=ev, label=label, audience=aud, email=e, sms=s, whatsapp=w, subject=subj, body=body))

    staff_pw = hash_password(STAFF_PASSWORD)
    users = {}
    for i, (name, email, phone, role, status) in enumerate(STAFF, 1):
        users[name] = User(name=name, email=email, phone=phone, role=role, status=status, verified=True, password_hash=staff_pw, last_login=at(0, 8) if status == "Active" else at(-15, 18))
        db.add(users[name])
    guest = User(name="Ananya Sharma", email="guest@royalstay.com", phone="9876543210", role="customer", verified=True,
                 password_hash=hash_password(CUSTOMER_PASSWORD), address="Jubilee Hills, Hyderabad", city="Hyderabad")
    db.add(guest)
    db.flush()

    def booking(code_no, name, email, phone, gender, age, cid, room, ci, co, adults, children, channel, status, services=(), paid="full",
                method="Card", kyc=("Aadhaar Card", "123456784521", "Verified"), created=-5, customer=None, refund_pct=0, pay_status="Verified"):
        b = Booking(code=f"RS-{today.year}-{code_no}", customer_id=customer.id if customer else None, category_id=cid, room_no=room,
                    check_in=d(ci), check_out=d(co), adults=adults, children=children, channel=channel, status=status, guest_name=name,
                    guest_email=email, guest_phone=phone, guest_gender=gender, guest_age=age, guest_address="Hyderabad", pay_method=method,
                    created_by=name if channel == "Online" else "Rahul Verma", created_at=at(created, 11))
        for sid, qty, day in services:
            b.services.append(BookingService(service_id=sid, qty=qty, service_date=d(day), unit_price=svcs[sid].price))
        b.total = calc_bill(cats[cid], b.check_in, b.check_out, [(s.unit_price, s.qty) for s in b.services])["total"]
        b.paid = b.total if paid == "full" else min(paid, b.total)
        if status == "Checked-in":
            b.checked_in_at = at(ci, 13)
        if status == "Checked-out":
            b.checked_in_at, b.checked_out_at = at(ci, 13), at(co, 10)
        if status == "Cancelled":
            b.cancelled_at = at(created + 2)
            b.refunded = int(b.paid * refund_pct / 100)
        db.add(b)
        db.flush()
        doc = KycDocument(booking_id=b.id, doc_type=kyc[0], doc_number=kyc[1], status=kyc[2], original_name=f"{kyc[0].split()[0].lower()}.pdf",
                          created_at=at(created, 11))
        doc.file_path = _kyc_placeholder(b.code, kyc[0])
        if kyc[2] == "Verified":
            doc.verified_by, doc.verified_at = "Rahul Verma", at(created, 12)
        db.add(doc)
        if b.paid:
            db.add(Transaction(code=f"TX-{b.id:05d}", booking_id=b.id, type="Payment", amount=b.paid, method=method, status=pay_status,
                               gateway_ref=f"pay_mock_{b.id}" if channel == "Online" else None, created_by=b.created_by, created_at=at(created, 11)))
        if b.refunded:
            db.add(Transaction(code=f"RF-{b.id:05d}", booking_id=b.id, type="Refund", amount=b.refunded, method=method, status="Processed",
                               created_by="Priya Nair", created_at=at(created + 2, 15), note="Cancellation as per policy"))
        return b

    # ---- history: ~6 months of completed stays for charts & reports
    rooms_by_cat = {k: [str(n) for n in v] for k, v in ROOM_PLAN.items()}
    n = 0
    for day in range(-180, -8):
        for _ in range(random.choices([3, 4, 5, 6], [2, 4, 3, 1])[0]):
            cid = random.choices(list(cats), [5, 4, 2, 1])[0]
            stay = random.randint(1, 4)
            channel = random.choices(["Online", "Walk-in"], [3, 1])[0]
            cancelled = random.random() < 0.08
            fname, lname = random.choice(FIRST), random.choice(LAST)
            svc_list = [(random.choice(["spa", "airport", "food", "laundry", "cab"]), random.randint(1, 2), day)] if random.random() < 0.35 else []
            n += 1
            booking(10000 + n, f"{fname} {lname}", f"{fname}.{lname}{n}@example.com".lower(), f"9{random.randint(100000000, 999999999)}",
                    random.choice(["Male", "Female"]), random.randint(22, 65), cid, None if cancelled else random.choice(rooms_by_cat[cid]),
                    day, day + stay, random.randint(1, cats[cid].max_adults), 0, channel, "Cancelled" if cancelled else "Checked-out",
                    services=svc_list, method=random.choice(["Card", "UPI", "Cash" if channel == "Walk-in" else "Net Banking"]),
                    created=day - random.randint(1, 25), refund_pct=random.choice([100, 80, 50]))

    # ---- current operational picture (same as the UI demo)
    b1001 = booking(1001, "Ananya Sharma", "guest@royalstay.com", "9876543210", "Female", 29, "deluxe", None, 0, 3, 2, 0, "Online", "Confirmed",
                    [("airport", 1, 0), ("spa", 2, 1)], paid=10000, method="UPI", created=-13, customer=guest)
    b1002 = booking(1002, "Rohan Mehta", "rohan.m@gmail.com", "9812345670", "Male", 41, "suite", None, 0, 2, 2, 1, "Online", "Confirmed",
                    [("food", 3, 0)], kyc=("Passport", "Z1234567", "Pending"))
    booking(1003, "Kavya Reddy", "kavya.r@yahoo.com", "9988776655", "Female", 34, "standard", "102", -2, 0, 1, 0, "Walk-in", "Checked-in", paid=4000, method="Cash", pay_status="Pending")
    b1004 = booking(1004, "David Thomas", "david.t@outlook.com", "9123456780", "Male", 52, "deluxe", "201", -3, 0, 2, 0, "Online", "Checked-in",
                    [("laundry", 2, -2), ("cab", 1, -1)])
    b1005 = booking(1005, "Fatima Begum", "fatima.b@gmail.com", "9345678901", "Female", 38, "premium", "302", -1, 2, 2, 2, "Online", "Checked-in",
                    [("guide", 1, 0)], paid=15000, method="UPI")
    booking(1006, "Sanjay Gupta", "sanjay.g@gmail.com", "9456789012", "Male", 45, "suite", "401", -4, 1, 2, 0, "Walk-in", "Checked-in", paid=50000)
    booking(1007, "Neha Joshi", "neha.j@gmail.com", "9567890123", "Female", 27, "deluxe", "203", 1, 4, 2, 1, "Online", "Confirmed", paid=5000, method="UPI",
            kyc=("Driving Licence", "TS0920190012345", "Pending"))
    booking(1008, "Ananya Sharma", "guest@royalstay.com", "9876543210", "Female", 29, "premium", "303", -76, -73, 2, 0, "Online", "Checked-out", created=-89, customer=guest)
    booking(1009, "Ananya Sharma", "guest@royalstay.com", "9876543210", "Female", 29, "standard", None, -146, -144, 1, 0, "Online", "Cancelled", method="UPI",
            created=-158, customer=guest, refund_pct=80)
    booking(1010, "Arvind Pillai", "arvind.p@gmail.com", "9678901234", "Male", 60, "standard", None, 2, 5, 2, 0, "Walk-in", "Confirmed", paid=3000, method="Cash")
    booking(1011, "Isha Malhotra", "isha.m@gmail.com", "9789012345", "Female", 31, "premium", None, 0, 1, 2, 0, "Online", "Confirmed", paid=0,
            method="—", kyc=("Aadhaar Card", "123456789981", "Pending"))
    booking(1012, "Karthik Subramanian", "karthik.s@gmail.com", "9890123456", "Male", 36, "deluxe", None, -7, -5, 2, 0, "Online", "Cancelled", created=-20, refund_pct=100)

    imran, vikram = users["Imran Khan"], users["Vikram Shetty"]
    db.add_all([
        ServiceRequest(booking_id=b1001.id, service_id="airport", schedule=f"{d(0)} 14:30", details="Flight 6E-2135 arriving 14:05, Terminal 1", assigned_to_id=imran.id, charge=1499),
        ServiceRequest(booking_id=b1004.id, service_id="laundry", schedule=f"{d(0)} 10:00", details="2 bags — dry clean suits", assigned_to_id=imran.id, status="In Progress", charge=998),
        ServiceRequest(booking_id=b1005.id, service_id="guide", schedule=f"{d(0)} 09:00", details="Golconda Fort & Qutb Shahi Tombs", assigned_to_id=vikram.id, status="Completed", charge=1800),
        ServiceRequest(booking_id=b1001.id, service_id="spa", schedule=f"{d(1)} 17:00", details="Couple massage — 2 persons", charge=4998),
        ServiceRequest(booking_id=b1002.id, service_id="food", schedule=f"{d(0)} 19:30", details="Jain meal for 1 guest", charge=5997),
        ServiceRequest(booking_id=b1004.id, service_id="cab", schedule=f"{d(-1)} 09:00", details="City tour", assigned_to_id=imran.id, status="Completed", charge=2200),
    ])
    db.add_all([
        MaintenanceTicket(room_no="205", issue="AC not cooling — compressor check", priority="High", reported_by="Ravi Kumar", status="In Progress", blocked=True, created_at=at(-1, 9)),
        MaintenanceTicket(room_no="106", issue="Bathroom tiles replacement", priority="Medium", reported_by="Lakshmi Devi", status="Open", blocked=True, created_at=at(-5, 9)),
        HousekeepingTask(room_no="104", type="Checkout Clean", assigned_to_id=users["Lakshmi Devi"].id, status="In Progress", created_at=at(0, 9)),
        HousekeepingTask(room_no="304", type="Checkout Clean", status="Pending", created_at=at(0, 10)),
    ])
    db.add_all([
        NotificationLog(recipient="Ananya Sharma", address="9876543210", event="Booking Confirmation", channel="WhatsApp", status="Delivered", created_at=at(0, 9)),
        NotificationLog(recipient="Rohan Mehta", address="rohan.m@gmail.com", event="Payment Confirmation", channel="Email", status="Delivered", created_at=at(0, 8)),
        NotificationLog(recipient="Isha Malhotra", address="9789012345", event="Payment Reminder", channel="SMS", status="Failed", error="Carrier timeout", created_at=at(0, 8)),
        AuditLog(user_name="System", action="Seed", detail="Demo data loaded", created_at=at(0, 7)),
    ])
    db.commit()


def init_db() -> None:
    Base.metadata.create_all(engine)
    if settings.AUTO_SEED:
        with SessionLocal() as db:
            if not db.scalar(select(User.id).limit(1)):
                seed(db)
    upgrade_db()


def reset_and_seed() -> None:
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    with SessionLocal() as db:
        seed(db)
    upgrade_db()


if __name__ == "__main__":
    reset_and_seed()
    print("Database reset and seeded.")
