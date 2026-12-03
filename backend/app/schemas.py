"""Request bodies (validated with Pydantic). Accepts camelCase from the frontend."""
from datetime import date as Date
import re
import unicodedata
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator, model_validator
from pydantic.alias_generators import to_camel


class In(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True, str_strip_whitespace=True)


def _person_name(value: str | None) -> str | None:
    if value is None:
        return value
    letters = sum(unicodedata.category(ch)[0] == "L" for ch in value)
    if letters < 2 or any(unicodedata.category(ch)[0] not in "LM" and ch not in " .'-" for ch in value):
        raise ValueError("Enter a name using letters only")
    return value


def _mobile(value: str | None) -> str | None:
    if value is not None and not re.fullmatch(r"[6-9]\d{9}", value):
        raise ValueError("10-digit mobile starting with 6, 7, 8 or 9")
    return value


def _optional_mobile(value: str | None) -> str | None:
    return value if not value else _mobile(value)


def _hotel_phone(value: str | None) -> str | None:
    """10 digits, optionally written with +91 / a leading 0 and spaces, e.g. +91 98765 43210."""
    if value is None:
        return value
    if re.search(r"[A-Za-z]", value):
        raise ValueError("Enter a 10-digit number, e.g. +91 98765 43210")
    d = re.sub(r"\D", "", value)
    if len(d) == 12 and d.startswith("91"):
        d = d[2:]
    elif len(d) == 11 and d.startswith("0"):
        d = d[1:]
    if len(d) != 10:
        raise ValueError("Enter a 10-digit number, e.g. +91 98765 43210")
    return value


def _clock(value: str | None) -> str | None:
    if value is not None and not re.fullmatch(r"(0?[1-9]|1[0-2]):[0-5]\d\s?(AM|PM|am|pm)", value):
        raise ValueError("Use a time like 12:00 PM")
    return value


def _gstin(value: str | None) -> str | None:
    if value and not re.fullmatch(r"\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]", value.upper()):
        raise ValueError("GSTIN must look like 36ABCDE1234F1Z5")
    return value.upper() if value else value


def _strong_password(value: str) -> str:
    if not (any(ch.isalpha() for ch in value) and any(ch.isdigit() for ch in value)):
        raise ValueError("Include at least one letter and one number")
    return value


# ---------- auth
class RegisterIn(In):
    name: str = Field(min_length=3, max_length=120)
    email: EmailStr
    phone: str = Field(pattern=r"^\d{10}$")
    password: str = Field(min_length=8, max_length=128)

    _name = field_validator("name")(_person_name)
    _phone = field_validator("phone")(_mobile)
    _password = field_validator("password")(_strong_password)


class LoginIn(In):
    email: str
    password: str


class OtpRequestIn(In):
    email: EmailStr
    purpose: Literal["verify", "reset"] = "verify"


class OtpVerifyIn(In):
    email: EmailStr
    code: str = Field(pattern=r"^\d{6}$")


class ResetPasswordIn(OtpVerifyIn):
    new_password: str = Field(min_length=8, max_length=128)

    _password = field_validator("new_password")(_strong_password)


class ChangePasswordIn(In):
    current_password: str
    new_password: str = Field(min_length=8, max_length=128)

    _password = field_validator("new_password")(_strong_password)


class ProfileIn(In):
    name: str | None = Field(None, min_length=3)
    phone: str | None = Field(None, pattern=r"^\d{10}$")
    address: str | None = Field(None, max_length=300)
    city: str | None = Field(None, max_length=80)

    _name = field_validator("name")(_person_name)
    _phone = field_validator("phone")(_mobile)


# ---------- bookings
class GuestIn(In):
    name: str = Field(min_length=2)
    email: str = ""
    phone: str = Field(pattern=r"^\d{10}$")
    gender: str = ""
    age: int | None = Field(None, ge=0, le=120)
    address: str = ""


class ExtraGuestIn(In):
    name: str = Field(min_length=2)
    age: int | None = None
    gender: str = ""
    contact: str = Field("", max_length=20)
    address: str = Field("", max_length=300)


class BookingServiceIn(In):
    id: str
    qty: int = Field(1, ge=1, le=500)  # kilometres for per-km fares
    option: str = Field("", max_length=120)
    date: Date | None = None
    time: str = Field("", pattern=r"^$|^([01]\d|2[0-3]):[0-5]\d$")


class KycMetaIn(In):
    type: str
    number: str = Field(min_length=4, max_length=60)
    from_booking: str | None = None  # returning guest: reuse the ID already on file


class PaymentIn(In):
    method: str = "UPI"
    mode: Literal["full", "advance"] = "full"   # online
    amount: int | None = Field(None, ge=0)     # walk-in amount collected now


class BookingCreateIn(In):
    category_id: str
    check_in: Date
    check_out: Date
    adults: int = Field(ge=1, le=10)
    children: int = Field(0, ge=0, le=10)
    room_no: str | None = None
    guest: GuestIn
    additional_guests: list[ExtraGuestIn] = []
    services: list[BookingServiceIn] = []
    coupon: str | None = None
    extra_discount: int = Field(0, ge=0)
    kyc: KycMetaIn
    payment: PaymentIn = PaymentIn()


class BookingUpdateIn(In):
    check_in: Date | None = None
    check_out: Date | None = None
    category_id: str | None = None
    adults: int | None = Field(None, ge=1, le=10)
    children: int | None = Field(None, ge=0, le=10)


class PaymentConfirmIn(In):
    order_id: str
    payment_id: str
    signature: str


class KycReuseIn(In):
    from_booking: str


class CheckInIn(In):
    room_no: str


class CheckOutIn(In):
    method: str = "Card"


class KycVerifyIn(In):
    status: Literal["Verified", "Rejected"]


class AddonIn(In):
    """A service a guest adds to a booking after it was made; billed at check-out."""
    service_id: str = Field(..., max_length=40)
    option: str = Field("", max_length=120)
    qty: int = Field(1, ge=1, le=500)
    date: Date
    time: str = Field("", pattern=r"^(([01]\d|2[0-3]):[0-5]\d)?$")


class OfflinePaymentIn(In):
    amount: int = Field(gt=0, le=10_000_000)
    method: Literal["Cash", "Card", "UPI", "Online", "Net Banking"]
    note: str = Field("", max_length=200)


class RefundIn(In):
    amount: int = Field(gt=0, le=10_000_000)
    reason: str = Field("", max_length=300)


# ---------- inventory
class CategoryIn(In):
    id: str | None = None
    name: str = Field(min_length=2, max_length=60)
    rate: int = Field(gt=0, le=1_000_000)
    extra_bed: int = Field(0, ge=0, le=100_000)
    adults: int = Field(2, ge=1, le=10)
    children: int = Field(0, ge=0, le=10)
    bed: str = Field("", max_length=40)
    size: int = Field(0, ge=0, le=10_000)
    desc: str = Field("", max_length=1000)
    amenities: list[str] = []
    images: list[str] = []
    videos: list[str] = []
    pano: str = ""
    status: Literal["Active", "Inactive"] = "Active"


class RoomIn(In):
    no: str = Field(pattern=r"^\d{3,4}$")
    category_id: str
    status: str = "Available"


class RoomPanoIn(In):
    pano: str = Field("", max_length=500)


class RoomStatusIn(In):
    status: Literal["Available", "Occupied", "Reserved", "Cleaning", "Maintenance", "Blocked"]


class RateIn(In):
    label: str = Field(min_length=2, max_length=120)
    price: int = Field(gt=0)
    per_km: bool = False


class ServiceIn(In):
    options: list[RateIn] | None = Field(None, max_length=30)
    id: str | None = None
    name: str = Field(min_length=2, max_length=80)
    desc: str = Field("", max_length=500)
    price: int = Field(gt=0, le=500_000)
    unit: str = "per person"
    image: str = ""
    category: str = ""
    available: bool = True
    qty_rule: Literal["items", "per_person", "once", "per_day", "per_person_night", "per_night"] = "items"


class CouponIn(In):
    code: str = Field(pattern=r"^[A-Z0-9]{3,30}$")
    type: Literal["percent", "flat"]
    value: int = Field(gt=0, le=100_000)
    label: str = Field("", max_length=120)
    category: str | None = None
    active: bool = True
    show_on_site: bool = True

    @model_validator(mode="after")
    def _percent_cap(self):
        if self.type == "percent" and self.value > 90:
            raise ValueError("A percentage coupon can be at most 90%")
        return self


# ---------- operations
class HkAssignIn(In):
    staff: str  # staff name or id


class HkStatusIn(In):
    status: Literal["Pending", "In Progress", "Ready for Inspection"]


class MaintenanceIn(In):
    room: str
    issue: str = Field(min_length=5, max_length=500)
    priority: Literal["Low", "Medium", "High"] = "Medium"
    block: bool = True


class ServiceRequestIn(In):
    booking_id: str
    service_id: str
    option: str = Field("", max_length=120)
    qty: int = Field(1, ge=1, le=500)
    schedule: str = Field("", max_length=80)
    details: str = Field("", max_length=500)
    charge: int | None = Field(None, ge=0, le=1_000_000)
    assigned_to: str = ""
    status: str = "Pending"


class ServiceRequestUpdateIn(In):
    assigned_to: str | None = None
    status: Literal["Pending", "In Progress", "Completed", "Cancelled"] | None = None


# ---------- admin
class UserIn(In):
    name: str = Field(min_length=3, max_length=80)
    email: EmailStr
    phone: str = ""
    role: Literal["super_admin", "admin", "receptionist", "housekeeping", "service", "accounts"]
    status: Literal["Active", "Inactive"] = "Active"
    password: str | None = Field(None, min_length=8, max_length=128)

    _name = field_validator("name")(_person_name)
    _phone = field_validator("phone")(_optional_mobile)


class TemplateToggleIn(In):
    ch: Literal["email", "sms", "whatsapp"]


class BroadcastIn(In):
    to: str = "All in-house guests"
    channel: Literal["Email", "SMS", "WhatsApp"] = "WhatsApp"
    msg: str = Field(min_length=10, max_length=1000)


class HotelIn(In):
    name: str | None = Field(None, min_length=2, max_length=80)
    tagline: str | None = Field(None, max_length=80)
    description: str | None = Field(None, max_length=1000)
    phone: str | None = None
    email: EmailStr | None = None
    address: str | None = Field(None, min_length=10, max_length=300)
    check_in_time: str | None = None
    check_out_time: str | None = None
    map_embed: str | None = Field(None, max_length=600, pattern=r"^$|^https://www\.google\.com/maps")
    gstin: str | None = None
    logo: str | None = None
    photos: list[str] | None = None
    facilities: list[str] | None = Field(None, max_length=30)
    policies: dict | None = None

    _phone = field_validator("phone")(_hotel_phone)
    _check_in = field_validator("check_in_time")(_clock)
    _check_out = field_validator("check_out_time")(_clock)
    _gst = field_validator("gstin")(_gstin)


class ContactIn(In):
    name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    phone: str = Field(pattern=r"^\d{10}$")
    subject: str = Field("Room Enquiry", max_length=80)
    message: str = Field(min_length=10, max_length=2000)
