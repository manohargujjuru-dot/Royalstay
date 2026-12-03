"""Royal Stay — Hotel Booking & Management System API (FastAPI)."""
import asyncio
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse

from .config import settings
from .routers import admin, auth, bookings, inventory, operations, public
from .seed import init_db
from .services.events import hub

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")


@asynccontextmanager
async def lifespan(_: FastAPI):
    init_db()
    hub.loop = asyncio.get_running_loop()
    yield


app = FastAPI(
    title=settings.APP_NAME,
    version="1.0.0",
    description="Shared booking engine, front desk, housekeeping, payments, reports and notifications for Royal Stay.",
    lifespan=lifespan,
    docs_url="/api/docs",
    openapi_url="/api/openapi.json",
)
app.add_middleware(CORSMiddleware, allow_origins=settings.cors_list, allow_credentials=False, allow_methods=["*"], allow_headers=["*"])
app.add_middleware(GZipMiddleware, minimum_size=1000)

for r in (public.router, auth.router, bookings.router, inventory.router, operations.router, admin.router):
    app.include_router(r, prefix=settings.API_PREFIX)


@app.exception_handler(Exception)
async def unhandled(_: Request, exc: Exception):
    logging.getLogger("royalstay").exception("Unhandled error: %s", exc)
    return JSONResponse(status_code=500, content={"detail": "Something went wrong on our side. Please try again."})


@app.get("/api/health", tags=["Health"])
def health():
    return {"status": "ok", "app": settings.APP_NAME}
