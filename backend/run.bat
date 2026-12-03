@echo off
REM Start only the backend API (http://localhost:8000, docs at /api/docs)
cd /d "%~dp0"
.venv\Scripts\python -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
