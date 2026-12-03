"""Real-time push to staff dashboards over WebSocket.

Route handlers run in a worker thread, so `publish()` hands messages to the event loop thread-safely."""
import asyncio
import json
import logging

from fastapi import WebSocket

log = logging.getLogger("royalstay.events")


class Hub:
    def __init__(self) -> None:
        self.clients: set[WebSocket] = set()
        self.loop: asyncio.AbstractEventLoop | None = None

    async def connect(self, ws: WebSocket) -> None:
        await ws.accept()
        self.clients.add(ws)

    def disconnect(self, ws: WebSocket) -> None:
        self.clients.discard(ws)

    async def _broadcast(self, message: str) -> None:
        dead = []
        for ws in list(self.clients):
            try:
                await ws.send_text(message)
            except Exception:  # noqa: BLE001 - client went away
                dead.append(ws)
        for ws in dead:
            self.disconnect(ws)

    def publish(self, kind: str, message: str = "", **data) -> None:
        if not self.loop or not self.clients:
            return
        payload = json.dumps({"kind": kind, "message": message, **data}, default=str)
        try:
            asyncio.run_coroutine_threadsafe(self._broadcast(payload), self.loop)
        except RuntimeError:
            log.debug("event loop not running; event dropped")


hub = Hub()
