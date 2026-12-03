"""Point every test at a throw-away database BEFORE any application module is imported.

pytest loads this file first. The check at the bottom stops the run if the application would still
use a real database, so tests can never write to live hotel data."""
import os
import sys
import tempfile

_tmp = tempfile.mkdtemp(prefix="royalstay-test-")
# Optional: TEST_DATABASE_URL runs the suite on a server database (e.g. PostgreSQL) whose name contains "test".
_server = os.environ.get("TEST_DATABASE_URL", "")
if _server and "test" not in _server.rsplit("/", 1)[-1].split("?")[0].lower():
    raise RuntimeError("TEST_DATABASE_URL must name a database containing 'test'; refusing to run.")
os.environ.update(DATABASE_URL=_server or f"sqlite:///{_tmp}/test.db", UPLOAD_DIR=f"{_tmp}/uploads", NOTIFY_SYNC="true",
                  AUTO_SEED="true", DEMO_MODE="true",
                  # never send real messages from a test, whatever backend/.env contains
                  SMTP_HOST="", TWILIO_ACCOUNT_SID="", TWILIO_AUTH_TOKEN="")

if "app.config" in sys.modules or "app.database" in sys.modules:
    raise RuntimeError("The application was imported before the test database was set up; refusing to run.")

from app.config import settings  # noqa: E402

if not _server and _tmp.replace("\\", "/") not in settings.DATABASE_URL.replace("\\", "/"):
    raise RuntimeError(f"Tests would use {settings.DATABASE_URL}; refusing to run.")
