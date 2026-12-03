"""Check your email / SMS / WhatsApp settings by sending one real booking confirmation to yourself.

    .venv\\Scripts\\python -m app.check_messaging you@example.com 9876543210
"""
import sys

from sqlalchemy import select

from .database import SessionLocal
from .models import Booking
from .services.confirmation import booking_confirmation
from .services.notify import channel_ready, deliver


def main() -> None:
    if len(sys.argv) != 3:
        print(__doc__)
        return
    email, phone = sys.argv[1], sys.argv[2]
    with SessionLocal() as db:
        booking = db.scalar(select(Booking).where(Booking.status.in_(("Confirmed", "Checked-in"))).order_by(Booking.id.desc()))
        if not booking:
            print("No confirmed booking to use as a sample.")
            return
        message = booking_confirmation(booking)
        for channel, address in (("Email", email), ("SMS", phone), ("WhatsApp", phone)):
            if address == "-":
                continue
            if not channel_ready(channel):
                print(f"{channel:9} NOT SET UP - fill its settings in backend\\.env")
                continue
            try:
                deliver(channel, address, f"Test: booking {booking.code} confirmed", message["bodies"][channel],
                        message["html"], message["attachment"])
                print(f"{channel:9} SENT to {address}")
            except Exception as exc:  # noqa: BLE001 - show the provider's reason
                print(f"{channel:9} FAILED: {exc}")


if __name__ == "__main__":
    main()
