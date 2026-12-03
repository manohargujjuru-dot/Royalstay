from sqlalchemy.orm import Session

from ..models import AuditLog


def audit(db: Session, user_name: str, action: str, detail: str, entity: str = "") -> None:
    """Record a critical business event (committed together with the caller's transaction)."""
    db.add(AuditLog(user_name=user_name or "System", action=action, detail=detail[:500], entity=entity))
