@echo off
REM ============================================================
REM  Royal Stay - FAST mode for demos and daily use.
REM  Builds the optimised website, then starts the BACKEND (8000)
REM  and the WEBSITE (4173). Use start-royal-stay.bat while editing code.
REM  Run start-royal-stay.bat once first on a new computer (installs packages).
REM ============================================================
cd /d "%~dp0"

if not exist backend\.venv goto notinstalled
if not exist frontend\node_modules goto notinstalled

echo Building the website...
pushd frontend
call npm run build
if errorlevel 1 (popd & echo Build failed. & pause & exit /b 1)
popd

start "Royal Stay - BACKEND" cmd /k "cd /d %~dp0backend && .venv\Scripts\python -m uvicorn app.main:app --host 0.0.0.0 --port 8000"
start "Royal Stay - WEBSITE" cmd /k "cd /d %~dp0frontend && npm run preview -- --host --port 4173"

echo.
echo  Website:   http://localhost:4173
echo  Phone / tablet / TV on the same Wi-Fi:  http://YOUR-IP:4173   (run ipconfig to find YOUR-IP)
pause
exit /b 0

:notinstalled
echo Please run start-royal-stay.bat once first to install everything.
pause
