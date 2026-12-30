"""Event-driven notifications over Email / SMS / WhatsApp.

* Templates (DB) decide which channels fire per event — editable from the admin UI.
* Providers: SMTP and Twilio when configured, otherwise a console provider (dev).
* Sending runs on a background thread pool so requests never block, and a failing
  channel is logged as Failed without affecting the others (graceful degradation)."""
import logging
import smtplib
from concurrent.futures import ThreadPoolExecutor
from email.message import EmailMessage

import httpx

from ..config import settings
from ..database import SessionLocal
from ..models import NotificationLog, NotificationTemplate, RoomCategory, User
from .events import hub

log = logging.getLogger("royalstay.notify")
_pool = ThreadPoolExecutor(max_workers=4, thread_name_prefix="notify")


# ------------------------------------------------------------------ providers
def _send_email(to: str, subject: str, body: str, html: str = "", attachment: tuple[str, bytes] | None = None) -> None:
    if not settings.SMTP_HOST:
        log.info("[EMAIL → %s] %s\n%s", to, subject, body)
        return
    msg = EmailMessage()
    msg["From"], msg["To"], msg["Subject"] = settings.SMTP_FROM, to, subject
    msg.set_content(body)
    if html:
        msg.add_alternative(html, subtype="html")
    if attachment:
        msg.add_attachment(attachment[1], maintype="application", subtype="pdf", filename=attachment[0])
    with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=15) as s:
        s.starttls()
        if settings.SMTP_USER:
            s.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
        s.send_message(msg)


def _send_twilio(channel: str, to: str, body: str) -> None:
    sender = settings.TWILIO_WHATSAPP_FROM if channel == "WhatsApp" else settings.TWILIO_SMS_FROM
    if not (settings.TWILIO_ACCOUNT_SID and sender):
        log.info("[%s → %s] %s", channel.upper(), to, body)
        return
    number = to if to.startswith("+") else f"+91{to}"
    if channel == "WhatsApp":
        number, sender = f"whatsapp:{number}", f"whatsapp:{sender}"
    r = httpx.post(
        f"https://api.twilio.com/2010-04-01/Accounts/{settings.TWILIO_ACCOUNT_SID}/Messages.json",
        data={"From": sender, "To": number, "Body": body}, auth=(settings.TWILIO_ACCOUNT_SID, settings.TWILIO_AUTH_TOKEN), timeout=15,
    )
    r.raise_for_status()


def channel_ready(channel: str) -> bool:
    """True when real credentials are configured; otherwise messages are only printed (demo)."""
    if channel == "Email":
        return bool(settings.SMTP_HOST)
    sender = settings.TWILIO_WHATSAPP_FROM if channel == "WhatsApp" else settings.TWILIO_SMS_FROM
    return bool(settings.TWILIO_ACCOUNT_SID and settings.TWILIO_AUTH_TOKEN and sender)


def deliver(channel: str, address: str, subject: str, body: str, html: str = "", attachment: tuple[str, bytes] | None = None) -> None:
    if channel == "Email":
        _send_email(address, subject, body, html, attachment)
    else:
        _send_twilio(channel, address, body)


# ------------------------------------------------------------------ dispatch
class _SafeDict(dict):
    def __missing__(self, key):  # unknown placeholders stay visible instead of crashing
        return "{" + key + "}"


def _run(event: str, recipient: str, email: str, phone: str, ctx: dict, channels: list[str] | None, label: str | None,
         rich: dict | None = None) -> None:
    db = SessionLocal()
    try:
        tpl = db.query(NotificationTemplate).filter_by(event=event).first()
        if tpl is None and channels is None:
            return
        chosen = channels or [c for c, on in (("Email", tpl.email), ("SMS", tpl.sms), ("WhatsApp", tpl.whatsapp)) if on]
        subject = (tpl.subject if tpl else label or event).format_map(_SafeDict(ctx))
        body = (tpl.body if tpl and tpl.body else ctx.get("message", subject)).format_map(_SafeDict(ctx))
        for ch in chosen:
            address = email if ch == "Email" else phone
            text = rich["bodies"].get(ch, body) if rich else body
            entry = NotificationLog(recipient=recipient, address=address or "", event=label or (tpl.label if tpl else event), channel=ch, message=text)
            if not address:
                entry.status, entry.error = "Failed", "No address on file"
            else:
                try:
                    deliver(ch, address, subject, text, (rich or {}).get("html", ""), (rich or {}).get("attachment"))
                    entry.status = "Delivered" if channel_ready(ch) else "Demo"  # never claim a demo message was sent
                except Exception as exc:  # noqa: BLE001 - channel down: log and continue
                    entry.status, entry.error = "Failed", str(exc)[:300]
                    log.warning("Notification via %s failed: %s", ch, exc)
            db.add(entry)
        db.commit()
        hub.publish("notifications")
    finally:
        db.close()


def notify(event: str, recipient: str, email: str = "", phone: str = "", channels: list[str] | None = None, label: str | None = None, rich: dict | None = None, **ctx) -> None:
    """Fire-and-forget notification. `event` is a template key (e.g. booking_confirmed)."""
    ctx = {"name": recipient, "hotel": "Royal Stay", **ctx}
    if settings.NOTIFY_SYNC:
        _run(event, recipient, email, phone, ctx, channels, label, rich)
    else:
        _pool.submit(_run, event, recipient, email, phone, ctx, channels, label, rich)


def notify_booking(event: str, b, **extra) -> None:
    rich = None
    if event == "booking_confirmed":
        from .confirmation import booking_confirmation  # local import: it renders the invoice

        try:
            rich = booking_confirmation(b)
        except Exception:  # noqa: BLE001 - a formatting problem must never fail the booking
            log.exception("Could not build the detailed confirmation for %s", b.code)
    notify(event, b.guest_name, b.guest_email, b.guest_phone, rich=rich, code=b.code, check_in=b.check_in.strftime("%b %d, %Y"),
           check_out=b.check_out.strftime("%b %d, %Y"), room=b.room_no or "—", total=f"₹{b.total:,}", paid=f"₹{b.paid:,}",
           balance=f"₹{max(0, b.total - b.paid):,}", **extra)


def notify_housekeeping_booked(b) -> None:
    """Tell every active housekeeping staff member that a room has been booked, so they can plan the turnover."""
    db = SessionLocal()
    try:
        staff = [(u.name, u.email, u.phone) for u in db.query(User).filter(User.role == "housekeeping", User.status == "Active")]
        cat = db.get(RoomCategory, b.category_id)
        category = cat.name if cat else b.category_id
    finally:
        db.close()
    for name, email, phone in staff:
        notify("room_booked", name, email, phone, channels=["Email"], label="Room Booked", code=b.code, category=category,
               room=b.room_no or "to be assigned", check_in=b.check_in.strftime("%b %d, %Y"), check_out=b.check_out.strftime("%b %d, %Y"))
