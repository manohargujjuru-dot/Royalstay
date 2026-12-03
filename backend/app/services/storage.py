"""Secure KYC document storage. Files live outside any public/static path and are only
streamed back through an authenticated, role-checked endpoint."""
import secrets
from pathlib import Path

from fastapi import HTTPException, UploadFile

from ..config import settings

ALLOWED = {".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".pdf": "application/pdf"}
MAGIC = {b"\xff\xd8\xff": ".jpg", b"\x89PNG": ".png", b"%PDF": ".pdf"}


def save_kyc(file: UploadFile, booking_code: str) -> tuple[str, str]:
    ext = Path(file.filename or "").suffix.lower()
    if ext not in ALLOWED:
        raise HTTPException(400, "Only JPG, PNG or PDF documents are allowed")
    data = file.file.read(settings.MAX_UPLOAD_MB * 1024 * 1024 + 1)
    if len(data) > settings.MAX_UPLOAD_MB * 1024 * 1024:
        raise HTTPException(413, f"File too large (max {settings.MAX_UPLOAD_MB} MB)")
    if not any(data.startswith(sig) for sig in MAGIC):
        raise HTTPException(400, "File content is not a valid image or PDF")
    folder = Path(settings.UPLOAD_DIR) / "kyc"
    folder.mkdir(parents=True, exist_ok=True)
    name = f"{booking_code}-{secrets.token_hex(8)}{ext}"
    (folder / name).write_bytes(data)
    return f"kyc/{name}", file.filename or name


# ---------------------------------------------------------------- public website media
MEDIA_TYPES = {".jpg", ".jpeg", ".png", ".webp", ".mp4", ".webm"}
MAX_MEDIA_MB = 25


def _looks_like(ext: str, data: bytes) -> bool:
    if ext in (".jpg", ".jpeg"):
        return data.startswith(b"\xff\xd8\xff")
    if ext == ".png":
        return data.startswith(b"\x89PNG")
    if ext == ".webp":
        return data[:4] == b"RIFF" and data[8:12] == b"WEBP"
    if ext == ".mp4":
        return data[4:8] == b"ftyp"
    return data.startswith(b"\x1a\x45\xdf\xa3")  # webm


def media_dir() -> Path:
    folder = Path(settings.UPLOAD_DIR) / "media"
    folder.mkdir(parents=True, exist_ok=True)
    return folder


def save_media(file: UploadFile) -> str:
    ext = Path(file.filename or "").suffix.lower()
    if ext not in MEDIA_TYPES:
        raise HTTPException(400, "Only JPG, PNG, WEBP images or MP4/WEBM videos are allowed")
    data = file.file.read(MAX_MEDIA_MB * 1024 * 1024 + 1)
    if len(data) > MAX_MEDIA_MB * 1024 * 1024:
        raise HTTPException(413, f"File too large (max {MAX_MEDIA_MB} MB)")
    if not _looks_like(ext, data):
        raise HTTPException(400, "File content does not match its type")
    name = f"{secrets.token_hex(12)}{ext}"
    (media_dir() / name).write_bytes(data)
    return name


def media_path(name: str) -> Path:
    path = media_dir() / Path(name).name
    if not path.is_file():
        raise HTTPException(404, "File not found")
    return path


def kyc_path(rel: str) -> Path:
    path = (Path(settings.UPLOAD_DIR) / rel).resolve()
    if not str(path).startswith(str(Path(settings.UPLOAD_DIR).resolve())) or not path.exists():
        raise HTTPException(404, "Document not found")
    return path
