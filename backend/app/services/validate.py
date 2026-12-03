"""Rules every new booking must pass, online and walk-in. The website shows the same messages
(frontend/src/utils/validate.js); this is the check that cannot be bypassed."""
import re
import unicodedata

from fastapi import HTTPException

ADULT_AGE = 18
GENDERS = ("Male", "Female", "Other")
ID_RULES = {
    "Aadhaar Card": (r"\d{12}", "Aadhaar number must be exactly 12 digits"),
    "Passport": (r"[A-Z]\d{7}", "Passport number must be 1 letter and 7 digits, e.g. P1234567"),
    "Driving Licence": (r"[A-Z]{2}\d{13}", "Driving licence number must be 2 letters and 13 digits"),
    "Voter ID": (r"[A-Z]{3}\d{7}", "Voter ID must be 3 letters and 7 digits"),
    "PAN Card": (r"[A-Z]{5}\d{4}[A-Z]", "PAN must look like ABCDE1234F"),
}


def clean_id(number: str) -> str:
    return re.sub(r"[\s-]", "", number or "").upper()


def _fail(message: str):
    raise HTTPException(400, message)


def _name(value: str, who: str) -> None:
    letters = sum(unicodedata.category(ch)[0] == "L" for ch in value)
    if letters < 2 or any(unicodedata.category(ch)[0] not in "LM" and ch not in " .'-" for ch in value):
        _fail(f"{who}: enter a name using letters only")


def _phone(value: str, who: str) -> None:
    if not re.fullmatch(r"[6-9]\d{9}", value):
        _fail(f"{who}: mobile number must be 10 digits starting with 6, 7, 8 or 9")


def booking_details(data, *, online: bool) -> None:
    g = data.guest
    _name(g.name, "Primary guest")
    _phone(g.phone, "Primary guest")
    if g.age is None or not ADULT_AGE <= g.age <= 100:
        _fail("Primary guest must be between 18 and 100 years old")
    if g.gender not in GENDERS:
        _fail("Select the primary guest's gender")
    if (online and not g.email) or (g.email and not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]{2,}", g.email)):
        _fail("Enter a valid email address")
    if len(g.address) < 3:
        _fail("Enter the primary guest's address")

    extra = data.additional_guests
    if len(extra) > data.adults + data.children - 1:
        _fail("There are more guest details than guests in this booking")
    for n, other in enumerate(extra, start=2):
        _name(other.name, f"Guest {n}")
        if other.age is None or not 0 <= other.age <= 100:
            _fail(f"Guest {n}: enter an age between 0 and 100")
        if other.contact:
            _phone(other.contact, f"Guest {n}")
    if sum(x.age < ADULT_AGE for x in extra) > data.children:
        _fail("Guests under 18 must be counted as children")
    if sum(x.age >= ADULT_AGE for x in extra) > data.adults - 1:
        _fail("Guests aged 18 or over must be counted as adults")


def id_number(doc_type: str, number: str) -> str:
    rule = ID_RULES.get(doc_type)
    if not rule:
        _fail("Select a valid ID document type")
    value = clean_id(number)
    if not re.fullmatch(rule[0], value):
        _fail(rule[1])
    return value
