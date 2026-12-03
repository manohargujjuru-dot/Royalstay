"""SQLAlchemy ORM models — one table per entity in the specification."""
from datetime import date, datetime

from sqlalchemy import JSON, Boolean, Date, DateTime, ForeignKey, Integer, String, Text, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .database import Base


class TimestampMixin:
    created_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())


# ---------------------------------------------------------------- users & auth
class User(TimestampMixin, Base):
    __tablename__ = "users"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(120))
    email: Mapped[str] = mapped_column(String(160), unique=True, index=True)
    phone: Mapped[str] = mapped_column(String(20), default="")
    password_hash: Mapped[str] = mapped_column(String(200))
    role: Mapped[str] = mapped_column(String(20), index=True)  # super_admin|admin|receptionist|housekeeping|service|accounts|customer
    status: Mapped[str] = mapped_column(String(10), default="Active")
    verified: Mapped[bool] = mapped_column(Boolean, default=False)
    address: Mapped[str] = mapped_column(String(300), default="")
    city: Mapped[str] = mapped_column(String(80), default="")
    last_login: Mapped[datetime | None] = mapped_column(DateTime)


class OtpCode(TimestampMixin, Base):
    __tablename__ = "otp_codes"
    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(String(160), index=True)
    purpose: Mapped[str] = mapped_column(String(20))  # verify | reset
    code_hash: Mapped[str] = mapped_column(String(200))
    expires_at: Mapped[datetime] = mapped_column(DateTime)
    used: Mapped[bool] = mapped_column(Boolean, default=False)


# ---------------------------------------------------------------- hotel setup
class HotelSettings(Base):
    __tablename__ = "hotel_settings"
    id: Mapped[int] = mapped_column(primary_key=True, default=1)
    name: Mapped[str] = mapped_column(String(120))
    tagline: Mapped[str] = mapped_column(String(160), default="")
    description: Mapped[str] = mapped_column(Text, default="")
    logo: Mapped[str] = mapped_column(String(300), default="/logo.png")
    phone: Mapped[str] = mapped_column(String(40), default="")
    email: Mapped[str] = mapped_column(String(160), default="")
    address: Mapped[str] = mapped_column(String(300), default="")
    check_in_time: Mapped[str] = mapped_column(String(20), default="12:00 PM")
    check_out_time: Mapped[str] = mapped_column(String(20), default="11:00 AM")
    map_embed: Mapped[str] = mapped_column(String(500), default="")
    gstin: Mapped[str] = mapped_column(String(30), default="")
    photos: Mapped[list] = mapped_column(JSON, default=list)
    facilities: Mapped[list] = mapped_column(JSON, default=list)
    policies: Mapped[dict] = mapped_column(JSON, default=dict)  # terms, privacy, cancellation, hotel


class RoomCategory(Base):
    __tablename__ = "room_categories"
    id: Mapped[str] = mapped_column(String(40), primary_key=True)  # slug, e.g. "deluxe"
    name: Mapped[str] = mapped_column(String(80))
    rate: Mapped[int] = mapped_column(Integer)  # base rate per night, whole rupees
    extra_bed: Mapped[int] = mapped_column(Integer, default=0)
    max_adults: Mapped[int] = mapped_column(Integer, default=2)
    max_children: Mapped[int] = mapped_column(Integer, default=0)
    bed_type: Mapped[str] = mapped_column(String(60), default="")
    size_sqft: Mapped[int] = mapped_column(Integer, default=0)
    description: Mapped[str] = mapped_column(Text, default="")
    amenities: Mapped[list] = mapped_column(JSON, default=list)
    images: Mapped[list] = mapped_column(JSON, default=list)
    videos: Mapped[list] = mapped_column(JSON, default=list)
    pano: Mapped[str] = mapped_column(String(500), default="")
    status: Mapped[str] = mapped_column(String(10), default="Active")
    rooms: Mapped[list["Room"]] = relationship(back_populates="category")


class Room(Base):
    __tablename__ = "rooms"
    no: Mapped[str] = mapped_column(String(10), primary_key=True)
    category_id: Mapped[str] = mapped_column(ForeignKey("room_categories.id"), index=True)
    floor: Mapped[int] = mapped_column(Integer)
    # Available | Reserved | Occupied | Cleaning | Maintenance | Blocked
    status: Mapped[str] = mapped_column(String(20), default="Available")
    # this room's own 360° panorama (empty = the room type's panorama is shown)
    pano: Mapped[str] = mapped_column(String(500), default="", server_default="")
    category: Mapped[RoomCategory] = relationship(back_populates="rooms")


class Service(Base):
    __tablename__ = "services"
    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    name: Mapped[str] = mapped_column(String(80))
    description: Mapped[str] = mapped_column(Text, default="")
    price: Mapped[int] = mapped_column(Integer)
    # rate list, e.g. cab distances or laundry items: [{"label", "price", "perKm"}]; empty = single price
    options: Mapped[list | None] = mapped_column(JSON, default=list)
    unit: Mapped[str] = mapped_column(String(40), default="per person")
    image: Mapped[str] = mapped_column(String(500), default="")
    category: Mapped[str] = mapped_column(String(40), default="")
    available: Mapped[bool] = mapped_column(Boolean, default=True)
    # how many a booking may order (see services/engine.QTY_RULES): items | per_person | once | per_day | per_person_night | per_night
    qty_rule: Mapped[str] = mapped_column(String(20), default="items", server_default="items")


class Coupon(Base):
    __tablename__ = "coupons"
    code: Mapped[str] = mapped_column(String(30), primary_key=True)
    type: Mapped[str] = mapped_column(String(10))  # percent | flat
    value: Mapped[int] = mapped_column(Integer)
    label: Mapped[str] = mapped_column(String(120), default="")
    category_id: Mapped[str | None] = mapped_column(ForeignKey("room_categories.id"))
    active: Mapped[bool] = mapped_column(Boolean, default=True)
    show_on_site: Mapped[bool] = mapped_column(Boolean, default=True, server_default="1")  # in the home-page offer slider


# ---------------------------------------------------------------- bookings
class Booking(TimestampMixin, Base):
    __tablename__ = "bookings"
    id: Mapped[int] = mapped_column(primary_key=True)
    code: Mapped[str | None] = mapped_column(String(20), unique=True, index=True)  # RS-2026-1001
    customer_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), index=True)
    category_id: Mapped[str] = mapped_column(ForeignKey("room_categories.id"), index=True)
    room_no: Mapped[str | None] = mapped_column(ForeignKey("rooms.no"))
    check_in: Mapped[date] = mapped_column(Date, index=True)
    check_out: Mapped[date] = mapped_column(Date, index=True)
    adults: Mapped[int] = mapped_column(Integer, default=1)
    children: Mapped[int] = mapped_column(Integer, default=0)
    channel: Mapped[str] = mapped_column(String(10))  # Online | Walk-in
    # Pending (awaiting payment) | Confirmed | Checked-in | Checked-out | Cancelled | Expired
    status: Mapped[str] = mapped_column(String(20), index=True)
    guest_name: Mapped[str] = mapped_column(String(120))
    guest_email: Mapped[str] = mapped_column(String(160), default="")
    guest_phone: Mapped[str] = mapped_column(String(20), default="")
    guest_gender: Mapped[str] = mapped_column(String(10), default="")
    guest_age: Mapped[int | None] = mapped_column(Integer)
    guest_address: Mapped[str] = mapped_column(String(300), default="")
    coupon_code: Mapped[str | None] = mapped_column(String(30))
    # the coupon's terms as they were when the booking was made: editing, renaming or deleting the coupon later
    # never changes this guest's bill
    coupon_type: Mapped[str | None] = mapped_column(String(10))
    coupon_value: Mapped[int | None] = mapped_column(Integer)
    coupon_category: Mapped[str | None] = mapped_column(String(40))
    extra_discount: Mapped[int] = mapped_column(Integer, default=0)
    total: Mapped[int] = mapped_column(Integer, default=0)
    paid: Mapped[int] = mapped_column(Integer, default=0)
    refunded: Mapped[int] = mapped_column(Integer, default=0)
    pay_method: Mapped[str] = mapped_column(String(20), default="—")
    gateway_order_id: Mapped[str | None] = mapped_column(String(80))
    created_by: Mapped[str] = mapped_column(String(120), default="")
    checked_in_at: Mapped[datetime | None] = mapped_column(DateTime)
    checked_out_at: Mapped[datetime | None] = mapped_column(DateTime)
    cancelled_at: Mapped[datetime | None] = mapped_column(DateTime)

    category: Mapped[RoomCategory] = relationship()
    services: Mapped[list["BookingService"]] = relationship(cascade="all, delete-orphan", lazy="selectin")
    additional_guests: Mapped[list["AdditionalGuest"]] = relationship(cascade="all, delete-orphan", lazy="selectin")
    kyc: Mapped["KycDocument | None"] = relationship(cascade="all, delete-orphan", lazy="selectin", uselist=False)


class BookingService(Base):
    __tablename__ = "booking_services"
    id: Mapped[int] = mapped_column(primary_key=True)
    booking_id: Mapped[int] = mapped_column(ForeignKey("bookings.id", ondelete="CASCADE"), index=True)
    service_id: Mapped[str] = mapped_column(ForeignKey("services.id"))
    qty: Mapped[int] = mapped_column(Integer, default=1)
    service_date: Mapped[date | None] = mapped_column("date", Date)
    unit_price: Mapped[int] = mapped_column(Integer)  # price locked at booking time
    option: Mapped[str] = mapped_column(String(120), default="", server_default="")  # chosen rate-list entry


class AdditionalGuest(Base):
    __tablename__ = "additional_guests"
    id: Mapped[int] = mapped_column(primary_key=True)
    booking_id: Mapped[int] = mapped_column(ForeignKey("bookings.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(120))
    age: Mapped[int | None] = mapped_column(Integer)
    gender: Mapped[str] = mapped_column(String(10), default="")
    contact: Mapped[str] = mapped_column(String(20), default="", server_default="")
    address: Mapped[str] = mapped_column(String(300), default="", server_default="")


class KycDocument(TimestampMixin, Base):
    __tablename__ = "kyc_documents"
    id: Mapped[int] = mapped_column(primary_key=True)
    booking_id: Mapped[int] = mapped_column(ForeignKey("bookings.id", ondelete="CASCADE"), unique=True)
    doc_type: Mapped[str] = mapped_column(String(40))
    doc_number: Mapped[str] = mapped_column(String(60))
    file_path: Mapped[str | None] = mapped_column(String(300))  # path inside UPLOAD_DIR, never public
    original_name: Mapped[str] = mapped_column(String(200), default="")
    status: Mapped[str] = mapped_column(String(12), default="Pending")  # Pending | Verified | Rejected
    verified_by: Mapped[str | None] = mapped_column(String(120))
    verified_at: Mapped[datetime | None] = mapped_column(DateTime)


class Transaction(TimestampMixin, Base):
    __tablename__ = "transactions"
    id: Mapped[int] = mapped_column(primary_key=True)
    code: Mapped[str | None] = mapped_column(String(20), unique=True)
    booking_id: Mapped[int] = mapped_column(ForeignKey("bookings.id"), index=True)
    type: Mapped[str] = mapped_column(String(10))  # Payment | Refund
    amount: Mapped[int] = mapped_column(Integer)
    method: Mapped[str] = mapped_column(String(20))  # Cash | Card | UPI | Net Banking | Online
    status: Mapped[str] = mapped_column(String(12))  # Pending | Verified | Processed | Failed
    gateway_ref: Mapped[str | None] = mapped_column(String(80))
    note: Mapped[str] = mapped_column(String(300), default="")
    created_by: Mapped[str] = mapped_column(String(120), default="")
    booking: Mapped[Booking] = relationship()


# ---------------------------------------------------------------- operations
class HousekeepingTask(TimestampMixin, Base):
    __tablename__ = "housekeeping_tasks"
    id: Mapped[int] = mapped_column(primary_key=True)
    room_no: Mapped[str] = mapped_column(ForeignKey("rooms.no"), index=True)
    type: Mapped[str] = mapped_column(String(60), default="Checkout Clean")
    assigned_to_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"))
    # Pending | In Progress | Ready for Inspection | Done
    status: Mapped[str] = mapped_column(String(25), default="Pending")
    completed_at: Mapped[datetime | None] = mapped_column(DateTime)
    assigned_to: Mapped[User | None] = relationship()


class MaintenanceTicket(TimestampMixin, Base):
    __tablename__ = "maintenance_tickets"
    id: Mapped[int] = mapped_column(primary_key=True)
    room_no: Mapped[str] = mapped_column(ForeignKey("rooms.no"), index=True)
    issue: Mapped[str] = mapped_column(String(500))
    priority: Mapped[str] = mapped_column(String(10), default="Medium")
    reported_by: Mapped[str] = mapped_column(String(120), default="")
    status: Mapped[str] = mapped_column(String(12), default="Open")  # Open | In Progress | Resolved
    blocked: Mapped[bool] = mapped_column(Boolean, default=False)
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime)


class ServiceRequest(TimestampMixin, Base):
    __tablename__ = "service_requests"
    id: Mapped[int] = mapped_column(primary_key=True)
    booking_id: Mapped[int] = mapped_column(ForeignKey("bookings.id"), index=True)
    service_id: Mapped[str] = mapped_column(ForeignKey("services.id"))
    schedule: Mapped[str] = mapped_column(String(40), default="")
    details: Mapped[str] = mapped_column(String(500), default="")
    assigned_to_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"))
    status: Mapped[str] = mapped_column(String(12), default="Pending")  # Pending | In Progress | Completed | Cancelled
    charge: Mapped[int] = mapped_column(Integer, default=0)
    extra: Mapped[bool] = mapped_column(Boolean, default=False)  # True = billed at check-out (not prepaid in booking)
    booking: Mapped[Booking] = relationship()
    service: Mapped[Service] = relationship()
    assigned_to: Mapped[User | None] = relationship()


# ---------------------------------------------------------------- notifications & audit
class NotificationTemplate(Base):
    __tablename__ = "notification_templates"
    __table_args__ = (UniqueConstraint("event"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    event: Mapped[str] = mapped_column(String(60))  # machine key, e.g. booking_confirmed
    label: Mapped[str] = mapped_column(String(120))
    audience: Mapped[str] = mapped_column(String(10), default="Customer")
    email: Mapped[bool] = mapped_column(Boolean, default=True)
    sms: Mapped[bool] = mapped_column(Boolean, default=False)
    whatsapp: Mapped[bool] = mapped_column(Boolean, default=False)
    subject: Mapped[str] = mapped_column(String(200), default="")
    body: Mapped[str] = mapped_column(Text, default="")  # str.format template with booking/guest fields


class NotificationLog(TimestampMixin, Base):
    __tablename__ = "notification_log"
    id: Mapped[int] = mapped_column(primary_key=True)
    recipient: Mapped[str] = mapped_column(String(160))
    address: Mapped[str] = mapped_column(String(160), default="")
    event: Mapped[str] = mapped_column(String(120))
    channel: Mapped[str] = mapped_column(String(10))
    status: Mapped[str] = mapped_column(String(10))  # Delivered | Failed
    message: Mapped[str] = mapped_column(Text, default="")
    error: Mapped[str] = mapped_column(String(300), default="")


class AuditLog(TimestampMixin, Base):
    __tablename__ = "audit_log"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_name: Mapped[str] = mapped_column(String(120))
    action: Mapped[str] = mapped_column(String(40), index=True)
    entity: Mapped[str] = mapped_column(String(60), default="")
    detail: Mapped[str] = mapped_column(String(500))


class ContactMessage(TimestampMixin, Base):
    """Enquiry sent from the website's Contact page."""
    __tablename__ = "contact_messages"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(120))
    email: Mapped[str] = mapped_column(String(160))
    phone: Mapped[str] = mapped_column(String(20))
    subject: Mapped[str] = mapped_column(String(80), default="")
    message: Mapped[str] = mapped_column(String(2000))
    handled: Mapped[bool] = mapped_column(Boolean, default=False)
