$ErrorActionPreference = 'Stop'
$InstallDir = Split-Path -Parent $PSScriptRoot
$NativeExePath = Join-Path $InstallDir 'VEXORA Studio by TRGVC.exe'

if (-not (Test-Path -LiteralPath $NativeExePath)) {
  throw "Native desktop executable not found at $NativeExePath. Please run setup.exe to install VEXORA Studio by TRGVC."
}

# Hydrate GEMINI_API_KEY from Windows User/Machine env vars if configured in System Settings
if ([string]::IsNullOrWhiteSpace($env:GEMINI_API_KEY)) {
  $userGeminiKey = [Environment]::GetEnvironmentVariable('GEMINI_API_KEY', 'User')
  $machineGeminiKey = [Environment]::GetEnvironmentVariable('GEMINI_API_KEY', 'Machine')
  if (-not [string]::IsNullOrWhiteSpace($userGeminiKey)) {
    $env:GEMINI_API_KEY = $userGeminiKey
  } elseif (-not [string]::IsNullOrWhiteSpace($machineGeminiKey)) {
    $env:GEMINI_API_KEY = $machineGeminiKey
  }
}

# Launch the genuine native Windows desktop executable (no Edge/Chrome browser!)
Start-Process -FilePath $NativeExePath -WorkingDirectory $InstallDir

# Trigger non-blocking background auto-update check (rate-limited inside update.ps1)
$updateScript = Join-Path $PSScriptRoot 'update.ps1'
if (Test-Path -LiteralPath $updateScript) {
  try {
    Start-Process -FilePath 'powershell.exe' -ArgumentList @(
      '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', "`"$updateScript`"", '-BackgroundCheck'
    ) -WorkingDirectory $InstallDir -WindowStyle Hidden | Out-Null
  } catch {}
}
