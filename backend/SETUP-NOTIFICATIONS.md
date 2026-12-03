# Sending booking confirmations by email, SMS and WhatsApp

Until the settings below are filled in, messages are **not sent**. They are printed in the backend
window and shown as **Demo** in Admin → Notifications → Delivery Log.

**Easiest way:** double-click `setup-email-sms.bat` in the project folder and answer the questions. It saves the settings and sends a test.

To do it by hand instead, create a file named `.env` in the `backend` folder (copy `.env.example`). Never share this file.

## 1. Email (Gmail, free)

1. In your Google account, turn on **2-Step Verification**.
2. Open **App passwords** and create one for "Royal Stay". You get a 16-letter password.
3. Add to `.env`:

```
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=yourhotel@gmail.com
SMTP_PASSWORD=your16letterapppassword
SMTP_FROM=Royal Stay <yourhotel@gmail.com>
```

## 2. SMS and WhatsApp (Twilio, paid; free trial available)

1. Create an account at twilio.com and copy the **Account SID** and **Auth Token**.
2. SMS: get a Twilio phone number. WhatsApp: open **Messaging → Try WhatsApp** (the sandbox).
3. Add to `.env`:

```
TWILIO_ACCOUNT_SID=ACxxxxxxxxxxxxxxxx
TWILIO_AUTH_TOKEN=xxxxxxxxxxxxxxxx
TWILIO_SMS_FROM=+1xxxxxxxxxx
TWILIO_WHATSAPP_FROM=+14155238886
```

Limits to know about:

- A trial account only sends to phone numbers you have verified in Twilio.
- WhatsApp sandbox: each phone must first send the "join ..." message shown by Twilio.
- Live WhatsApp messages to guests need an approved WhatsApp Business sender and message templates.
- SMS to Indian numbers needs DLT registration of the sender and the message text.

## 3. Test, then restart

```
cd backend
.venv\Scripts\python -m app.check_messaging yourmail@example.com 9876543210
```

Each channel prints SENT, NOT SET UP or FAILED with the reason. Then close and reopen the backend window.

## What the guest receives

On confirmation (online or at reception): Booking ID, room, dates, check-in/out times, guests, every
add-on service with quantity, date, time and price, discount, GST, total, paid and balance.
The email also attaches the invoice PDF.

Which channels fire for each event can be switched in Admin → Notifications → Automation Rules.
