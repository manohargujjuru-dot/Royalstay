"""Writes the database table definitions to /database as plain SQL (for reading / creating the DB by hand).

Run from the backend folder:  .venv\Scripts\python -m app.export_schema"""
from sqlalchemy.dialects import postgresql, sqlite
from sqlalchemy.schema import CreateIndex, CreateTable

from . import models  # noqa: F401  (registers all tables)
from .config import DATABASE_DIR
from .database import Base

HEADER = "-- Royal Stay — database schema ({db})\n-- Generated from backend/app/models.py. Do not edit by hand; change the models and re-run export_schema.\n\n"


def render(dialect, name: str) -> str:
    out = [HEADER.format(db=name)]
    for table in Base.metadata.sorted_tables:
        out.append(str(CreateTable(table).compile(dialect=dialect)).strip() + ";\n")
        for idx in sorted(table.indexes, key=lambda i: i.name or ""):
            out.append(str(CreateIndex(idx).compile(dialect=dialect)).strip() + ";\n")
        out.append("\n")
    return "".join(out)


if __name__ == "__main__":
    (DATABASE_DIR / "schema.sql").write_text(render(sqlite.dialect(), "SQLite"), encoding="utf-8")
    (DATABASE_DIR / "schema.postgres.sql").write_text(render(postgresql.dialect(), "PostgreSQL"), encoding="utf-8")
    print("Wrote database/schema.sql and database/schema.postgres.sql")
