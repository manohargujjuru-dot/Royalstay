"""End-to-end API tests: auth, RBAC, booking engine (double-booking prevention), front desk, payments, reports."""
from datetime import date, timedelta


import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.main import app  # noqa: E402

API = "/api/v1"
TODAY = date.today()
PDF = b"%PDF-1.4 test document"


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c


def login(c, email, pw="staff@123"):
    r = c.post(f"{API}/auth/login", json={"email": email, "password": pw})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['accessToken']}"}


@pytest.fixture(scope="module")
def H(client):
    return {
        "guest": login(client, "guest@royalstay.com", "Guest@123"),
        "admin": login(client, "superadmin@royalstay.com"),
        "manager": login(client, "manager@royalstay.com"),
        "rec": login(client, "reception@royalstay.com"),
        "hk": login(client, "housekeeping@royalstay.com"),
        "svc": login(client, "service@royalstay.com"),
        "acc": login(client, "accounts@royalstay.com"),
    }


def booking_body(cat="premium", ci=10, co=12, **kw):
    return {"categoryId": cat, "checkIn": str(TODAY + timedelta(days=ci)), "checkOut": str(TODAY + timedelta(days=co)), "adults": 2, "children": 0,
            "guest": {"name": "Test Guest", "email": "t@example.com", "phone": "9999999999", "gender": "Male", "age": 30, "address": "Hyd"},
            "services": [{"id": "spa", "qty": 1}], "kyc": {"type": "Passport", "number": "P1234567"}, "payment": {"method": "UPI", "mode": "full"}, **kw}


# ---------------------------------------------------------------- auth & RBAC
def test_health_and_public(client):
    assert client.get("/api/health").json()["status"] == "ok"
    assert len(client.get(f"{API}/categories").json()) == 4
    assert client.get(f"{API}/hotel").json()["name"] == "Royal Stay"


def test_login_rejects_bad_password(client):
    assert client.post(f"{API}/auth/login", json={"email": "guest@royalstay.com", "password": "nope"}).status_code == 401


def test_register_verify_and_reset(client):
    r = client.post(f"{API}/auth/register", json={"name": "New Person", "email": "new@example.com", "phone": "9000011111", "password": "Secret123"})
    assert r.status_code == 201
    otp = r.json()["devOtp"]
    assert client.post(f"{API}/auth/verify", json={"email": "new@example.com", "code": otp}).json()["user"]["verified"]
    code = client.post(f"{API}/auth/password/forgot", json={"email": "new@example.com"}).json()["devOtp"]
    assert client.post(f"{API}/auth/password/reset", json={"email": "new@example.com", "code": code, "newPassword": "Changed123"}).status_code == 200
    login(client, "new@example.com", "Changed123")


def test_register_rejects_duplicate_mobile(client):
    ok = client.post(f"{API}/auth/register", json={"name": "First Person", "email": "first@example.com", "phone": "9000022222", "password": "Secret123"})
    assert ok.status_code == 201, ok.text
    dup = client.post(f"{API}/auth/register", json={"name": "Second Person", "email": "second@example.com", "phone": "9000022222", "password": "Secret123"})
    assert dup.status_code == 409 and "mobile" in dup.json()["detail"].lower()
    seeded = client.post(f"{API}/auth/register", json={"name": "Third Person", "email": "third@example.com", "phone": "9876543210", "password": "Secret123"})
    assert seeded.status_code == 409  # the demo guest already owns this number


def test_rbac(client, H):
    assert client.get(f"{API}/users", headers=H["rec"]).status_code == 403
    assert client.get(f"{API}/users", headers=H["admin"]).status_code == 200
    assert client.get(f"{API}/bookings", headers=H["hk"]).status_code == 403
    assert client.get(f"{API}/reports/revenue", headers=H["rec"]).status_code == 403
    assert client.get(f"{API}/bookings").status_code == 401
    mine = client.get(f"{API}/bookings", headers=H["guest"]).json()
    assert mine and all(b["guest"]["email"] == "guest@royalstay.com" for b in mine)


# ---------------------------------------------------------------- online booking flow
def test_online_booking_kyc_payment(client, H):
    r = client.post(f"{API}/bookings", json=booking_body(), headers=H["guest"])
    assert r.status_code == 201, r.text
    b, order = r.json()["booking"], r.json()["order"]
    assert b["status"] == "Pending" and b["channel"] == "Online" and order["orderId"].startswith("order_mock_")
    # payment refused until KYC is uploaded
    pay = {"orderId": order["orderId"], "paymentId": "pay_1", "signature": "mock"}
    assert client.post(f"{API}/bookings/{b['id']}/payments/confirm", json=pay, headers=H["guest"]).status_code == 400
    up = client.post(f"{API}/bookings/{b['id']}/kyc", files={"file": ("id.pdf", PDF, "application/pdf")}, headers=H["guest"])
    assert up.status_code == 200 and up.json()["kyc"]["hasFile"]
    assert client.post(f"{API}/bookings/{b['id']}/payments/confirm", json={**pay, "signature": "bad"}, headers=H["guest"]).status_code == 400
    ok = client.post(f"{API}/bookings/{b['id']}/payments/confirm", json=pay, headers=H["guest"]).json()
    assert ok["status"] == "Confirmed" and ok["payment"]["paid"] == ok["payment"]["total"]
    # staff see it immediately (shared inventory)
    assert any(x["id"] == b["id"] for x in client.get(f"{API}/bookings?q={b['id']}", headers=H["rec"]).json())


def test_kyc_rejects_non_documents(client, H):
    b = client.post(f"{API}/bookings", json=booking_body(ci=20, co=21), headers=H["guest"]).json()["booking"]
    r = client.post(f"{API}/bookings/{b['id']}/kyc", files={"file": ("x.pdf", b"not really a pdf", "application/pdf")}, headers=H["guest"])
    assert r.status_code == 400


def test_double_booking_prevented(client, H):
    """Royal Suite has 2 rooms; a third overlapping booking must be refused."""
    ci, co = 40, 42
    for _ in range(2):
        assert client.post(f"{API}/bookings", json=booking_body("suite", ci, co, payment={"method": "Cash", "amount": 0}), headers=H["rec"]).status_code == 201
    r = client.post(f"{API}/bookings", json=booking_body("suite", ci + 1, co + 1), headers=H["guest"])
    assert r.status_code == 409
    avail = {a["categoryId"]: a["available"] for a in client.get(f"{API}/availability?checkIn={TODAY + timedelta(days=ci)}&checkOut={TODAY + timedelta(days=co)}").json()}
    assert avail["suite"] == 0


def test_capacity_and_coupon_rules(client, H):
    assert client.post(f"{API}/bookings", json={**booking_body("standard"), "adults": 4}, headers=H["guest"]).status_code == 400
    assert client.post(f"{API}/bookings", json=booking_body("deluxe", coupon="SUITE20"), headers=H["guest"]).status_code == 400
    r = client.post(f"{API}/bookings", json=booking_body("suite", 60, 61, coupon="SUITE20", services=[]), headers=H["guest"]).json()["booking"]
    assert r["payment"]["total"] == round((14999 - 3000) * 1.12)


def test_one_extra_child_is_accepted(client, H):
    # Standard is meant for 1 child: a 2nd is allowed (extra bed optional), a 3rd is not
    too_many = booking_body("standard", 80, 81, children=3)
    assert client.post(f"{API}/bookings", json=too_many, headers=H["guest"]).status_code == 400
    one_more = booking_body("standard", 80, 81, children=2, services=[])
    assert client.post(f"{API}/bookings", json=one_more, headers=H["guest"]).status_code == 201


def test_receptionist_discount_limit(client, H):
    body = booking_body("standard", 70, 71, extraDiscount=2000, payment={"method": "Cash", "amount": 0})
    assert client.post(f"{API}/bookings", json=body, headers=H["rec"]).status_code == 403
    assert client.post(f"{API}/bookings", json=body, headers=H["manager"]).status_code == 201


# ---------------------------------------------------------------- walk-in → check-in → check-out → housekeeping
def test_full_front_desk_lifecycle(client, H):
    body = booking_body("deluxe", 0, 1, services=[], payment={"method": "Cash", "amount": 1000})
    b = client.post(f"{API}/bookings", json=body, headers=H["rec"]).json()["booking"]
    assert b["status"] == "Confirmed" and b["payment"]["paid"] == 1000
    # cannot check in before KYC is verified
    rooms = client.get(f"{API}/bookings/{b['id']}/assignable-rooms", headers=H["rec"]).json()
    room = rooms[0]["no"]
    assert client.post(f"{API}/bookings/{b['id']}/check-in", json={"roomNo": room}, headers=H["rec"]).status_code == 400
    client.post(f"{API}/bookings/{b['id']}/kyc", files={"file": ("id.pdf", PDF, "application/pdf")}, headers=H["rec"])
    ci = client.post(f"{API}/bookings/{b['id']}/check-in", json={"roomNo": room}, headers=H["rec"])
    assert ci.status_code == 200 and ci.json()["status"] == "Checked-in"
    assert next(r for r in client.get(f"{API}/rooms", headers=H["rec"]).json() if r["no"] == room)["status"] == "Occupied"
    # extra in-stay service billed at check-out
    sr = client.post(f"{API}/service-requests", json={"bookingId": b["id"], "serviceId": "laundry", "details": "1 bag"}, headers=H["rec"]).json()
    client.patch(f"{API}/service-requests/{sr['pk']}", json={"status": "In Progress"}, headers=H["svc"])
    bill = client.get(f"{API}/bookings/{b['id']}/bill", headers=H["rec"]).json()
    assert bill["extras"] == 499 and bill["balance"] == bill["total"] - 1000
    out = client.post(f"{API}/bookings/{b['id']}/check-out", json={"method": "Card"}, headers=H["rec"]).json()
    assert out["booking"]["status"] == "Checked-out" and out["bill"]["collected"] == bill["balance"]
    assert next(r for r in client.get(f"{API}/rooms", headers=H["rec"]).json() if r["no"] == room)["status"] == "Cleaning"
    # housekeeping: pending → in progress → ready → inspected → Available
    assert any(t["room"] == room for t in client.get(f"{API}/housekeeping/tasks", headers=H["hk"]).json())
    assert client.post(f"{API}/housekeeping/tasks/{room}/inspect", headers=H["hk"]).status_code == 400
    client.post(f"{API}/housekeeping/tasks/{room}/status", json={"status": "In Progress"}, headers=H["hk"])
    client.post(f"{API}/housekeeping/tasks/{room}/status", json={"status": "Ready for Inspection"}, headers=H["hk"])
    assert client.post(f"{API}/housekeeping/tasks/{room}/inspect", headers=H["hk"]).json()["status"] == "Available"
    # invoice PDF
    pdf = client.get(f"{API}/bookings/{b['id']}/invoice.pdf", headers=H["acc"])
    assert pdf.status_code == 200 and pdf.content.startswith(b"%PDF")


def test_cancel_refund_policy(client, H):
    b = client.post(f"{API}/bookings", json=booking_body("standard", 30, 31, services=[], payment={"method": "Card", "amount": 3000}), headers=H["rec"]).json()["booking"]
    r = client.post(f"{API}/bookings/{b['id']}/cancel", headers=H["rec"]).json()
    assert r["refund"] == 3000 and r["booking"]["status"] == "Cancelled"  # > 7 days → 100%
    assert client.post(f"{API}/bookings/{b['id']}/cancel", headers=H["rec"]).status_code == 400


def test_maintenance_blocks_inventory(client, H):
    r = client.post(f"{API}/maintenance", json={"room": "103", "issue": "Leaking tap in bathroom", "priority": "High", "block": True}, headers=H["hk"])
    assert r.status_code == 201
    assert next(x for x in client.get(f"{API}/rooms", headers=H["rec"]).json() if x["no"] == "103")["status"] == "Maintenance"
    assert client.post(f"{API}/maintenance/{r.json()['pk']}/resolve", headers=H["rec"]).json()["status"] == "Resolved"


def test_payments_reports_dashboard(client, H):
    txns = client.get(f"{API}/payments/transactions", headers=H["acc"]).json()
    pending = next(t for t in txns if t["status"] == "Pending")
    assert client.post(f"{API}/payments/transactions/{pending['id']}/verify", headers=H["acc"]).json()["status"] == "Verified"
    summary = client.get(f"{API}/dashboard/summary", headers=H["manager"]).json()
    assert summary["rooms"]["total"] == 18 and len(summary["monthly"]) == 6
    for kind in ("bookings", "revenue", "occupancy", "customers", "housekeeping"):
        assert client.get(f"{API}/reports/{kind}", headers=H["acc"]).status_code == 200
    assert client.get(f"{API}/reports/revenue?format=xlsx", headers=H["acc"]).content[:2] == b"PK"
    assert client.get(f"{API}/reports/bookings?format=pdf", headers=H["acc"]).content.startswith(b"%PDF")
    assert client.get(f"{API}/notifications/log", headers=H["manager"]).json()


def test_user_management(client, H):
    r = client.post(f"{API}/users", json={"name": "New Clerk", "email": "clerk@royalstay.com", "role": "accounts"}, headers=H["admin"])
    assert r.status_code == 201 and r.json()["tempPassword"]
    login(client, "clerk@royalstay.com", r.json()["tempPassword"])


# ---------------------------------------------------------------- media, hotel settings, service time, returning-guest KYC
def test_media_upload_is_manager_only_and_public(client, H):
    png = b"\x89PNG\r\n\x1a\n" + b"0" * 32
    assert client.post(f"{API}/media", headers=H["rec"], files={"file": ("a.png", png, "image/png")}).status_code == 403
    assert client.post(f"{API}/media", headers=H["manager"], files={"file": ("a.png", b"<script>", "image/png")}).status_code == 400
    url = client.post(f"{API}/media", headers=H["manager"], files={"file": ("a.png", png, "image/png")}).json()["url"]
    assert client.get(url).content == png


def test_hotel_settings_persist(client, H):
    r = client.put(f"{API}/hotel", headers=H["manager"], json={"tagline": "New tagline", "facilities": ["Helipad | Rooftop"], "photos": ["/images/hotel-lobby.jpg"]})
    assert r.status_code == 200, r.text
    h = client.get(f"{API}/hotel").json()
    assert (h["tagline"], h["facilities"], h["photos"]) == ("New tagline", ["Helipad | Rooftop"], ["/images/hotel-lobby.jpg"])


def test_service_time_guest_contact_and_kyc_reuse(client, H):
    body = booking_body("deluxe", 20, 22, services=[{"id": "spa", "qty": 1, "time": "17:30"}],
                        additionalGuests=[{"name": "Second Guest", "age": 28, "contact": "8888888888", "address": "Pune"}], payment={"method": "Cash", "amount": 500})
    res = client.post(f"{API}/bookings", headers=H["rec"], json=body)
    assert res.status_code == 201, res.text
    first = res.json()["booking"]
    assert first["additionalGuests"][0]["contact"] == "8888888888"
    reqs = client.get(f"{API}/service-requests", headers=H["rec"]).json()
    assert any(r["bookingId"] == first["id"] and r["schedule"].endswith("17:30") for r in reqs)
    client.post(f"{API}/bookings/{first['id']}/kyc", headers=H["rec"], files={"file": ("id.pdf", PDF, "application/pdf")})
    second = client.post(f"{API}/bookings", headers=H["rec"], json=booking_body("deluxe", 24, 25, payment={"method": "Cash", "amount": 500})).json()["booking"]
    r = client.post(f"{API}/bookings/{second['id']}/kyc/reuse", headers=H["rec"], json={"fromBooking": first["id"]})
    assert r.status_code == 200, r.text
    assert r.json()["kyc"]["hasFile"] and r.json()["kyc"]["status"] == "Verified"


# ---------------------------------------------------------------- contact form, extra bed rate, accounts access
def test_contact_form_is_saved_once_and_managers_see_it(client, H):
    body = {"name": "Visitor", "email": "v@example.com", "phone": "9999999999", "subject": "Feedback", "message": "Do you host weddings?"}
    assert client.post(f"{API}/contact", json=body).status_code == 201
    assert client.post(f"{API}/contact", json=body).status_code == 201
    assert client.get(f"{API}/contact-messages", headers=H["rec"]).status_code == 403
    rows = [m for m in client.get(f"{API}/contact-messages", headers=H["manager"]).json() if m["email"] == "v@example.com"]
    assert len(rows) == 1
    log = client.get(f"{API}/notifications/log", headers=H["manager"]).json()
    sent = [n for n in log if n["channel"] == "WhatsApp" and n["event"].startswith("Enquiry")]
    assert len(sent) == 2 and all(n["status"] == "Demo" for n in sent)  # nothing is really sent in tests
    assert client.post(f"{API}/contact-messages/{rows[0]['id']}/handled", headers=H["manager"]).json()["handled"]


def test_extra_bed_uses_category_rate_and_accounts_can_read_charges(client, H):
    body = booking_body("suite", 26, 27, services=[{"id": "extrabed", "qty": 1}], payment={"method": "Cash", "amount": 100})
    res = client.post(f"{API}/bookings", headers=H["rec"], json=body)
    assert res.status_code == 201, res.text
    rate = next(c for c in client.get(f"{API}/categories").json() if c["id"] == "suite")["extraBed"]
    assert res.json()["booking"]["services"][0]["price"] == rate
    assert client.get(f"{API}/service-requests", headers=H["acc"]).status_code == 200


def test_confirmation_lists_addons_and_demo_is_not_called_delivered(client, H):
    from app.database import SessionLocal
    from app.models import Booking, NotificationLog
    from app.services.confirmation import booking_confirmation

    body = booking_body("premium", 27, 29, services=[{"id": "spa", "qty": 2, "time": "17:30"}], payment={"method": "Cash", "amount": 500})
    res = client.post(f"{API}/bookings", headers=H["rec"], json=body)
    assert res.status_code == 201, res.text
    code = res.json()["booking"]["id"]
    with SessionLocal() as db:
        msg = booking_confirmation(db.query(Booking).filter_by(code=code).one())
        logs = [n for n in db.query(NotificationLog).all() if code in n.message]
    for channel in ("Email", "WhatsApp"):
        assert "Spa" in msg["bodies"][channel] and code in msg["bodies"][channel] and "17:30" in msg["bodies"][channel]
    assert "Spa" in msg["bodies"]["SMS"] and msg["attachment"][1].startswith(b"%PDF")
    assert {n.channel for n in logs} >= {"Email", "SMS", "WhatsApp"} and all(n.status == "Demo" for n in logs)
    assert client.get(f"{API}/messaging").json() == {"email": False, "sms": False, "whatsapp": False}


def test_cab_distance_and_laundry_items_are_priced_by_the_server(client, H):
    services = {s["id"]: s for s in client.get(f"{API}/services").json()}
    cab = {o["label"]: o for o in services["cab"]["options"]}
    assert cab["Up to 20 km"]["price"] == 500 and cab["Other distance"]["perKm"]
    lines = [{"id": "cab", "option": "Up to 20 km", "qty": 2}, {"id": "cab", "option": "Other distance", "qty": 63},
             {"id": "laundry", "option": "Saree: wash & iron", "qty": 3}]
    body = booking_body("standard", 14, 15, services=lines, payment={"method": "Cash", "amount": 100})
    res = client.post(f"{API}/bookings", headers=H["rec"], json=body)
    assert res.status_code == 201, res.text
    b = res.json()["booking"]
    assert [(s["option"], s["price"], s["qty"]) for s in b["services"]] == [("Up to 20 km", 500, 2), ("Other distance", 25, 63), ("Saree: wash & iron", 150, 3)]
    assert b["payment"]["total"] == round((3499 + 1000 + 25 * 63 + 450) * 1.12 + 0.0001)
    details = [r["details"] for r in client.get(f"{API}/service-requests", headers=H["rec"]).json() if r["bookingId"] == b["id"]]
    assert "Other distance: 63 km" in details and "Saree: wash & iron × 3" in details
    bad = booking_body("standard", 16, 17, services=[{"id": "cab", "option": "Free ride", "qty": 1}], payment={"method": "Cash", "amount": 0})
    assert client.post(f"{API}/bookings", headers=H["rec"], json=bad).status_code == 400
    extra = client.post(f"{API}/service-requests", headers=H["rec"], json={"bookingId": b["id"], "serviceId": "laundry", "option": "Suit (2 piece): dry clean", "qty": 2, "charge": 1}).json()
    assert extra["charge"] == 700
    assert client.get(f"{API}/bookings/{b['id']}/invoice.pdf", headers=H["rec"]).content.startswith(b"%PDF")


def test_delete_category_rules(client, H):
    cat = {"name": "Garden Cottage", "rate": 4200, "extraBed": 500, "adults": 2, "children": 1, "bed": "King Bed", "size": 300,
           "desc": "", "amenities": [], "images": [], "videos": [], "pano": "", "status": "Active"}
    # a second category with an existing name is refused
    assert client.post(f"{API}/categories", json={**cat, "name": "standard room"}, headers=H["manager"]).status_code == 409
    cid = client.post(f"{API}/categories", json=cat, headers=H["manager"]).json()["id"]
    # front desk may not delete; a category in use is protected
    assert client.delete(f"{API}/categories/{cid}", headers=H["rec"]).status_code == 403
    r = client.delete(f"{API}/categories/standard", headers=H["manager"])
    assert r.status_code == 409 and "room(s)" in r.json()["detail"]
    # an unused category is deleted and disappears from the list
    assert client.delete(f"{API}/categories/{cid}", headers=H["manager"]).status_code == 200
    assert cid not in {c["id"] for c in client.get(f"{API}/categories").json()}
    assert client.delete(f"{API}/categories/{cid}", headers=H["manager"]).status_code == 404


def test_admin_form_validation(client, H):
    m = H["manager"]
    # hotel settings: bad phone, time, GSTIN and email are refused; the stored formats are accepted
    for bad in ({"phone": "12345"}, {"phone": "call me"}, {"checkInTime": "noon"}, {"gstin": "ABC123"}, {"email": "not-an-email"}, {"address": "short"}):
        assert client.put(f"{API}/hotel", headers=m, json=bad).status_code == 422, bad
    ok = {"phone": "+91 98765 43210", "checkInTime": "12:00 PM", "checkOutTime": "11:00 AM", "gstin": "36ABCDE1234F1Z5"}
    assert client.put(f"{API}/hotel", headers=m, json=ok).status_code == 200
    # staff accounts: the name uses letters, the mobile is optional but must be valid when given
    a = H["admin"]
    assert client.post(f"{API}/users", headers=a, json={"name": "R2D2", "email": "r2@royalstay.com", "role": "service"}).status_code == 422
    assert client.post(f"{API}/users", headers=a, json={"name": "Valid Name", "email": "vn@royalstay.com", "phone": "12345", "role": "service"}).status_code == 422
    # coupons: at most 90% off
    assert client.post(f"{API}/coupons", headers=m, json={"code": "HALFOFF95", "type": "percent", "value": 95}).status_code == 422
    # categories: capacity limits
    cat = {"name": "Big Hall", "rate": 5000, "adults": 50, "children": 0, "size": 300, "status": "Active"}
    assert client.post(f"{API}/categories", headers=m, json=cat).status_code == 422
    # broadcast messages need some content
    assert client.post(f"{API}/notifications/broadcast", headers=m, json={"msg": "hi"}).status_code == 422


def test_coupon_activate_toggle(client, H):
    m = H["manager"]
    body = {"code": "TOGGLE15", "type": "percent", "value": 15, "label": "15% off"}
    assert client.post(f"{API}/coupons", headers=m, json=body).status_code == 201
    # switching off and on again keeps the coupon and only flips `active`
    assert client.post(f"{API}/coupons", headers=m, json={**body, "active": False}).json()["active"] is False
    assert client.get(f"{API}/coupons/active/TOGGLE15").json() is None
    assert client.post(f"{API}/coupons", headers=m, json={**body, "active": True}).json()["active"] is True
    assert client.get(f"{API}/coupons/active/TOGGLE15").json()["code"] == "TOGGLE15"
    log = [a["detail"] for a in client.get(f"{API}/audit", headers=H["admin"]).json()]
    assert any("TOGGLE15 deactivated" in d for d in log) and any("TOGGLE15 activated" in d for d in log)


def test_coupon_edit_delete_and_booked_discount(client, H):
    m = H["manager"]
    body = {"code": "KEEP700", "type": "flat", "value": 700, "label": "Flat 700 off"}
    assert client.post(f"{API}/coupons", headers=m, json=body).status_code == 201
    b = client.post(f"{API}/bookings", json=booking_body("deluxe", 70, 72, coupon="KEEP700", services=[]), headers=H["guest"]).json()["booking"]
    bill = lambda: client.get(f"{API}/bookings/{b['id']}/bill", headers=H["rec"]).json()
    before = bill()
    assert before["discount"] == 700 and b["couponTerms"] == {"type": "flat", "value": 700, "category": None}
    # switching off, changing the amount / type / room, renaming and finally deleting the coupon:
    # the guest who already booked keeps exactly the bill they were given
    client.post(f"{API}/coupons", headers=m, json={**body, "active": False})
    assert bill()["total"] == before["total"]
    r = client.put(f"{API}/coupons/KEEP700", headers=m, json={**body, "type": "percent", "value": 50, "category": "suite"})
    assert r.status_code == 200 and r.json()["value"] == 50 and bill()["total"] == before["total"]
    r = client.put(f"{API}/coupons/KEEP700", headers=m, json={**body, "code": "KEEP800", "value": 800})
    assert r.status_code == 200 and r.json()["code"] == "KEEP800"
    assert client.get(f"{API}/coupons/active/KEEP700").json() is None and bill()["total"] == before["total"]
    assert client.put(f"{API}/coupons/KEEP800", headers=m, json={**body, "code": "SUITE20"}).status_code == 409  # name taken
    assert client.delete(f"{API}/coupons/KEEP800", headers=H["rec"]).status_code == 403
    assert client.delete(f"{API}/coupons/KEEP800", headers=m).status_code == 200
    assert bill()["total"] == before["total"]
    # the website lists only active coupons marked "show on website"
    client.post(f"{API}/coupons", headers=m, json={"code": "HIDDEN5", "type": "percent", "value": 5, "showOnSite": False})
    offers = {o["code"] for o in client.get(f"{API}/coupons/offers").json()}
    assert "HIDDEN5" not in offers and "WELCOME500" in offers


# ---------------------------------------------------------------- add-on services after booking
def test_guest_adds_and_cancels_addon_after_booking(client, H):
    r = client.post(f"{API}/bookings", json=booking_body("deluxe", 40, 42, services=[]), headers=H["guest"])
    b, order = r.json()["booking"], r.json()["order"]
    client.post(f"{API}/bookings/{b['id']}/kyc", files={"file": ("id.pdf", PDF, "application/pdf")}, headers=H["guest"])
    pay = {"orderId": order["orderId"], "paymentId": "pay_addon", "signature": "mock"}
    assert client.post(f"{API}/bookings/{b['id']}/payments/confirm", json=pay, headers=H["guest"]).json()["status"] == "Confirmed"
    day = str(TODAY + timedelta(days=41))
    url = f"{API}/bookings/{b['id']}/addons"
    # outside the stay, unknown option and other people's bookings are refused
    assert client.post(url, json={"serviceId": "spa", "qty": 1, "date": str(TODAY + timedelta(days=50)), "time": "10:00"}, headers=H["guest"]).status_code == 400
    assert client.post(url, json={"serviceId": "cab", "qty": 5, "date": day, "time": "10:00"}, headers=H["guest"]).status_code == 400
    assert client.post(url, json={"serviceId": "spa", "qty": 1, "date": day, "time": "10:00"}, headers=H["hk"]).status_code == 403
    res = client.post(url, json={"serviceId": "spa", "qty": 2, "date": day, "time": "18:30", "charge": 1}, headers=H["guest"])
    assert res.status_code == 201, res.text
    sr = res.json()
    assert sr["extra"] and sr["status"] == "Pending" and sr["schedule"] == f"{day} 18:30" and sr["charge"] > 2
    assert [x["pk"] for x in client.get(url, headers=H["guest"]).json()] == [sr["pk"]]
    assert any(x["pk"] == sr["pk"] for x in client.get(f"{API}/service-requests", headers=H["svc"]).json())
    assert client.get(f"{API}/bookings/{b['id']}/bill", headers=H["rec"]).json()["extras"] == sr["charge"]
    assert client.post(f"{url}/{sr['pk']}/cancel", headers=H["guest"]).json()["status"] == "Cancelled"
    assert client.get(f"{API}/bookings/{b['id']}/bill", headers=H["rec"]).json()["extras"] == 0


# ---------------------------------------------------------------- per-room 360° view, online guests choose a room number
def test_online_guest_picks_room_with_its_own_360_view(client, H):
    q = f"categoryId=deluxe&checkIn={TODAY + timedelta(days=60)}&checkOut={TODAY + timedelta(days=62)}"
    rooms = client.get(f"{API}/availability/rooms?{q}").json()
    assert rooms and all(r["pano"] for r in rooms)  # falls back to the room type's view
    no = next(r["no"] for r in rooms if r["available"])
    assert client.put(f"{API}/rooms/{no}/pano", json={"pano": "/media/x.jpg"}, headers=H["rec"]).status_code == 403
    assert client.put(f"{API}/rooms/{no}/pano", json={"pano": "/media/room-view.jpg"}, headers=H["manager"]).json()["pano"] == "/media/room-view.jpg"
    mine = next(r for r in client.get(f"{API}/availability/rooms?{q}").json() if r["no"] == no)
    assert mine["pano"] == "/media/room-view.jpg" and mine["ownPano"]
    res = client.post(f"{API}/bookings", json=booking_body("deluxe", 60, 62, services=[], roomNo=no), headers=H["guest"])
    assert res.status_code == 201, res.text
    assert res.json()["booking"]["roomNo"] == no
    # while that booking holds it, nobody else can pick the same room
    taken = next(r for r in client.get(f"{API}/availability/rooms?{q}").json() if r["no"] == no)
    assert taken["available"] is False
    again = client.post(f"{API}/bookings", json=booking_body("deluxe", 60, 62, services=[], roomNo=no), headers=H["guest"])
    assert again.status_code == 409


def test_room_picked_online_is_reserved_for_the_guest(client, H):
    q = f"categoryId=standard&checkIn={TODAY}&checkOut={TODAY + timedelta(days=1)}"
    no = [r["no"] for r in client.get(f"{API}/availability/rooms?{q}").json() if r["available"]][-1]
    r = client.post(f"{API}/bookings", json=booking_body("standard", 0, 1, services=[], roomNo=no), headers=H["guest"])
    assert r.status_code == 201, r.text
    b, order = r.json()["booking"], r.json()["order"]
    client.post(f"{API}/bookings/{b['id']}/kyc", files={"file": ("id.pdf", PDF, "application/pdf")}, headers=H["guest"])
    pay = {"orderId": order["orderId"], "paymentId": "pay_pick", "signature": "mock"}
    assert client.post(f"{API}/bookings/{b['id']}/payments/confirm", json=pay, headers=H["guest"]).json()["roomNo"] == no
    room = next(x for x in client.get(f"{API}/rooms", headers=H["rec"]).json() if x["no"] == no)
    assert room["status"] == "Reserved"
    # reception cannot give it to a walk-in
    walk = client.post(f"{API}/bookings", json=booking_body("standard", 0, 1, services=[], roomNo=no), headers=H["rec"])
    assert walk.status_code == 409
    assert r.json()["booking"]["bookedAt"][11:16]  # the time the booking was made is sent too


# ---------------------------------------------------------------- add-on quantity rules (like hotel booking sites)
def test_addon_quantity_rules_follow_the_service(client, H):
    svc = {s["id"]: s for s in client.get(f"{API}/services").json()}
    assert svc["guide"]["qtyRule"] == "per_day" and svc["airport"]["qtyRule"] == "once" and svc["food"]["qtyRule"] == "per_person_night"
    assert {o["label"] for o in svc["airport"]["options"]} == {"Pickup: airport to hotel", "Drop: hotel to airport"}
    d = str(TODAY + timedelta(days=70))
    line = lambda sid, qty, option="": {"id": sid, "qty": qty, "date": d, "time": "10:00", "option": option}
    book = lambda services, adults=2: client.post(f"{API}/bookings", json=booking_body("deluxe", 70, 72, adults=adults, services=services), headers=H["guest"])
    # 2-night stay, 2 guests
    assert book([line("guide", 3, "Full day (8 hours)")]).status_code == 400          # guide: max 2 days
    assert book([line("guide", 1, "Full day (8 hours)"), line("guide", 1, "Half day (4 hours)")]).status_code == 400  # one package
    assert book([line("airport", 2, "Pickup: airport to hotel")]).status_code == 400  # airport pickup once
    assert book([line("spa", 3)]).status_code == 400                                     # spa: per person, 2 guests
    assert book([line("food", 5, "Breakfast only")]).status_code == 400                # 2 guests x 2 nights = 4
    assert book([line("extrabed", 3)]).status_code == 400                               # one per night
    ok = book([line("guide", 2, "Half day (4 hours)"), line("airport", 1, "Pickup: airport to hotel"), line("airport", 1, "Drop: hotel to airport"),
               line("spa", 2), line("food", 4, "Half board: breakfast + dinner")])
    assert ok.status_code == 201, ok.text
    b, order = ok.json()["booking"], ok.json()["order"]
    client.post(f"{API}/bookings/{b['id']}/kyc", files={"file": ("id.pdf", PDF, "application/pdf")}, headers=H["guest"])
    pay = {"orderId": order["orderId"], "paymentId": "pay_rules", "signature": "mock"}
    assert client.post(f"{API}/bookings/{b['id']}/payments/confirm", json=pay, headers=H["guest"]).json()["status"] == "Confirmed"
    url = f"{API}/bookings/{b['id']}/addons"
    add = lambda sid, qty, option="": client.post(url, json={"serviceId": sid, "qty": qty, "option": option, "date": str(TODAY + timedelta(days=71)), "time": "11:00"}, headers=H["guest"])
    assert add("airport", 1, "Pickup: airport to hotel").status_code == 400   # already booked with the room
    assert add("guide", 1, "Half day (4 hours)").status_code == 400           # the 2 days are used up
    assert add("food", 4, "Breakfast only").status_code == 400                # one meal plan per stay
    assert add("spa", 1).status_code == 400                                    # both guests already have one
    assert add("laundry", 5, "Shirt / T-shirt: wash & iron").status_code == 201  # items: any number


def test_staff_service_request_respects_the_same_limits(client, H):
    r = client.post(f"{API}/bookings", json=booking_body("deluxe", 80, 82, services=[]), headers=H["rec"])
    assert r.status_code == 201, r.text
    code = r.json()["booking"]["id"]
    add = lambda qty: client.post(f"{API}/service-requests", json={"bookingId": code, "serviceId": "spa", "qty": qty, "schedule": "evening"}, headers=H["rec"])
    first = add(2)
    assert first.status_code == 201 and first.json()["details"].startswith("Qty 2")
    assert add(1).status_code == 400  # spa is per person: both guests already have one
