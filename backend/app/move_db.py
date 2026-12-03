"""Copy every table from the local SQLite database into the database named by DATABASE_URL (e.g. Aiven PostgreSQL).

    cd backend
    .venv\\Scripts\\python -m app.move_db            # target must be empty
    .venv\\Scripts\\python -m app.move_db --replace  # wipe the target's Royal Stay tables first

The SQLite file is only read. Row counts are compared at the end.
"""
import sys

from sqlalchemy import create_engine, func, select, text

from .config import DATABASE_DIR
from .database import DATABASE_URL, Base, engine as target, is_sqlite
from . import models  # noqa: F401  (registers the tables)

SOURCE = f"sqlite:///file:{(DATABASE_DIR / 'royalstay.db').as_posix()}?mode=ro&uri=true"
CHUNK = 500


def masked(url: str) -> str:
    head, _, tail = url.partition("@")
    return (head.rsplit(":", 1)[0] + ":****@" + tail) if tail else url


def main(replace: bool) -> int:
    if is_sqlite:
        print("DATABASE_URL still points to SQLite. Put the Aiven address in backend/.env first.")
        return 1
    source = create_engine(SOURCE)
    tables = Base.metadata.sorted_tables  # parents before children
    print(f"Target: {masked(DATABASE_URL)}")

    with target.connect() as conn:
        print("Connected:", conn.execute(text("select version()")).scalar().split(",")[0])

    if replace:
        Base.metadata.drop_all(target)
    Base.metadata.create_all(target)
    with target.connect() as conn:
        filled = [t.name for t in tables if conn.execute(select(func.count()).select_from(t)).scalar()]
    if filled:
        print("The target already has data in:", ", ".join(filled))
        print("Nothing was copied. Run again with --replace to overwrite it.")
        return 1

    with source.connect() as src, target.begin() as dst:
        for t in tables:
            rows = src.execute(select(*t.columns)).mappings().all()
            for i in range(0, len(rows), CHUNK):
                dst.execute(t.insert(), [dict(r) for r in rows[i:i + CHUNK]])
            print(f"  {t.name:<24} {len(rows):>6} rows")
        if target.dialect.name == "postgresql":  # new rows must continue after the copied ids
            for t in tables:
                pk = list(t.primary_key.columns)
                if len(pk) == 1 and pk[0].autoincrement in (True, "auto") and pk[0].type.python_type is int:
                    dst.execute(text(f"SELECT setval(pg_get_serial_sequence('{t.name}', '{pk[0].name}'), "
                                     f"COALESCE((SELECT MAX({pk[0].name}) FROM {t.name}), 0) + 1, false)"))

    bad = []
    with source.connect() as src, target.connect() as dst:
        for t in tables:
            a = src.execute(select(func.count()).select_from(t)).scalar()
            b = dst.execute(select(func.count()).select_from(t)).scalar()
            if a != b:
                bad.append(f"{t.name}: {a} vs {b}")
    if bad:
        print("Row counts differ:", "; ".join(bad))
        return 1
    print("Done - every table copied and row counts match.")
    return 0


if __name__ == "__main__":
    sys.exit(main("--replace" in sys.argv))
