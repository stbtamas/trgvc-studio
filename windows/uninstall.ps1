$ErrorActionPreference = 'SilentlyContinue'
$InstallDir = Split-Path -Parent $PSScriptRoot

Write-Host ''
Write-Host 'Uninstalling SIGNAL — TRGVC Audio Visualizer Studio...' -ForegroundColor Yellow

$stopScript = Join-Path $PSScriptRoot 'stop.ps1'
if (Test-Path $stopScript) {
  & powershell -NoProfile -ExecutionPolicy Bypass -File $stopScript | Out-Null
}

$desktopShortcut = Join-Path ([Environment]::GetFolderPath('Desktop')) 'SIGNAL - TRGVC Studio.lnk'
if (Test-Path $desktopShortcut) {
  Remove-Item -Path $desktopShortcut -Force
}

$startMenuDir = Join-Path ([Environment]::GetFolderPath('Programs')) 'SIGNAL - TRGVC Studio'
if (Test-Path $startMenuDir) {
  Remove-Item -Path $startMenuDir -Recurse -Force
}

$uninstallRegPath = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\SIGNAL-TRGVC'
if (Test-Path $uninstallRegPath) {
  Remove-Item -Path $uninstallRegPath -Recurse -Force
}

# Schedule clean directory removal after this script process exits
$tempCleaner = Join-Path $env:TEMP ("signal-clean-" + [Guid]::NewGuid().ToString('N') + ".cmd")
$cleanCmd = "@echo off`r`ntimeout /t 2 /nobreak >nul`r`nrmdir /s /q `"$InstallDir`"`r`ndel /q `"%~f0`"`r`n"
Set-Content -Path $tempCleaner -Value $cleanCmd -Encoding ASCII
Start-Process -FilePath 'cmd.exe' -ArgumentList @('/c', "`"$tempCleaner`"") -WindowStyle Hidden

Write-Host '[OK] SIGNAL shortcuts, registry entry, and application files have been removed.' -ForegroundColor Green
Start-Sleep -Seconds 2
