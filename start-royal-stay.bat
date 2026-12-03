@echo off
REM ============================================================
REM  Royal Stay - starts the BACKEND (Python, port 8000) and the
REM  FRONTEND (React, port 5173) in two separate windows.
REM ============================================================
cd /d "%~dp0"

if not exist backend\.venv (
  echo [1/2] Setting up Python backend for the first time...
  python -m venv backend\.venv
  backend\.venv\Scripts\python -m pip install -r backend\requirements.txt
)
if not exist frontend\node_modules (
  echo [2/2] Installing frontend packages for the first time...
  cd frontend && call npm install && cd ..
)

REM Both windows restart their server automatically if it stops (see logs\server-restarts.log)
start "Royal Stay - BACKEND"  cmd /k ""%~dp0backend\keep-running.bat""
start "Royal Stay - FRONTEND" cmd /k ""%~dp0frontend\keep-running.bat""

echo.
echo  Website:   http://localhost:5173
echo  API docs:  http://localhost:8000/api/docs
echo  Other devices on the same Wi-Fi:  http://YOUR-IP:5173   (run ipconfig to find YOUR-IP)
