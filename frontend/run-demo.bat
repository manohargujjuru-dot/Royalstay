@echo off
REM ============================================================
REM  Royal Stay website - DEMO MODE (works on any laptop, no server needed)
REM  Uses built-in sample data. Open http://localhost:5173 after it starts.
REM ============================================================
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js is not installed. Download the LTS version from https://nodejs.org and run this again. & pause & exit /b)
if not exist node_modules (
  echo Installing website packages for the first time - this takes 1-2 minutes...
  call npm install
)
call npm run dev:mock
