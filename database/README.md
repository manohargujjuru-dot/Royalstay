# database/

Everything the backend stores is kept in this folder.

| File / folder | What it is |
|---|---|
| `royalstay.db` | The SQLite database file: users, rooms, bookings, payments and so on. It is created automatically on first start. |
| `royalstay.db-shm`, `royalstay.db-wal` | SQLite's temporary working files. Leave them alone. |
| `uploads/kyc/` | Guest ID documents. They are private and can only be opened through the API by front-desk staff. |
| `schema.sql` | The table structure (SQLite), for reading. |
| `schema.postgres.sql` | The same structure for PostgreSQL. |

## Common tasks (run inside the `backend` folder)

```bash
.venv\Scripts\python -m app.seed            # wipe the database and reload the demo data
.venv\Scripts\python -m app.export_schema   # regenerate schema.sql after changing app/models.py
```

## Looking inside the database

Open `royalstay.db` with a free tool such as **DB Browser for SQLite** (sqlitebrowser.org) or the **SQLite Viewer** extension in VS Code.

## Switching to PostgreSQL / MySQL

Set `DATABASE_URL` in `backend/.env`, for example:

```
DATABASE_URL=postgresql+psycopg://royal:secret@localhost:5432/royalstay
```

The tables are created on the next start.
