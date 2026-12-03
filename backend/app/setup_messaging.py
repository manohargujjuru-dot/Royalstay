"""Guided setup for automatic booking confirmations. Run setup-email-sms.bat in the project folder.

Asks for your own email (and optionally Twilio) details, saves them in backend/.env on this computer,
then sends a real test message so you know it works."""
import getpass
import re
import smtplib
import subprocess
import sys
from pathlib import Path

ENV = Path(__file__).resolve().parent.parent / ".env"


def save(values: dict[str, str]) -> None:
    """Add or replace only these keys; every other line of .env is kept."""
    lines = ENV.read_text(encoding="utf-8").splitlines() if ENV.exists() else []
    kept = [line for line in lines if line.split("=", 1)[0].strip() not in values]
    ENV.write_text("\n".join(kept + [f'{k}="{v}"' for k, v in values.items()]) + "\n", encoding="utf-8")


def ask(label: str, secret: bool = False) -> str:
    return (getpass.getpass(label) if secret else input(label)).strip()


def setup_email() -> str | None:
    print("\n--- EMAIL (Gmail, free) ---")
    print("1. Open https://myaccount.google.com/security and turn on 2-Step Verification.")
    print("2. Open https://myaccount.google.com/apppasswords and create one named Royal Stay.")
    print("3. Google shows a 16-letter password. That is what you type below (not your normal password).\n")
    address = ask("Hotel Gmail address (Enter to skip): ")
    if not address:
        return None
    password = ask("16-letter app password (hidden while typing): ", secret=True).replace(" ", "")
    if not re.fullmatch(r"\S+@\S+\.\S+", address) or not password:
        print("That does not look right. Nothing saved for email.")
        return None
    print("Checking the password with Gmail...")
    try:
        with smtplib.SMTP("smtp.gmail.com", 587, timeout=20) as server:
            server.starttls()
            server.login(address, password)
    except Exception as exc:  # noqa: BLE001 - show Google's reason
        print(f"Gmail refused the login: {exc}\nNothing saved for email. Check the app password and try again.")
        return None
    save({"SMTP_HOST": "smtp.gmail.com", "SMTP_PORT": "587", "SMTP_USER": address, "SMTP_PASSWORD": password,
          "SMTP_FROM": f"Royal Stay <{address}>"})
    print("Email is set up.")
    return address


def setup_twilio() -> bool:
    print("\n--- SMS and WhatsApp (Twilio account needed, paid; free trial available) ---")
    sid = ask("Twilio Account SID (Enter to skip): ")
    if not sid:
        return False
    values = {"TWILIO_ACCOUNT_SID": sid, "TWILIO_AUTH_TOKEN": ask("Auth Token (hidden): ", secret=True)}
    sms = ask("Twilio SMS number, e.g. +15551234567 (Enter to skip SMS): ")
    whatsapp = ask("Twilio WhatsApp number, sandbox is +14155238886 (Enter to skip WhatsApp): ")
    if sms:
        values["TWILIO_SMS_FROM"] = sms
    if whatsapp:
        values["TWILIO_WHATSAPP_FROM"] = whatsapp
    save(values)
    print("Twilio details saved.")
    return True


def main() -> None:
    print("Royal Stay: set up automatic booking confirmations")
    print(f"Your details are saved only in {ENV}. Never share that file.")
    email = setup_email()
    twilio = setup_twilio()
    if not (email or twilio):
        print("\nNothing was changed.")
        return
    print("\n--- TEST ---")
    to = ask(f"Send the test email to [{email or 'your address'}]: ") or email or ""
    phone = ask("Your 10-digit mobile for the SMS / WhatsApp test (Enter to skip): ")
    # a fresh process, so it reads the settings just saved
    subprocess.run([sys.executable, "-m", "app.check_messaging", to or "-", phone or "-"], cwd=ENV.parent, check=False)
    print("\nDone. Close the BACKEND window and start it again so the website uses the new settings.")


if __name__ == "__main__":
    main()
