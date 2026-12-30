"""Password hashing, JWT tokens and role-based access dependencies."""
from datetime import datetime, timedelta, timezone
from typing import Iterable

import bcrypt
import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from .config import settings
from .database import get_db
from .models import User

ALGORITHM = "HS256"
STAFF_ROLES = ("super_admin", "admin", "receptionist", "housekeeping", "service", "accounts")
MANAGERS = ("super_admin", "admin")
FRONT_DESK = ("super_admin", "admin", "receptionist")

bearer = HTTPBearer(auto_error=False)


def hash_password(raw: str) -> str:
    return bcrypt.hashpw(raw.encode(), bcrypt.gensalt()).decode()


def verify_password(raw: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(raw.encode(), hashed.encode())
    except ValueError:
        return False


def create_access_token(user: User) -> str:
    now = datetime.now(timezone.utc)
    payload = {"sub": str(user.id), "role": user.role, "iat": now, "exp": now + timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)}
    return jwt.encode(payload, settings.SECRET_KEY, algorithm=ALGORITHM)


def decode_token(token: str) -> dict:
    return jwt.decode(token, settings.SECRET_KEY, algorithms=[ALGORITHM])


def user_from_token(db: Session, token: str) -> User | None:
    try:
        data = decode_token(token)
    except jwt.PyJWTError:
        return None
    user = db.get(User, int(data["sub"]))
    if not user or user.status != "Active":
        return None
    return user


def get_current_user(creds: HTTPAuthorizationCredentials | None = Depends(bearer), db: Session = Depends(get_db)) -> User:
    if not creds:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Not authenticated")
    user = user_from_token(db, creds.credentials)
    if not user:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid or expired token")
    return user


def get_optional_user(creds: HTTPAuthorizationCredentials | None = Depends(bearer), db: Session = Depends(get_db)) -> User | None:
    return user_from_token(db, creds.credentials) if creds else None


def require_roles(*roles: str):
    """Dependency factory: allow only the listed roles (RBAC enforced on every endpoint)."""
    allowed: Iterable[str] = roles

    def checker(user: User = Depends(get_current_user)) -> User:
        if user.role not in allowed:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Your role does not have permission for this action")
        return user

    return checker


def require_staff(user: User = Depends(get_current_user)) -> User:
    if user.role not in STAFF_ROLES:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Staff only")
    return user


def phone_in_use(db, phone: str, exclude_id: int | None = None) -> bool:
    """True when another account already uses this mobile number (digits are compared, so '98765 43210' == '9876543210')."""
    from sqlalchemy import select

    from .models import User

    digits = "".join(c for c in (phone or "") if c.isdigit())[-10:]
    if not digits:
        return False
    for uid, ph in db.execute(select(User.id, User.phone).where(User.phone != "")):
        if uid != exclude_id and "".join(c for c in ph if c.isdigit())[-10:] == digits:
            return True
    return False
