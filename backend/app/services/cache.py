"""Short-lived cache for the large read-only lists every staff screen asks for.

The result is built once and reused until anything is written to the database (any commit in this
process clears it). The time limit is a safety net for writes made by another process."""
import json
import threading
import time
from typing import Callable

from fastapi.responses import Response
from sqlalchemy import event
from sqlalchemy.orm import Session

MAX_AGE_SECONDS = 15
_version = 0
_store: dict[str, tuple[int, float, bytes]] = {}
_lock = threading.Lock()


@event.listens_for(Session, "after_commit")
def _data_changed(_: Session) -> None:
    global _version
    _version += 1


def cached_json(key: str, build: Callable[[], object]) -> Response:
    hit = _store.get(key)
    if not hit or hit[0] != _version or time.monotonic() - hit[1] > MAX_AGE_SECONDS:
        with _lock:  # many requests at once: compute it only once
            hit = _store.get(key)
            if not hit or hit[0] != _version or time.monotonic() - hit[1] > MAX_AGE_SECONDS:
                version = _version
                body = json.dumps(build(), ensure_ascii=False, separators=(",", ":")).encode()
                hit = _store[key] = (version, time.monotonic(), body)
    return Response(hit[2], media_type="application/json")
