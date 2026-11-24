$ErrorActionPreference = 'Stop'
$InstallDir = Split-Path -Parent $PSScriptRoot
$Port = if ($env:PORT) { $env:PORT } else { '3000' }
$AppUrl = "http://localhost:$Port"
$HealthUrl = "$AppUrl/api/health"
$PidFile = Join-Path $InstallDir '.signal-server.pid'
$LogsDir = Join-Path $InstallDir 'logs'
New-Item -ItemType Directory -Path $LogsDir -Force | Out-Null

function Get-ExpectedInstanceTag {
  $pkgVersion = '2.0.0'
  $pkgPath = Join-Path $InstallDir 'package.json'
  if (Test-Path -LiteralPath $pkgPath) {
    try {
      $pkgObj = Get-Content -LiteralPath $pkgPath -Raw | ConvertFrom-Json
      if ($pkgObj.version) { $pkgVersion = [string]$pkgObj.version }
    } catch {}
  }
  $resolvedDir = ([System.IO.Path]::GetFullPath($InstallDir)).TrimEnd('\').ToLowerInvariant()
  $payload = "$resolvedDir|$pkgVersion"
  $sha = [System.Security.Cryptography.SHA256]::Create()
  try {
    $bytes = [System.Text.Encoding]::UTF8.GetBytes($payload)
    $hash = $sha.ComputeHash($bytes)
    return (([System.BitConverter]::ToString($hash)).Replace('-', '').ToLowerInvariant()).Substring(0, 12)
  } finally {
    $sha.Dispose()
  }
}

$ExpectedInstanceTag = Get-ExpectedInstanceTag

function Test-ServerHealthy {
  param(
    [string]$Url,
    [string]$RequiredTag = ''
  )
  try {
    $res = Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec 2
    if ($res.StatusCode -ne 200) { return $false }
    if ([string]::IsNullOrWhiteSpace($RequiredTag)) { return $true }
    $json = $res.Content | ConvertFrom-Json
    return ($json -and $json.instanceTag -eq $RequiredTag)
  } catch {
    return $false
  }
}

if (-not (Test-ServerHealthy -Url $HealthUrl -RequiredTag $ExpectedInstanceTag)) {
  # If an older/different VEXORA or SIGNAL server is already occupying the port, stop it first
  if (Test-ServerHealthy -Url $HealthUrl) {
    $stopScript = Join-Path $PSScriptRoot 'stop.ps1'
    if (Test-Path -LiteralPath $stopScript) {
      try { & powershell.exe -NoProfile -ExecutionPolicy Bypass -File $stopScript | Out-Null } catch {}
    }
  }
  Push-Location $InstallDir
  try {
    # Ensure bundled portable runtimes (Node.js & FFmpeg) and WinGet tools are on PATH
    $machinePath = [Environment]::GetEnvironmentVariable('Path', 'Machine')
    $userPath = [Environment]::GetEnvironmentVariable('Path', 'User')
    $portableNode = Join-Path $InstallDir 'runtime\node'
    $portableFfmpegBin = Join-Path $InstallDir 'runtime\ffmpeg\bin'
    $winGetLinks = Join-Path $env:LOCALAPPDATA 'Microsoft\WinGet\Links'
    $prefixPaths = @($portableNode, $portableFfmpegBin, $winGetLinks) | Where-Object { Test-Path -LiteralPath $_ }
    $prefixStr = ($prefixPaths -join ';')
    $env:Path = "$prefixStr;$machinePath;$userPath;$env:Path"

    # Hydrate GEMINI_API_KEY from Windows User/Machine env vars if user configured it via System Settings
    if ([string]::IsNullOrWhiteSpace($env:GEMINI_API_KEY)) {
      $userGeminiKey = [Environment]::GetEnvironmentVariable('GEMINI_API_KEY', 'User')
      $machineGeminiKey = [Environment]::GetEnvironmentVariable('GEMINI_API_KEY', 'Machine')
      if (-not [string]::IsNullOrWhiteSpace($userGeminiKey)) {
        $env:GEMINI_API_KEY = $userGeminiKey
      } elseif (-not [string]::IsNullOrWhiteSpace($machineGeminiKey)) {
        $env:GEMINI_API_KEY = $machineGeminiKey
      }
    }

    $hasDist = Test-Path (Join-Path $InstallDir 'dist\index.html')
    if ($hasDist) {
      $env:NODE_ENV = 'production'
    }

    $tsxBin = Join-Path $InstallDir 'node_modules\.bin\tsx.cmd'
    $outLog = Join-Path $LogsDir 'server-out.log'
    $errLog = Join-Path $LogsDir 'server-err.log'

    if (Test-Path $tsxBin) {
      $proc = Start-Process -FilePath $tsxBin -ArgumentList @('server.ts') -WorkingDirectory $InstallDir -WindowStyle Hidden -RedirectStandardOutput $outLog -RedirectStandardError $errLog -PassThru
    } else {
      $proc = Start-Process -FilePath 'npx.cmd' -ArgumentList @('tsx', 'server.ts') -WorkingDirectory $InstallDir -WindowStyle Hidden -RedirectStandardOutput $outLog -RedirectStandardError $errLog -PassThru
    }

    Set-Content -Path $PidFile -Value $proc.Id -Encoding ASCII

    $deadline = (Get-Date).AddSeconds(25)
    $ready = $false
    while ((Get-Date) -lt $deadline) {
      if (Test-ServerHealthy -Url $HealthUrl) {
        $ready = $true
        break
      }
      Start-Sleep -Milliseconds 350
    }

    if (-not $ready) {
      Start-Process $AppUrl
      exit 0
    }
  } finally {
    Pop-Location
  }
}

# Prefer standalone desktop app window mode via Microsoft Edge or Google Chrome
$edgeCandidates = @(
  "$env:ProgramFiles(x86)\Microsoft\Edge\Application\msedge.exe",
  "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe"
)
$chromeCandidates = @(
  "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
  "$env:ProgramFiles(x86)\Google\Chrome\Application\chrome.exe",
  "$env:LocalAppData\Google\Chrome\Application\chrome.exe"
)

$appBrowser = ($edgeCandidates + $chromeCandidates) | Where-Object { Test-Path $_ } | Select-Object -First 1

if ($appBrowser) {
  $profileDir = Join-Path $InstallDir '.app-window-profile'
  Start-Process -FilePath $appBrowser -ArgumentList @(
    "--app=$AppUrl",
    "--user-data-dir=`"$profileDir`"",
    "--enable-gpu-rasterization",
    "--enable-zero-copy",
    "--ignore-gpu-blocklist",
    "--enable-accelerated-2d-canvas",
    "--enable-features=PlatformHEVCEncoderSupport,MediaFoundationD3D11VideoCapture"
  )
} else {
  Start-Process $AppUrl
}

# Trigger non-blocking background auto-update check (rate-limited inside update.ps1)
$updateScript = Join-Path $PSScriptRoot 'update.ps1'
if (Test-Path $updateScript) {
  try {
    Start-Process -FilePath 'powershell.exe' -ArgumentList @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', "`"$updateScript`"", '-BackgroundCheck') -WorkingDirectory $InstallDir -WindowStyle Hidden | Out-Null
  } catch {}
}
