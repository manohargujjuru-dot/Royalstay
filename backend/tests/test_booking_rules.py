"""Booking rules: who can take a room, for which nights. Runs on the throw-away database from conftest."""
from datetime import timedelta

import pytest
from sqlalchemy import select

from app.database import SessionLocal
from app.models import Booking, Room
from app.services import engine

from test_api import API, PDF, TODAY, H, booking_body, client  # noqa: F401  (fixtures)


def day(n):
    return str(TODAY + timedelta(days=n))


def free(client, cat, ci, co):
    rows = client.get(f"{API}/availability?checkIn={day(ci)}&checkOut={day(co)}").json()
    return next(r["available"] for r in rows if r["categoryId"] == cat)


def walk_in(client, H, cat, ci, co, **kw):
    body = booking_body(cat, ci, co, services=[], payment={"method": "Cash", "amount": 0}, **kw)
    return client.post(f"{API}/bookings", json=body, headers=H["rec"])


def test_three_night_stay_holds_exactly_its_nights(client, H):
    """Royal Suite has 2 rooms. Book both for 3 nights (days 100-103)."""
    for _ in range(2):
        assert walk_in(client, H, "suite", 100, 103).status_code == 201
    for ci, co in [(100, 103), (101, 102), (99, 101), (102, 104), (99, 104)]:
        assert free(client, "suite", ci, co) == 0, (ci, co)
        assert walk_in(client, H, "suite", ci, co).status_code == 409, (ci, co)
    # leaving on the arrival day, or arriving on the departure day, is not a clash
    assert free(client, "suite", 98, 100) == 2 and free(client, "suite", 103, 105) == 2


def test_separate_short_stays_do_not_hide_a_free_room(client, H):
    """Two one-night stays on different nights can share a room, so the other room is free throughout."""
    assert walk_in(client, H, "suite", 110, 111).status_code == 201
    assert walk_in(client, H, "suite", 112, 113).status_code == 201
    assert free(client, "suite", 110, 113) == 1
    assert walk_in(client, H, "suite", 110, 113).status_code == 201
    assert free(client, "suite", 110, 113) == 0


def test_stay_that_would_need_a_room_change_is_refused(client, H):
    """401 is taken one night and 402 another: neither room is free for the whole stay."""
    assert walk_in(client, H, "suite", 120, 121, roomNo="401").status_code == 201
    assert walk_in(client, H, "suite", 122, 123, roomNo="402").status_code == 201
    assert free(client, "suite", 120, 123) == 0
    assert walk_in(client, H, "suite", 120, 123).status_code == 409


def test_unpaid_online_booking_holds_the_room(client, H):
    for _ in range(2):
        assert client.post(f"{API}/bookings", json=booking_body("suite", 130, 133), headers=H["guest"]).status_code == 201
    assert free(client, "suite", 130, 133) == 0
    assert client.post(f"{API}/bookings", json=booking_body("suite", 130, 133), headers=H["guest"]).status_code == 409


def test_late_payment_cannot_take_a_room_sold_to_someone_else(client, H):
    r = client.post(f"{API}/bookings", json=booking_body("suite", 140, 142), headers=H["guest"]).json()
    code, order = r["booking"]["id"], r["order"]["orderId"]
    client.post(f"{API}/bookings/{code}/kyc", files={"file": ("id.pdf", PDF, "application/pdf")}, headers=H["guest"])
    with SessionLocal() as db:  # the payment window has run out
        b = db.scalar(select(Booking).where(Booking.code == code))
        b.created_at -= timedelta(hours=1)
        db.commit()
    with SessionLocal() as db:  # others take both suites; nothing has expired the old hold yet
        for no in ("401", "402"):
            db.add(Booking(code=f"RS-LATE-{no}", category_id="suite", room_no=no, check_in=TODAY + timedelta(days=140),
                           check_out=TODAY + timedelta(days=142), channel="Walk-in", status="Confirmed", guest_name="Other Guest"))
        db.commit()
    pay = {"orderId": order, "paymentId": "pay_late", "signature": "mock"}
    assert client.post(f"{API}/bookings/{code}/payments/confirm", json=pay, headers=H["guest"]).status_code in (400, 409)
    assert client.get(f"{API}/bookings/{code}", headers=H["guest"]).json()["status"] == "Expired"


def test_future_booking_does_not_reserve_the_room_today(client, H):
    with SessionLocal() as db:
        db.get(Room, "105").status = "Available"
        db.commit()
    assert walk_in(client, H, "standard", 150, 152, roomNo="105").status_code == 201
    with SessionLocal() as db:
        assert db.get(Room, "105").status == "Available"
    # the same room can still be promised for other dates, but not for the same ones
    assert walk_in(client, H, "standard", 155, 156, roomNo="105").status_code == 201
    assert walk_in(client, H, "standard", 151, 153, roomNo="105").status_code == 409


def test_overstaying_guest_still_holds_the_room(client, H):
    with SessionLocal() as db:
        before = engine.available_count(db, "standard", TODAY, TODAY + timedelta(days=1))
        assert before > 0
        b = Booking(code="RS-OVER", category_id="standard", room_no="101", check_in=TODAY - timedelta(days=3), check_out=TODAY - timedelta(days=1),
                    channel="Walk-in", status="Checked-in", guest_name="Late Leaver")
        db.add(b)
        db.commit()
        assert engine.available_count(db, "standard", TODAY, TODAY + timedelta(days=1)) == before - 1
        db.delete(b)
        db.commit()


def test_cannot_check_in_after_the_stay_has_ended(client, H):
    with SessionLocal() as db:
        db.add(Booking(code="RS-PAST", category_id="standard", check_in=TODAY - timedelta(days=3), check_out=TODAY - timedelta(days=1),
                       channel="Walk-in", status="Confirmed", guest_name="No Show"))
        db.commit()
    r = client.post(f"{API}/bookings/RS-PAST/check-in", json={"roomNo": "101"}, headers=H["rec"])
    assert r.status_code == 400 and "ended" in r.json()["detail"]


def test_modify_cannot_move_into_the_past(client, H):
    code = walk_in(client, H, "standard", 160, 162).json()["booking"]["id"]
    r = client.patch(f"{API}/bookings/{code}", json={"checkIn": day(-2)}, headers=H["rec"])
    assert r.status_code == 400


def test_two_night_request_against_a_three_night_booking(client, H):
    """Both suites are taken for nights 200, 201 and 202 (check-out on day 203). Who can still book two nights?"""
    for _ in range(2):
        assert walk_in(client, H, "suite", 200, 203).status_code == 201
    expected = {(198, 200): True, (199, 201): False, (200, 202): False, (201, 203): False, (202, 204): False, (203, 205): True}
    for (ci, co), can_book in expected.items():
        assert free(client, "suite", ci, co) == (2 if can_book else 0), (ci, co)
        assert walk_in(client, H, "suite", ci, co).status_code == (201 if can_book else 409), (ci, co)


@pytest.mark.parametrize("change, message", [
    ({"guest": {"age": 17}}, "18"), ({"guest": {"age": -5}}, ""), ({"guest": {"age": None}}, "18"),
    ({"guest": {"name": "R2 D2"}}, "letters"), ({"guest": {"phone": "1234567890"}}, "mobile"),
    ({"guest": {"email": "abc@"}}, "email"), ({"guest": {"address": ""}}, "address"),
    ({"kyc": {"type": "Aadhaar Card", "number": "12345678901"}}, "12 digits"),
    ({"kyc": {"type": "Aadhaar Card", "number": "12345678901A"}}, "12 digits"),
    ({"kyc": {"type": "PAN Card", "number": "123"}}, ""),
    ({"additionalGuests": [{"name": "Small One", "age": 9}]}, "children"),
    ({"additionalGuests": [{"name": "No Age"}]}, "age"),
    ({"payment": {"method": "Cash", "amount": 999999}}, "total"),
])
def test_bad_booking_details_are_refused(client, H, change, message):
    body = booking_body("standard", 220, 221, services=[], payment={"method": "Cash", "amount": 0})
    for key, value in change.items():
        body[key] = {**body[key], **value} if key == "guest" else value
    r = client.post(f"{API}/bookings", json=body, headers=H["rec"])
    assert r.status_code in (400, 422), r.text
    assert message.lower() in str(r.json()["detail"]).lower(), r.text


def test_aadhaar_with_spaces_is_accepted_and_stored_as_digits(client, H):
    body = booking_body("standard", 230, 231, services=[], payment={"method": "Cash", "amount": 0}, kyc={"type": "Aadhaar Card", "number": "2345 6789 0123"})
    r = client.post(f"{API}/bookings", json=body, headers=H["rec"])
    assert r.status_code == 201, r.text
    code = r.json()["booking"]["id"]
    with SessionLocal() as db:
        assert db.scalar(select(Booking).where(Booking.code == code)).kyc.doc_number == "234567890123"
    # the same guest returns: the stored ID is reused without retyping it
    again = booking_body("standard", 232, 233, services=[], payment={"method": "Cash", "amount": 0}, kyc={"type": "Aadhaar Card", "number": "XXXXXXXX0123", "fromBooking": code})
    assert client.post(f"{API}/bookings", json=again, headers=H["rec"]).status_code == 201
    assert client.post(f"{API}/bookings", json=again, headers=H["guest"]).status_code == 403
