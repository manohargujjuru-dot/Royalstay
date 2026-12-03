@echo off
REM ============================================================
REM  Royal Stay website - CONNECTED MODE
REM  Uses the real backend + database running on the main PC.
REM ============================================================
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js is not installed. Download the LTS version from https://nodejs.org and run this again. & pause & exit /b)
if not exist node_modules (
  echo Installing website packages for the first time - this takes 1-2 minutes...
  call npm install
)
set /p SERVER_IP=Enter the IP address of the main PC running the backend (example 192.168.1.61): 
set BACKEND_URL=http://%SERVER_IP%:8000
echo Connecting to backend at %BACKEND_URL% ...
call npm run dev
