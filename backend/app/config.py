"""Application settings, loaded from environment variables / backend/.env."""
from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

BASE_DIR = Path(__file__).resolve().parent.parent      # …/backend
PROJECT_DIR = BASE_DIR.parent                          # project root
DATABASE_DIR = PROJECT_DIR / "database"                 # SQLite file + uploaded KYC documents live here
DATABASE_DIR.mkdir(exist_ok=True)


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=BASE_DIR / ".env", env_file_encoding="utf-8", extra="ignore")

    APP_NAME: str = "Royal Stay API"
    API_PREFIX: str = "/api/v1"
    # SQLite by default; set e.g. postgresql+psycopg://user:pass@host/royalstay for production
    DATABASE_URL: str = f"sqlite:///{(DATABASE_DIR / 'royalstay.db').as_posix()}"
    # Connections kept open to a server database (PostgreSQL/MySQL). Hosted plans such as Aiven
    # allow only a limited number (about 20 on small plans), so stay well below that.
    DB_POOL_SIZE: int = 5
    DB_MAX_OVERFLOW: int = 5
    SECRET_KEY: str = "change-me-in-production-use-a-long-random-string"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 12
    CORS_ORIGINS: str = "*"
    UPLOAD_DIR: Path = DATABASE_DIR / "uploads"
    MAX_UPLOAD_MB: int = 5

    # Business rules
    TAX_RATE: float = 0.12
    ADVANCE_PCT: int = 30
    BOOKING_HOLD_MINUTES: int = 15          # inventory held for an unpaid online booking
    WALKIN_DISCOUNT_LIMIT_PCT: int = 25     # receptionists need manager approval above this
    OTP_EXPIRE_MINUTES: int = 10

    # Demo helpers (seed data, OTP echoed in API responses, reset endpoint). Disable in production.
    DEMO_MODE: bool = True
    AUTO_SEED: bool = True

    # Payment gateway: "mock" (auto-approve in dev) or "razorpay"
    PAYMENT_PROVIDER: str = "mock"
    RAZORPAY_KEY_ID: str = ""
    RAZORPAY_KEY_SECRET: str = ""

    # Notifications: providers fall back to console logging when not configured
    SMTP_HOST: str = ""
    SMTP_PORT: int = 587
    SMTP_USER: str = ""
    SMTP_PASSWORD: str = ""
    SMTP_FROM: str = "Royal Stay <reservations@royalstay.com>"
    TWILIO_ACCOUNT_SID: str = ""
    TWILIO_AUTH_TOKEN: str = ""
    TWILIO_SMS_FROM: str = ""
    TWILIO_WHATSAPP_FROM: str = ""
    NOTIFY_SYNC: bool = False  # True = send inline (tests); False = background thread pool
    STAFF_ALERT_EMAIL: str = "frontoffice@royalstay.com"
    STAFF_ALERT_PHONE: str = "9000000003"
    ENQUIRY_WHATSAPP: str = "9182835717"  # business number that receives website enquiries

    @property
    def cors_list(self) -> list[str]:
        return [o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
