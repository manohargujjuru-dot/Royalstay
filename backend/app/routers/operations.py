"""Housekeeping, maintenance and additional-service fulfilment."""
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import or_, select
from sqlalchemy.orm import Session, lazyload, selectinload

from .. import serializers as S
from ..database import get_db
from ..models import Booking, HousekeepingTask, MaintenanceTicket, Room, RoomCategory, Service, ServiceRequest, User
from ..schemas import HkAssignIn, HkStatusIn, MaintenanceIn, ServiceRequestIn, ServiceRequestUpdateIn
from ..security import FRONT_DESK, MANAGERS, require_roles
from ..services import engine
from ..services.audit import audit
from ..services.events import hub
from ..services.notify import notify

router = APIRouter(tags=["Operations"])
HK_ROLES = (*MANAGERS, "receptionist", "housekeeping")
SVC_ROLES = (*MANAGERS, "receptionist", "service")


def _staff(db: Session, ref: str, roles: tuple[str, ...]) -> User | None:
    if not ref:
        return None
    u = db.get(User, int(ref)) if ref.isdigit() else db.scalar(select(User).where(User.name == ref))
    if not u or u.role not in roles or u.status != "Active":
        raise HTTPException(400, f"'{ref}' is not an active {'/'.join(roles)} staff member")
    return u


# ---------------------------------------------------------------- housekeeping
@router.get("/housekeeping/tasks")
def hk_tasks(_: User = Depends(require_roles(*HK_ROLES)), db: Session = Depends(get_db)):
    return [S.hk_task(t) for t in db.scalars(select(HousekeepingTask).options(selectinload(HousekeepingTask.assigned_to)).where(HousekeepingTask.status != "Done").order_by(HousekeepingTask.id)).all()]


def _task(db: Session, room: str) -> HousekeepingTask:
    t = db.scalar(select(HousekeepingTask).where(HousekeepingTask.room_no == room, HousekeepingTask.status != "Done"))
    if not t:
        raise HTTPException(404, f"No open housekeeping task for room {room}")
    return t


@router.post("/housekeeping/tasks/{room}/assign")
def hk_assign(room: str, body: HkAssignIn, user: User = Depends(require_roles(*HK_ROLES)), db: Session = Depends(get_db)):
    t = _task(db, room)
    staff = _staff(db, body.staff, ("housekeeping",)) if body.staff else None
    if user.role == "housekeeping" and staff and staff.id != user.id:
        raise HTTPException(403, "Housekeeping staff can only assign tasks to themselves")
    t.assigned_to = staff
    if staff and t.status == "Pending":
        t.status = "In Progress"
    audit(db, user.name, "Housekeeping", f"Room {room} assigned to {staff.name if staff else 'nobody'}")
    db.commit()
    hub.publish("housekeeping")
    return S.hk_task(t)


@router.post("/housekeeping/tasks/{room}/status")
def hk_status(room: str, body: HkStatusIn, user: User = Depends(require_roles(*HK_ROLES)), db: Session = Depends(get_db)):
    t = _task(db, room)
    t.status = body.status
    if body.status == "In Progress" and not t.assigned_to_id and user.role == "housekeeping":
        t.assigned_to = user
    audit(db, user.name, "Housekeeping", f"Room {room} → {body.status}")
    db.commit()
    hub.publish("housekeeping")
    return S.hk_task(t)


@router.post("/housekeeping/tasks/{room}/inspect")
def hk_inspect(room: str, user: User = Depends(require_roles(*HK_ROLES)), db: Session = Depends(get_db)):
    t = _task(db, room)
    if t.status != "Ready for Inspection":
        raise HTTPException(400, "Room must be cleaned before inspection")
    t.status, t.completed_at = "Done", datetime.now()
    r = db.get(Room, room)
    open_ticket = db.scalar(select(MaintenanceTicket).where(MaintenanceTicket.room_no == room, MaintenanceTicket.status != "Resolved", MaintenanceTicket.blocked.is_(True)))
    r.status = "Maintenance" if open_ticket else "Available"
    audit(db, user.name, "Housekeeping", f"Room {room} inspected → {r.status}")
    db.commit()
    hub.publish("rooms", f"Room {room} is ready")
    return S.room(r)


# ---------------------------------------------------------------- maintenance
@router.get("/maintenance")
def tickets(_: User = Depends(require_roles(*HK_ROLES)), db: Session = Depends(get_db)):
    return [S.ticket(t) for t in db.scalars(select(MaintenanceTicket).order_by(MaintenanceTicket.id.desc())).all()]


@router.post("/maintenance", status_code=201)
def report_issue(body: MaintenanceIn, user: User = Depends(require_roles(*HK_ROLES)), db: Session = Depends(get_db)):
    r = db.get(Room, body.room)
    if not r:
        raise HTTPException(404, "Room not found")
    t = MaintenanceTicket(room_no=r.no, issue=body.issue, priority=body.priority, reported_by=user.name, blocked=body.block)
    if body.block and r.status in ("Available", "Cleaning", "Blocked"):
        r.status = "Maintenance"
    db.add(t)
    audit(db, user.name, "Maintenance", f"Room {r.no}: {body.issue} ({body.priority}{', blocked' if body.block else ''})")
    db.commit()
    hub.publish("rooms", f"Maintenance reported for room {r.no}")
    return S.ticket(t)


@router.post("/maintenance/{tid}/resolve")
def resolve_issue(tid: int, user: User = Depends(require_roles(*MANAGERS, "receptionist")), db: Session = Depends(get_db)):
    t = db.get(MaintenanceTicket, tid)
    if not t or t.status == "Resolved":
        raise HTTPException(404, "Open ticket not found")
    t.status, t.resolved_at = "Resolved", datetime.now()
    r = db.get(Room, t.room_no)
    if r.status == "Maintenance":
        r.status = "Cleaning"
        db.add(HousekeepingTask(room_no=r.no, type="Post-maintenance Inspection", status="Pending"))
    audit(db, user.name, "Maintenance", f"MT-{t.id} resolved; room {r.no} sent for inspection")
    db.commit()
    hub.publish("housekeeping")
    return S.ticket(t)


# ---------------------------------------------------------------- service requests
@router.get("/service-requests")
def service_requests(user: User = Depends(require_roles(*SVC_ROLES, "accounts")), db: Session = Depends(get_db)):
    q = select(ServiceRequest).options(selectinload(ServiceRequest.booking).options(lazyload(Booking.services), lazyload(Booking.additional_guests), lazyload(Booking.kyc)), selectinload(ServiceRequest.assigned_to)).where(ServiceRequest.status != "Cancelled").order_by(ServiceRequest.id.desc())
    return [S.service_request(r) for r in db.scalars(q).all()]


@router.post("/service-requests", status_code=201)
def create_request(body: ServiceRequestIn, user: User = Depends(require_roles(*SVC_ROLES)), db: Session = Depends(get_db)):
    b = engine.get_booking(db, body.booking_id)
    if b.status not in ("Confirmed", "Checked-in"):
        raise HTTPException(400, "Service requests need an active booking")
    svc = db.get(Service, body.service_id)
    if not svc:
        raise HTTPException(404, "Service not found")
    if svc.options and body.option and not engine.rate_for(svc, body.option):
        raise HTTPException(400, f"'{body.option}' is not on the {svc.name} rate list")
    engine.check_service_qty(svc, [(body.option or "", body.qty)], b.adults + b.children, engine.nights(b.check_in, b.check_out), engine.service_ordered(db, b, svc))
    assignee = _staff(db, body.assigned_to, ("service",)) if body.assigned_to else None
    # the quantity is always written first ("Half day × 2", "Qty 2"), so later limit checks can count it
    details = " · ".join(x for x in (engine.line_details(svc, body.option or "", body.qty), body.details) if x and x != "—")
    charge = body.charge
    if body.option or charge is None:
        charge = engine.unit_price(svc, db.get(RoomCategory, b.category_id), body.option) * body.qty
    r = ServiceRequest(booking_id=b.id, service_id=svc.id, schedule=body.schedule, details=details or "—",
                       charge=charge, extra=True, status=body.status if body.status in ("Pending", "Completed") else "Pending",
                       assigned_to_id=assignee.id if assignee else None)
    db.add(r)
    db.flush()
    audit(db, user.name, "Service", f"SR-{r.id} {svc.name} for {b.code} (₹{r.charge}, billed at check-out)")
    db.commit()
    notify("service_confirmed", b.guest_name, b.guest_email, b.guest_phone, service=f"{svc.name} (₹{r.charge:,}, booking {b.code})", schedule=r.schedule or "as requested")
    hub.publish("services", f"New service request: {svc.name} for {b.guest_name}")
    return S.service_request(r)


@router.patch("/service-requests/{rid}")
def update_request(rid: int, body: ServiceRequestUpdateIn, user: User = Depends(require_roles(*SVC_ROLES)), db: Session = Depends(get_db)):
    r = db.get(ServiceRequest, rid)
    if not r:
        raise HTTPException(404, "Request not found")
    if body.assigned_to is not None:
        staff = _staff(db, body.assigned_to, ("service",)) if body.assigned_to else None
        if user.role == "service" and staff and staff.id != user.id:
            raise HTTPException(403, "Service staff can only take tasks for themselves")
        r.assigned_to = staff
        if staff:
            notify("service_assigned", staff.name, staff.email, staff.phone, service=r.service.name, schedule=r.schedule)
    if body.status:
        if user.role == "service" and r.assigned_to_id not in (None, user.id):
            raise HTTPException(403, "This task is assigned to someone else")
        r.status = body.status
        if body.status == "In Progress" and not r.assigned_to_id and user.role == "service":
            r.assigned_to = user
    audit(db, user.name, "Service", f"SR-{r.id} → {r.status}{f' ({r.assigned_to.name})' if r.assigned_to else ''}")
    db.commit()
    hub.publish("services")
    return S.service_request(r)
