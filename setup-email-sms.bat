@echo off
REM Guided setup for automatic booking confirmations (email, SMS, WhatsApp).
cd /d "%~dp0backend"
if not exist .venv (
  echo Please run start-royal-stay.bat once first to install everything.
  pause
  exit /b 1
)
.venv\Scripts\python -m app.setup_messaging
pause
