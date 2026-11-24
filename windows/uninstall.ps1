$ErrorActionPreference = 'SilentlyContinue'
$InstallDir = Split-Path -Parent $PSScriptRoot

Write-Host ''
Write-Host 'Uninstalling VEXORA Studio by TRGVC...' -ForegroundColor Yellow

$stopScript = Join-Path $PSScriptRoot 'stop.ps1'
if (Test-Path $stopScript) {
  & powershell -NoProfile -ExecutionPolicy Bypass -File $stopScript | Out-Null
}

foreach ($shortcutName in @('VEXORA Studio by TRGVC.lnk', 'VEXORA - TRGVC Studio.lnk', 'SIGNAL - TRGVC Studio.lnk')) {
  $desktopShortcut = Join-Path ([Environment]::GetFolderPath('Desktop')) $shortcutName
  if (Test-Path $desktopShortcut) {
    Remove-Item -Path $desktopShortcut -Force
  }
}

foreach ($menuName in @('VEXORA Studio by TRGVC', 'VEXORA - TRGVC Studio', 'SIGNAL - TRGVC Studio')) {
  $startMenuDir = Join-Path ([Environment]::GetFolderPath('Programs')) $menuName
  if (Test-Path $startMenuDir) {
    Remove-Item -Path $startMenuDir -Recurse -Force
  }
}

foreach ($regKey in @('VEXORA Studio by TRGVC', 'VEXORA-TRGVC', 'SIGNAL-TRGVC')) {
  $uninstallRegPath = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\$regKey"
  if (Test-Path $uninstallRegPath) {
    Remove-Item -Path $uninstallRegPath -Recurse -Force
  }
}

# Schedule clean directory removal after this script process exits
$tempCleaner = Join-Path $env:TEMP ("vexora-clean-" + [Guid]::NewGuid().ToString('N') + ".cmd")
$cleanCmd = "@echo off`r`ntimeout /t 2 /nobreak >nul`r`nrmdir /s /q `"$InstallDir`"`r`ndel /q `"%~f0`"`r`n"
Set-Content -Path $tempCleaner -Value $cleanCmd -Encoding ASCII
Start-Process -FilePath 'cmd.exe' -ArgumentList @('/c', "`"$tempCleaner`"") -WindowStyle Hidden

Write-Host '[OK] VEXORA Studio by TRGVC shortcuts, registry entry, and application files have been removed.' -ForegroundColor Green
Start-Sleep -Seconds 2
