@echo off
REM ============================================================
REM  Royal Stay WEBSITE (port 5173) that restarts itself.
REM  If it ever stops, it starts again after 3 seconds.
REM  Every start and stop is written to logs\server-restarts.log.
REM  Close this window to stop the website for good.
REM ============================================================
title Royal Stay - FRONTEND
cd /d "%~dp0"
if not exist ..\logs mkdir ..\logs

:loop
echo [%date% %time%] WEBSITE started>> ..\logs\server-restarts.log
call npm run dev
echo [%date% %time%] WEBSITE stopped (exit code %errorlevel%) - restarting>> ..\logs\server-restarts.log
echo.
echo  The website stopped (exit code %errorlevel%). Restarting in 3 seconds...
echo  (Close this window if you want to stop it.)
timeout /t 3 /nobreak >nul
goto loop
