@echo off
REM ============================================================
REM  Royal Stay BACKEND (port 8000) that restarts itself.
REM  If the server ever stops, it starts again after 3 seconds.
REM  Every start and stop is written to logs\server-restarts.log.
REM  Close this window to stop the backend for good.
REM ============================================================
title Royal Stay - BACKEND
cd /d "%~dp0"
if not exist ..\logs mkdir ..\logs

:loop
echo [%date% %time%] BACKEND started>> ..\logs\server-restarts.log
.venv\Scripts\python -m uvicorn app.main:app --host 0.0.0.0 --port 8000
echo [%date% %time%] BACKEND stopped (exit code %errorlevel%) - restarting>> ..\logs\server-restarts.log
echo.
echo  The backend stopped (exit code %errorlevel%). Restarting in 3 seconds...
echo  (Close this window if you want to stop it.)
timeout /t 3 /nobreak >nul
goto loop
