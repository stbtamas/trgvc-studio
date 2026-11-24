@echo off
setlocal
title VEXORA Studio by TRGVC — Windows Setup
echo Starting VEXORA Studio by TRGVC Windows Installer...
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0windows\install.ps1" %*
set "EXIT_CODE=%ERRORLEVEL%"
if not "%EXIT_CODE%"=="0" (
  echo.
  echo [ERROR] Setup exited with code %EXIT_CODE%. Review the message above.
  pause
  exit /b %EXIT_CODE%
)
exit /b 0
