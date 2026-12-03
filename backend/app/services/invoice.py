"""Branded GST tax invoice (PDF) with a booking QR code."""
import io
import random
from datetime import date
from pathlib import Path

import qrcode
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.lib.utils import ImageReader
from reportlab.pdfgen import canvas
from reportlab.platypus import Table, TableStyle

from ..models import Booking, HotelSettings, RoomCategory

NAVY, GOLD, MUTED = colors.HexColor("#0B2D52"), colors.HexColor("#D4AF37"), colors.HexColor("#6B7280")
STATIC = Path(__file__).resolve().parent.parent / "static"
LOGO, WATERMARK = STATIC / "logo-mark.png", STATIC / "watermark.png"
PAPER = colors.HexColor("#FCF8EE")


def paper_background(c: canvas.Canvas, w: float, h: float) -> None:
    """Cream paper with a fine grain, a double gold frame and a large faint logo behind the text."""
    c.setFillColor(PAPER)
    c.rect(0, 0, w, h, stroke=0, fill=1)
    grain = random.Random(7)  # same speckles on every invoice
    for shade in ("#EFE6D2", "#F4EDDC", "#FFFFFF"):
        c.setFillColor(colors.HexColor(shade))
        for _ in range(1500):
            c.circle(grain.uniform(0, w), grain.uniform(0, h), grain.uniform(0.25, 0.7), stroke=0, fill=1)
    c.setStrokeColor(GOLD)
    c.setLineWidth(1.4)
    c.rect(8 * mm, 8 * mm, w - 16 * mm, h - 16 * mm)
    c.setLineWidth(0.4)
    c.rect(10 * mm, 10 * mm, w - 20 * mm, h - 20 * mm)
    if WATERMARK.exists():
        size = 150 * mm
        c.drawImage(ImageReader(str(WATERMARK)), (w - size) / 2, (h - size) / 2 - 8 * mm, size, size, mask="auto")


def money(v: int) -> str:
    return f"Rs. {v:,}"


def render(b: Booking, cat: RoomCategory, hotel: HotelSettings, bill: dict, service_names: dict[str, str]) -> bytes:
    buf = io.BytesIO()
    c = canvas.Canvas(buf, pagesize=A4, pageCompression=1)
    w, h = A4
    x0, y = 18 * mm, h - 20 * mm
    paper_background(c, w, h)

    if LOGO.exists():
        c.drawImage(ImageReader(str(LOGO)), x0, y - 22 * mm, 24 * mm, 24 * mm, mask="auto")
    c.setFillColor(NAVY)
    c.setFont("Helvetica-Bold", 20)
    c.drawString(x0 + 28 * mm, y - 8 * mm, hotel.name)
    c.setFont("Helvetica", 8.5)
    c.setFillColor(MUTED)
    c.drawString(x0 + 28 * mm, y - 13 * mm, hotel.address[:95])
    c.drawString(x0 + 28 * mm, y - 17 * mm, f"GSTIN {hotel.gstin}  ·  {hotel.phone}  ·  {hotel.email}")
    c.setFillColor(NAVY)
    c.setFont("Helvetica-Bold", 16)
    c.drawRightString(w - x0, y - 8 * mm, "TAX INVOICE")
    c.setFont("Helvetica", 9)
    c.drawRightString(w - x0, y - 13 * mm, f"INV-{b.code[-4:]}-{date.today():%Y%m%d}")
    c.drawRightString(w - x0, y - 17 * mm, date.today().strftime("%b %d, %Y"))
    c.setStrokeColor(GOLD)
    c.setLineWidth(2.5)
    c.line(x0, y - 26 * mm, w - x0, y - 26 * mm)

    y -= 36 * mm
    c.setFont("Helvetica-Bold", 8)
    c.setFillColor(MUTED)
    c.drawString(x0, y, "BILLED TO")
    c.drawRightString(w - x0, y, "STAY")
    c.setFillColor(colors.black)
    c.setFont("Helvetica-Bold", 10)
    c.drawString(x0, y - 5 * mm, b.guest_name)
    c.drawRightString(w - x0, y - 5 * mm, b.code)
    c.setFont("Helvetica", 9)
    c.drawString(x0, y - 10 * mm, b.guest_phone)
    c.drawString(x0, y - 14 * mm, b.guest_email)
    c.drawRightString(w - x0, y - 10 * mm, f"{cat.name} · Room {b.room_no}" if b.room_no else f"{cat.name} · Room to be assigned")
    c.drawRightString(w - x0, y - 14 * mm, f"{b.check_in:%b %d, %Y} → {b.check_out:%b %d, %Y}")

    rows = [["Description", "Qty", "Rate", "Amount"], [f"Room charges — {cat.name}", f"{bill['nights']} N", money(bill["rate"]), money(bill["room"])]]
    for s in b.services:
        name = service_names.get(s.service_id, s.service_id) + (f" — {s.option}" if s.option else "")
        rows.append([name, f"{s.qty} km" if s.option.startswith("Other distance") else str(s.qty), money(s.unit_price), money(s.unit_price * s.qty)])
    if bill.get("extras"):
        rows.append(["Additional in-stay services", "1", money(bill["extras"]), money(bill["extras"])])
    tbl = Table(rows, colWidths=[95 * mm, 20 * mm, 30 * mm, 30 * mm])
    tbl.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), NAVY), ("TEXTCOLOR", (0, 0), (-1, 0), colors.white), ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
        ("FONTSIZE", (0, 0), (-1, -1), 9), ("ALIGN", (1, 0), (-1, -1), "RIGHT"), ("LINEBELOW", (0, 0), (-1, -1), 0.25, colors.HexColor("#E5E7EB")),
        ("TOPPADDING", (0, 0), (-1, -1), 6), ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
    ]))
    tw, th = tbl.wrapOn(c, w, h)
    y -= 24 * mm
    tbl.drawOn(c, x0, y - th)
    y -= th + 8 * mm

    lines = []
    if bill["discount"]:
        lines.append(("Discount", f"- {money(bill['discount'])}"))
    lines += [("CGST 6% + SGST 6%", money(bill["tax"])), ("Grand Total", money(bill["total"])), ("Amount paid", money(b.paid)),
              ("Balance", money(max(0, bill["total"] - b.paid)))]
    if b.refunded:
        lines.append(("Refunded", money(b.refunded)))
    for label, val in lines:
        bold = label in ("Grand Total", "Balance")
        c.setFont("Helvetica-Bold" if bold else "Helvetica", 11 if label == "Grand Total" else 9.5)
        c.setFillColor(NAVY if bold else colors.black)
        c.drawString(w - x0 - 75 * mm, y, label)
        c.drawRightString(w - x0, y, val)
        y -= 6.5 * mm

    qr = qrcode.make(f"ROYALSTAY:{b.code}")
    qbuf = io.BytesIO()
    qr.save(qbuf, format="PNG")
    qbuf.seek(0)
    c.drawImage(ImageReader(qbuf), x0, y - 4 * mm, 30 * mm, 30 * mm)
    c.setFont("Helvetica", 7.5)
    c.setFillColor(MUTED)
    c.drawString(x0, y - 8 * mm, "Scan to verify booking")

    c.setFont("Helvetica-Oblique", 9)
    c.drawCentredString(w / 2, 18 * mm, f"Thank you for staying with {hotel.name}. We look forward to welcoming you again.")
    c.showPage()
    c.save()
    return buf.getvalue()
