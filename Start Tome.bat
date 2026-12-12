@echo off
title Tome
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo   Tome needs Node.js, which is free. Opening nodejs.org:
  echo   download the LTS version, install it, then double-click "Start Tome" again.
  echo.
  start "" https://nodejs.org/
  pause
  exit /b 1
)
node scripts\start.mjs
if errorlevel 1 pause
