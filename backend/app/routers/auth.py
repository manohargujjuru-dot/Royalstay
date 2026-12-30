"""Authentication: register, login, OTP verification, forgot/reset password, profile."""
import secrets
from datetime import datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import serializers as S
from ..config import settings
from ..database import get_db
from ..models import OtpCode, User
from ..schemas import ChangePasswordIn, LoginIn, OtpRequestIn, OtpVerifyIn, ProfileIn, RegisterIn, ResetPasswordIn
from ..security import create_access_token, get_current_user, hash_password, phone_in_use, verify_password
from ..services.audit import audit
from ..services.notify import notify

router = APIRouter(prefix="/auth", tags=["Authentication"])


def _issue_otp(db: Session, user: User, purpose: str) -> str:
    code = f"{secrets.randbelow(1_000_000):06d}"
    db.query(OtpCode).filter_by(email=user.email, purpose=purpose, used=False).update({"used": True})
    db.add(OtpCode(email=user.email, purpose=purpose, code_hash=hash_password(code), expires_at=datetime.now() + timedelta(minutes=settings.OTP_EXPIRE_MINUTES)))
    db.commit()
    label = "Verification code" if purpose == "verify" else "Password reset code"
    notify("otp", user.name, user.email, user.phone, channels=["Email", "SMS"], label=label,
           message=f"Your Royal Stay {label.lower()} is {code}. It expires in {settings.OTP_EXPIRE_MINUTES} minutes.")
    return code


def _check_otp(db: Session, email: str, purpose: str, code: str) -> None:
    otp = db.scalar(select(OtpCode).where(OtpCode.email == email, OtpCode.purpose == purpose, OtpCode.used.is_(False)).order_by(OtpCode.id.desc()))
    if not otp or otp.expires_at < datetime.now() or not verify_password(code, otp.code_hash):
        raise HTTPException(400, "Invalid or expired code")
    otp.used = True


def _session(user: User) -> dict:
    return {"accessToken": create_access_token(user), "tokenType": "bearer", "user": S.user(user)}


@router.post("/register", status_code=201)
def register(body: RegisterIn, db: Session = Depends(get_db)):
    if db.scalar(select(User).where(User.email == body.email.lower())):
        raise HTTPException(409, "An account with this email already exists")
    if phone_in_use(db, body.phone):
        raise HTTPException(409, "This mobile number is already registered. Please sign in or use a different number.")
    u = User(name=body.name, email=body.email.lower(), phone=body.phone, password_hash=hash_password(body.password), role="customer", verified=False)
    db.add(u)
    db.commit()
    code = _issue_otp(db, u, "verify")
    notify("customer_registration", u.name, u.email, u.phone)
    audit(db, u.name, "Register", f"Customer account {u.email} created")
    db.commit()
    out = _session(u)
    if settings.DEMO_MODE:
        out["devOtp"] = code
    return out


@router.post("/login")
def login(body: LoginIn, db: Session = Depends(get_db)):
    u = db.scalar(select(User).where(User.email == body.email.strip().lower()))
    if not u or not verify_password(body.password, u.password_hash):
        raise HTTPException(401, "Incorrect email or password")
    if u.status != "Active":
        raise HTTPException(403, "This account is inactive. Contact your administrator.")
    u.last_login = datetime.now()
    audit(db, u.name, "Login", f"{u.role} signed in")
    db.commit()
    return _session(u)


@router.post("/otp/request")
def request_otp(body: OtpRequestIn, db: Session = Depends(get_db)):
    u = db.scalar(select(User).where(User.email == body.email.lower()))
    out = {"ok": True, "message": "If the account exists, a code has been sent."}
    if u:
        code = _issue_otp(db, u, body.purpose)
        if settings.DEMO_MODE:
            out["devOtp"] = code
    return out


@router.post("/verify")
def verify(body: OtpVerifyIn, db: Session = Depends(get_db)):
    _check_otp(db, body.email.lower(), "verify", body.code)
    u = db.scalar(select(User).where(User.email == body.email.lower()))
    u.verified = True
    db.commit()
    return {"ok": True, "user": S.user(u)}


@router.post("/password/forgot")
def forgot(body: OtpRequestIn, db: Session = Depends(get_db)):
    return request_otp(OtpRequestIn(email=body.email, purpose="reset"), db)


@router.post("/password/reset")
def reset(body: ResetPasswordIn, db: Session = Depends(get_db)):
    _check_otp(db, body.email.lower(), "reset", body.code)
    u = db.scalar(select(User).where(User.email == body.email.lower()))
    u.password_hash = hash_password(body.new_password)
    audit(db, u.name, "Password", "Password reset via OTP")
    db.commit()
    return {"ok": True}


@router.get("/me")
def me(user: User = Depends(get_current_user)):
    return S.user(user)


@router.patch("/me")
def update_me(body: ProfileIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if body.phone and phone_in_use(db, body.phone, exclude_id=user.id):
        raise HTTPException(409, "This mobile number is already registered to another account")
    for k, v in body.model_dump(exclude_none=True).items():
        setattr(user, k, v)
    db.add(user)
    db.commit()
    return S.user(user)


@router.post("/me/password")
def change_password(body: ChangePasswordIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if not verify_password(body.current_password, user.password_hash):
        raise HTTPException(400, "Current password is incorrect")
    user.password_hash = hash_password(body.new_password)
    db.add(user)
    audit(db, user.name, "Password", "Password changed")
    db.commit()
    return {"ok": True}
