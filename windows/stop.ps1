$InstallDir = Split-Path -Parent $PSScriptRoot
$PidFile = Join-Path $InstallDir '.signal-server.pid'
$Port = if ($env:PORT) { [int]$env:PORT } else { 3000 }

# 1. Gracefully terminate any running native VEXORA Studio by TRGVC.exe processes
try {
  $nativeProcs = Get-CimInstance Win32_Process -Filter "Name = 'VEXORA Studio by TRGVC.exe'" -ErrorAction SilentlyContinue
  foreach ($p in $nativeProcs) {
    if ($p.ProcessId -gt 0) {
      & taskkill /PID $p.ProcessId /T /F 2>$null | Out-Null
    }
  }
} catch {}

# 2. Clean up any legacy PID file or previous standalone server process
if (Test-Path -LiteralPath $PidFile) {
  $pidText = (Get-Content -LiteralPath $PidFile -ErrorAction SilentlyContinue | Select-Object -First 1)
  if ($pidText -match '^\d+$') {
    $targetPid = [int]$pidText
    try {
      & taskkill /PID $targetPid /T /F 2>$null | Out-Null
    } catch {}
  }
  Remove-Item -LiteralPath $PidFile -Force -ErrorAction SilentlyContinue
}

try {
  $nodeProcs = Get-CimInstance Win32_Process -Filter "Name = 'node.exe'" -ErrorAction SilentlyContinue
  foreach ($p in $nodeProcs) {
    $cmd = [string]$p.CommandLine
    if (($cmd -match 'server\.ts|dist-desktop\\server\.cjs') -and ($cmd -match 'VEXORA Studio by TRGVC|VEXORA-TRGVC|SIGNAL-TRGVC' -or $cmd -match [Regex]::Escape($InstallDir))) {
      & taskkill /PID $p.ProcessId /T /F 2>$null | Out-Null
    }
  }
} catch {}

$deadline = (Get-Date).AddSeconds(4)
while ((Get-Date) -lt $deadline) {
  $stillRunning = Get-Process -Name 'VEXORA Studio by TRGVC' -ErrorAction SilentlyContinue
  if (-not $stillRunning) { break }
  Start-Sleep -Milliseconds 200
}

Write-Host '[OK] VEXORA Studio by TRGVC stopped.' -ForegroundColor Green
