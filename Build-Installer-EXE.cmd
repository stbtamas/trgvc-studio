@echo off
setlocal
title VEXORA Studio by TRGVC — .EXE Installer Builder
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0windows\build-exe.ps1"
set "EXIT_CODE=%ERRORLEVEL%"
if not "%EXIT_CODE%"=="0" (
  echo.
  echo [ERROR] EXE build failed with code %EXIT_CODE%.
  pause
  exit /b %EXIT_CODE%
)
pause
exit /b 0
