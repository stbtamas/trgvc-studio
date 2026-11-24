$InstallDir = Split-Path -Parent $PSScriptRoot
$PidFile = Join-Path $InstallDir '.signal-server.pid'
$Port = if ($env:PORT) { [int]$env:PORT } else { 3000 }

if (Test-Path $PidFile) {
  $pidText = (Get-Content -Path $PidFile -ErrorAction SilentlyContinue | Select-Object -First 1)
  if ($pidText -match '^\d+$') {
    $targetPid = [int]$pidText
    try {
      & taskkill /PID $targetPid /T /F 2>$null | Out-Null
    } catch {}
  }
  Remove-Item -Path $PidFile -Force -ErrorAction SilentlyContinue
}

try {
  $conns = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
  foreach ($c in $conns) {
    if ($c.OwningProcess -gt 0) {
      & taskkill /PID $c.OwningProcess /T /F 2>$null | Out-Null
    }
  }
} catch {}

try {
  $netstatLines = & netstat.exe -ano -p tcp 2>$null
  foreach ($nl in $netstatLines) {
    if ($nl -match "[:\.]$Port\s+.*LISTENING\s+(\d+)\s*$") {
      $listenPid = [int]$Matches[1]
      if ($listenPid -gt 0) {
        & taskkill /PID $listenPid /T /F 2>$null | Out-Null
      }
    }
  }
} catch {}

try {
  $nodeProcs = Get-CimInstance Win32_Process -Filter "Name = 'node.exe'" -ErrorAction SilentlyContinue
  foreach ($p in $nodeProcs) {
    $cmd = [string]$p.CommandLine
    if ($cmd -match 'server\.ts' -and ($cmd -match 'VEXORA Studio by TRGVC|VEXORA-TRGVC|SIGNAL-TRGVC' -or $cmd -match [Regex]::Escape($InstallDir))) {
      & taskkill /PID $p.ProcessId /T /F 2>$null | Out-Null
    }
  }
} catch {}

$deadline = (Get-Date).AddSeconds(4)
while ((Get-Date) -lt $deadline) {
  $stillUp = $false
  try {
    $res = Invoke-WebRequest -Uri "http://localhost:$Port/api/health" -UseBasicParsing -TimeoutSec 1 -ErrorAction Stop
    if ($res.StatusCode -eq 200) { $stillUp = $true }
  } catch {}
  if (-not $stillUp) { break }
  Start-Sleep -Milliseconds 200
}

Write-Host '[OK] VEXORA background server stopped.' -ForegroundColor Green
