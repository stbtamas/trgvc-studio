@echo off
setlocal
if exist "%~dp0TRGVC Studio.exe" (
  start "" "%~dp0TRGVC Studio.exe"
  exit /b 0
)
wscript.exe "%~dp0windows\launch-silent.vbs"
exit /b 0
