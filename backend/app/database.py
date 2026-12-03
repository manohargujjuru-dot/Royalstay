from sqlalchemy import create_engine, event
from sqlalchemy.orm import DeclarativeBase, sessionmaker
from sqlalchemy.pool import NullPool

from .config import settings

def _normalize(url: str) -> str:
    """Hosted providers (Aiven, Neon, Heroku…) give "postgres://…"; SQLAlchemy needs the driver named."""
    for prefix in ("postgres://", "postgresql://"):
        if url.startswith(prefix):
            return "postgresql+psycopg://" + url[len(prefix):]
    return url


DATABASE_URL = _normalize(settings.DATABASE_URL)
is_sqlite = DATABASE_URL.startswith("sqlite")
# A request keeps its session while it waits for a worker thread. With the default pool of 15
# connections, a burst of requests could use them all up and stall the server for 30 s at a time.
# SQLite connections are just file handles, so they are not pooled; server databases get a large pool.
engine = create_engine(
    DATABASE_URL,
    connect_args={"check_same_thread": False, "timeout": 30} if is_sqlite else {},
    **({"poolclass": NullPool} if is_sqlite else {"pool_size": settings.DB_POOL_SIZE, "max_overflow": settings.DB_MAX_OVERFLOW,
                                                      "pool_pre_ping": True, "pool_recycle": 1800, "pool_timeout": 30}),
)

if is_sqlite:
    @event.listens_for(engine, "connect")
    def _sqlite_pragmas(dbapi_conn, _):
        cur = dbapi_conn.cursor()
        cur.execute("PRAGMA foreign_keys=ON")
        cur.execute("PRAGMA journal_mode=WAL")
        cur.close()

SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
