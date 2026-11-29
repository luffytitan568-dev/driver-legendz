@echo off
title DRIVER LEGENDZ
cd /d "%~dp0"
rem open the browser a moment after the server starts
start "" /min cmd /c "timeout /t 2 >nul & start http://localhost:8080"
where node >nul 2>nul
if %errorlevel%==0 (
  node serve.js
  goto :eof
)
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0serve.ps1"
