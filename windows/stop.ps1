$InstallDir = Split-Path -Parent $PSScriptRoot
$PidFile = Join-Path $InstallDir '.trgvc-server.pid'
$Port = if ($env:PORT) { [int]$env:PORT } else { 3000 }

# 1. Gracefully terminate any running native TRGVC Studio.exe processes
try {
  $nativeProcs = Get-CimInstance Win32_Process -Filter "Name = 'TRGVC Studio.exe'" -ErrorAction SilentlyContinue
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
    if (($cmd -match 'server\.ts|dist-desktop\\server\.cjs') -and ($cmd -match 'TRGVC Studio|TRGVC-Studio' -or $cmd -match [Regex]::Escape($InstallDir))) {
      & taskkill /PID $p.ProcessId /T /F 2>$null | Out-Null
    }
  }
} catch {}

$deadline = (Get-Date).AddSeconds(4)
while ((Get-Date) -lt $deadline) {
  $stillRunning = Get-Process -Name 'TRGVC Studio' -ErrorAction SilentlyContinue
  if (-not $stillRunning) { break }
  Start-Sleep -Milliseconds 200
}

Write-Host '[OK] TRGVC Studio stopped.' -ForegroundColor Green
