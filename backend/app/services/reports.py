"""Reports & analytics: every report returns rows (list of dicts) that can be rendered as JSON, Excel or PDF."""
import io
from collections import defaultdict
from datetime import date, timedelta

from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..models import Booking, HousekeepingTask, MaintenanceTicket, Room, RoomCategory, ServiceRequest, Transaction
from .pricing import nights

NAVY, GOLD = colors.HexColor("#0B2D52"), colors.HexColor("#D4AF37")

REPORTS = {
    "bookings": "Booking Report", "channel": "Online vs Offline", "occupancy": "Room Occupancy", "revenue": "Revenue Report",
    "payments": "Payment Report", "cancellations": "Cancellation & Refund", "customers": "Customer Report",
    "services": "Additional Services", "checkinout": "Check-in / Check-out", "housekeeping": "Housekeeping Report",
}


def _in(d: date, f: date, t: date) -> bool:
    return f <= d <= t


def build(db: Session, kind: str, f: date, t: date) -> list[dict]:
    bookings = db.scalars(select(Booking).where(Booking.status != "Expired")).all()
    in_range = [b for b in bookings if _in(b.check_in, f, t) or _in(b.created_at.date(), f, t)]
    cats = {c.id: c for c in db.scalars(select(RoomCategory)).all()}

    if kind == "bookings":
        return [{"Booking ID": b.code, "Guest": b.guest_name, "Category": cats[b.category_id].name, "Check-in": b.check_in.isoformat(),
                 "Check-out": b.check_out.isoformat(), "Nights": nights(b.check_in, b.check_out), "Channel": b.channel, "Status": b.status, "Amount": b.total}
                for b in sorted(in_range, key=lambda x: x.check_in, reverse=True)]
    if kind == "channel":
        out = []
        for ch in ("Online", "Walk-in"):
            x = [b for b in in_range if b.channel == ch]
            out.append({"Channel": ch, "Bookings": len(x), "Cancelled": sum(b.status == "Cancelled" for b in x),
                        "Revenue": sum(b.paid - b.refunded for b in x), "Avg Value": round(sum(b.total for b in x) / (len(x) or 1))})
        return out
    if kind == "occupancy":
        days = (t - f).days + 1
        rooms = db.scalars(select(Room)).all()
        out = []
        for c in cats.values():
            r = [x for x in rooms if x.category_id == c.id]
            sold = sum(max(0, (min(b.check_out, t + timedelta(days=1)) - max(b.check_in, f)).days) for b in in_range
                       if b.category_id == c.id and b.status in ("Confirmed", "Checked-in", "Checked-out"))
            out.append({"Category": c.name, "Rooms": len(r), "Occupied Now": sum(x.status == "Occupied" for x in r),
                        "Room Nights Sold": sold, "Occupancy %": round(sold / ((len(r) * days) or 1) * 100)})
        return out
    if kind == "revenue":
        out = []
        for c in cats.values():
            x = [b for b in in_range if b.category_id == c.id and b.status not in ("Cancelled", "Pending")]
            out.append({"Category": c.name, "Bookings": len(x), "Room Nights": sum(nights(b.check_in, b.check_out) for b in x),
                        "Gross Revenue": sum(b.total for b in x), "Collected": sum(b.paid - b.refunded for b in x)})
        return out
    if kind == "payments":
        txns = db.scalars(select(Transaction).order_by(Transaction.id.desc())).all()
        return [{"Txn ID": x.code, "Booking ID": x.booking.code, "Guest": x.booking.guest_name, "Type": x.type, "Method": x.method,
                 "Amount": x.amount, "Date": x.created_at.date().isoformat(), "Status": x.status} for x in txns if _in(x.created_at.date(), f, t)]
    if kind == "cancellations":
        return [{"Booking ID": b.code, "Guest": b.guest_name, "Check-in": b.check_in.isoformat(), "Paid": b.paid, "Refunded": b.refunded,
                 "Retained": b.paid - b.refunded, "Channel": b.channel} for b in in_range if b.status == "Cancelled"]
    if kind == "customers":
        agg: dict[str, dict] = {}
        for b in in_range:
            k = (b.guest_email or b.guest_phone).lower()
            row = agg.setdefault(k, {"Guest": b.guest_name, "Email": b.guest_email, "Phone": b.guest_phone, "Stays": 0, "Total Spend": 0, "Last Stay": ""})
            row["Stays"] += 1
            row["Total Spend"] += b.paid - b.refunded
            row["Last Stay"] = max(row["Last Stay"], b.check_in.isoformat())
        return sorted(agg.values(), key=lambda r: r["Total Spend"], reverse=True)
    if kind == "services":
        reqs = db.scalars(select(ServiceRequest).order_by(ServiceRequest.id.desc())).all()
        return [{"Req ID": f"SR-{r.id}", "Service": r.service.name, "Booking ID": r.booking.code, "Guest": r.booking.guest_name, "Schedule": r.schedule,
                 "Assigned To": r.assigned_to.name if r.assigned_to else "—", "Status": r.status, "Charge": r.charge}
                for r in reqs if _in(r.created_at.date(), f, t) or r.booking in in_range]
    if kind == "checkinout":
        return [{"Booking ID": b.code, "Guest": b.guest_name, "Room": b.room_no, "Checked-in": b.checked_in_at.strftime("%Y-%m-%d %H:%M") if b.checked_in_at else b.check_in.isoformat(),
                 "Checked-out": b.checked_out_at.strftime("%Y-%m-%d %H:%M") if b.checked_out_at else "—", "Status": b.status, "Balance": max(0, b.total - b.paid)}
                for b in in_range if b.status in ("Checked-in", "Checked-out")]
    if kind == "housekeeping":
        tasks = db.scalars(select(HousekeepingTask).order_by(HousekeepingTask.id.desc())).all()
        tickets = db.scalars(select(MaintenanceTicket).order_by(MaintenanceTicket.id.desc())).all()
        return ([{"Room": x.room_no, "Task": x.type, "Assigned To": x.assigned_to.name if x.assigned_to else "Unassigned", "Status": x.status,
                  "Date": x.created_at.date().isoformat()} for x in tasks if _in(x.created_at.date(), f, t)]
                + [{"Room": x.room_no, "Task": f"Maintenance: {x.issue}", "Assigned To": x.reported_by, "Status": x.status,
                    "Date": x.created_at.date().isoformat()} for x in tickets if _in(x.created_at.date(), f, t)])
    raise KeyError(kind)


def monthly(db: Session, months: int = 6) -> list[dict]:
    """Revenue / bookings / occupancy for the last N calendar months (dashboard charts)."""
    today = date.today()
    keys = []
    y, mth = today.year, today.month
    for _ in range(months):
        keys.append((y, mth))
        y, mth = (y - 1, 12) if mth == 1 else (y, mth - 1)
    keys.reverse()
    room_count = len(db.scalars(select(Room)).all()) or 1
    stats = defaultdict(lambda: {"revenue": 0, "online": 0, "offline": 0, "nights": 0})
    for b in db.scalars(select(Booking).where(Booking.status.not_in(("Expired", "Pending")))).all():
        k = (b.check_in.year, b.check_in.month)
        if k not in keys:
            continue
        s = stats[k]
        s["online" if b.channel == "Online" else "offline"] += 1
        if b.status != "Cancelled":
            s["nights"] += nights(b.check_in, b.check_out)
        s["revenue"] += b.paid - b.refunded
    out = []
    for (yy, mm) in keys:
        days = ((date(yy + (mm == 12), mm % 12 + 1, 1)) - date(yy, mm, 1)).days
        s = stats[(yy, mm)]
        out.append({"m": date(yy, mm, 1).strftime("%b"), "revenue": s["revenue"], "online": s["online"], "offline": s["offline"],
                    "occ": min(100, round(s["nights"] / (room_count * days) * 100))})
    return out


# ------------------------------------------------------------------ renderers
def to_xlsx(title: str, rows: list[dict]) -> bytes:
    wb = Workbook()
    ws = wb.active
    ws.title = title[:30]
    ws.append([f"Royal Stay — {title}"])
    ws["A1"].font = Font(bold=True, size=14, color="0B2D52")
    ws.append([])
    if rows:
        ws.append(list(rows[0].keys()))
        for cell in ws[3]:
            cell.font = Font(bold=True, color="FFFFFF")
            cell.fill = PatternFill("solid", fgColor="0B2D52")
            cell.alignment = Alignment(horizontal="center")
        for r in rows:
            ws.append(list(r.values()))
        for col in ws.columns:
            ws.column_dimensions[col[2].column_letter].width = min(40, max(len(str(c.value or "")) for c in col) + 3)
    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


def to_pdf(title: str, subtitle: str, rows: list[dict]) -> bytes:
    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=landscape(A4), leftMargin=28, rightMargin=28, topMargin=28, bottomMargin=28)
    styles = getSampleStyleSheet()
    story = [Paragraph(f"<font color='#0B2D52' size=18><b>Royal Stay</b></font> — {title}", styles["Title"]),
             Paragraph(subtitle, styles["Normal"]), Spacer(1, 12)]
    if rows:
        data = [list(rows[0].keys())] + [[f"₹{v:,}" if isinstance(v, int) and k in ("Amount", "Revenue", "Gross Revenue", "Collected", "Paid", "Refunded", "Retained", "Total Spend", "Charge", "Balance", "Avg Value") else str(v) for k, v in r.items()] for r in rows]
        tbl = Table(data, repeatRows=1)
        tbl.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), NAVY), ("TEXTCOLOR", (0, 0), (-1, 0), colors.white), ("FONTSIZE", (0, 0), (-1, -1), 8),
            ("LINEBELOW", (0, 0), (-1, 0), 2, GOLD), ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#F3F6FB")]),
            ("GRID", (0, 0), (-1, -1), 0.25, colors.HexColor("#E5E7EB")), ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ]))
        story.append(tbl)
    else:
        story.append(Paragraph("No records for the selected range.", styles["Normal"]))
    doc.build(story)
    return buf.getvalue()
