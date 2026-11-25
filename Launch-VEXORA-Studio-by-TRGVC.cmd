@echo off
setlocal
if exist "%~dp0VEXORA Studio by TRGVC.exe" (
  start "" "%~dp0VEXORA Studio by TRGVC.exe"
  exit /b 0
)
wscript.exe "%~dp0windows\launch-silent.vbs"
exit /b 0
