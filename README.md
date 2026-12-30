# Royal Stay: Hotel Booking & Management System

The project has three clearly separated parts:

```
HOTEL MANAGEMENT/
│
├── start-royal-stay.bat      ← double-click to start everything
├── README.md                 ← this file
│
├── frontend/                 ← WEBSITE (React + Vite): what users see
│   ├── run.bat               ← start only the website
│   ├── package.json          ← frontend packages & npm scripts
│   ├── vite.config.js        ← dev server + forwards /api to the backend
│   ├── index.html
│   ├── public/               ← logo and static files
│   └── src/
│       ├── main.jsx, App.jsx ← entry point and all page routes
│       ├── api/              ← talks to the backend (client.js)
│       ├── auth/             ← role permissions (rbac.js)
│       ├── components/       ← reusable pieces (buttons, charts, search bar…)
│       ├── context/          ← app data and login state
│       ├── layouts/          ← website layout and dashboard layout
│       ├── pages/
│       │   ├── public/       ← customer website pages
│       │   ├── auth/         ← login, register, OTP, staff login
│       │   ├── admin/        ← admin dashboard pages
│       │   └── staff/        ← reception and staff pages
│       ├── styles/           ← global.css (design system) + royal-shine.css
│       └── utils/            ← helpers (prices, dates)
│
├── backend/                  ← SERVER (Python FastAPI): business rules & API
│   ├── run.bat               ← start only the backend
│   ├── requirements.txt      ← Python packages
│   ├── .env.example          ← settings template (copy to .env)
│   ├── app/
│   │   ├── main.py           ← creates the API app
│   │   ├── config.py         ← settings (database path, tax, payment keys…)
│   │   ├── database.py       ← database connection
│   │   ├── models.py         ← database tables
│   │   ├── schemas.py        ← request validation
│   │   ├── serializers.py    ← JSON sent back to the frontend
│   │   ├── security.py       ← passwords, login tokens, role checks
│   │   ├── seed.py           ← demo data
│   │   ├── export_schema.py  ← writes database/schema.sql
│   │   ├── routers/          ← API endpoints (auth, bookings, rooms, admin…)
│   │   └── services/         ← booking engine, pricing, payments, notifications, reports, invoices
│   └── tests/                ← automated API tests
│
└── database/                 ← DATA: everything the backend stores
    ├── royalstay.db          ← SQLite database file (created automatically)
    ├── uploads/kyc/          ← guests' ID documents (private)
    ├── schema.sql            ← table structure (SQLite)
    ├── schema.postgres.sql   ← table structure (PostgreSQL)
    └── README.md
```

## How to run

**Easiest:** double-click `start-royal-stay.bat`. On the first run it installs everything, then opens two windows: BACKEND and FRONTEND.

**Fast mode** (demos, daily use): double-click `start-royal-stay-fast.bat`, then open http://localhost:4173.

**Manually** (two terminals):

```bash
# Terminal 1: backend
cd backend
python -m venv .venv                          # first time only
.venv\Scripts\pip install -r requirements.txt # first time only
.venv\Scripts\python -m uvicorn app.main:app --host 0.0.0.0 --port 8000

# Terminal 2: frontend
cd frontend
npm install                                   # first time only
npm run dev
```

| Open | Address |
|---|---|
| Website | http://localhost:5173 |
| Other devices on the same Wi-Fi | http://YOUR-IP:5173 (find YOUR-IP with `ipconfig`) |
| API documentation (try every endpoint) | http://localhost:8000/api/docs |

## Useful commands

| Where | Command | What it does |
|---|---|---|
| backend | `.venv\Scripts\python -m app.seed` | Reset the database to the demo data |
| backend | `.venv\Scripts\python -m pytest -q` | Run the API tests |
| backend | `.venv\Scripts\python -m app.export_schema` | Regenerate `database/schema.sql` |
| frontend | `npm run dev:mock` | Run the website without the backend (offline demo data) |
| frontend | `npm run build` | Build the website for production |

## Demo logins

| Role | Email | Password |
|---|---|---|
| Customer | guest@royalstay.com | Guest@123 |
| Super Admin | superadmin@royalstay.com | staff@123 |
| Hotel Admin / Manager | manager@royalstay.com | staff@123 |
| Receptionist | reception@royalstay.com | staff@123 |
| Housekeeping | housekeeping@royalstay.com | staff@123 |
| Service Staff | service@royalstay.com | staff@123 |
| Accounts | accounts@royalstay.com | staff@123 |

Coupons: `ROYAL10`, `WELCOME500`, `SUITE20` (Royal Suite only).

## Features at a glance

- **Website:**
  - Home page with a booking search bar.
  - Rooms with live availability and 360° room views.
  - 6-step online booking, including ID upload, coupon and payment.
  - QR booking pass and My Account.
- **Staff:**
  - Reception desk and room calendar.
  - Walk-in booking, check-in and check-out with a PDF invoice.
  - Housekeeping, service requests and payments.
- **Admin:**
  - Dashboard and charts.
  - Rooms and services.
  - Reports with Excel/PDF export.
  - Notifications, users and roles, settings and the audit log.
- **Advanced:**
  - Real-time sync between devices, with a "Live" indicator.
  - Double-booking protection.
  - Role-based security on every API call.

## Before going live

Copy `backend/.env.example` to `backend/.env` and set:

- `DEMO_MODE=false`
- a long random `SECRET_KEY`
- payment keys (Razorpay)
- SMTP / Twilio details for email, SMS and WhatsApp

## 360° views and photos

- Room tours use real 360° (equirectangular, 2:1) images. The bundled ones in `frontend/public/panos` are free demo rooms; upload your own in **Admin → Rooms & Categories**.
- The home page background slideshow uses the photos in **Admin → Hotel Settings → Photos & Facilities**.
- Uploaded website media is stored in `database/uploads/media`.
