param(
  [switch]$BackgroundCheck,
  [switch]$Force,
  [string]$ManifestUrl = '',
  [string]$InstallDir = (Split-Path -Parent $PSScriptRoot)
)

$ErrorActionPreference = 'Stop'

function Read-DotEnvValue {
  param([string]$EnvPath, [string]$Key)
  if (-not (Test-Path $EnvPath)) { return '' }
  $lines = Get-Content -Path $EnvPath -ErrorAction SilentlyContinue
  foreach ($line in $lines) {
    $trimmed = $line.Trim()
    if (-not $trimmed -or $trimmed.StartsWith('#')) { continue }
    $eq = $trimmed.IndexOf('=')
    if ($eq -le 0) { continue }
    $k = $trimmed.Substring(0, $eq).Trim()
    if ($k -eq $Key) {
      return $trimmed.Substring($eq + 1).Trim().Trim('"').Trim("'")
    }
  }
  return ''
}

function Parse-SemverTuple {
  param([string]$Ver)
  $clean = ([string]$Ver).Trim().TrimStart('v', 'V')
  if ($clean -match '^(\d+)\.(\d+)\.(\d+)') {
    return [System.Version]::new([int]$Matches[1], [int]$Matches[2], [int]$Matches[3])
  }
  return [System.Version]::new(0, 0, 0)
}

$envPath = Join-Path $InstallDir '.env'
$autoUpdateSetting = Read-DotEnvValue -EnvPath $envPath -Key 'SIGNAL_AUTO_UPDATE'
if ($BackgroundCheck -and $autoUpdateSetting -eq 'false') {
  exit 0
}

if ([string]::IsNullOrWhiteSpace($ManifestUrl)) {
  $ManifestUrl = $env:SIGNAL_UPDATE_MANIFEST_URL
}
if ([string]::IsNullOrWhiteSpace($ManifestUrl)) {
  $ManifestUrl = Read-DotEnvValue -EnvPath $envPath -Key 'SIGNAL_UPDATE_MANIFEST_URL'
}

if ([string]::IsNullOrWhiteSpace($ManifestUrl)) {
  if (-not $BackgroundCheck) {
    Write-Host '[INFO] No SIGNAL_UPDATE_MANIFEST_URL configured in .env.' -ForegroundColor Yellow
    Write-Host '       Set SIGNAL_UPDATE_MANIFEST_URL="https://<your-host>/api/app/update-manifest" or your GitHub Releases API URL in .env to enable remote Windows auto-updates.' -ForegroundColor Gray
  }
  exit 0
}

$pkgPath = Join-Path $InstallDir 'package.json'
$currentVerStr = '1.0.0'
if (Test-Path $pkgPath) {
  try {
    $pkgJson = Get-Content -Path $pkgPath -Raw | ConvertFrom-Json
    if ($pkgJson.version) { $currentVerStr = [string]$pkgJson.version }
  } catch {}
}

$logsDir = Join-Path $InstallDir 'logs'
New-Item -ItemType Directory -Path $logsDir -Force | Out-Null
$stateFile = Join-Path $logsDir 'update-state.json'

# Rate-limit automatic background checks to at most once every 6 hours unless -Force is set
if ($BackgroundCheck -and -not $Force -and (Test-Path $stateFile)) {
  try {
    $prevState = Get-Content -Path $stateFile -Raw | ConvertFrom-Json
    if ($prevState.checkedAt) {
      $lastCheck = [DateTime]::Parse($prevState.checkedAt)
      if (((Get-Date) - $lastCheck).TotalHours -lt 6) {
        exit 0
      }
    }
  } catch {}
}

try {
  $headers = @{ 'User-Agent' = 'VEXORA-Studio-by-TRGVC-Updater' }
  $manifest = Invoke-RestMethod -Uri $ManifestUrl -Headers $headers -TimeoutSec 12
} catch {
  if (-not $BackgroundCheck) {
    Write-Host "[WARN] Could not reach update server: $_" -ForegroundColor Yellow
  }
  exit 0
}

$remoteVerRaw = $null
$downloadUrl = $null

if ($manifest.version -and $manifest.downloadUrl) {
  $remoteVerRaw = [string]$manifest.version
  $downloadUrl = [string]$manifest.downloadUrl
} elseif ($manifest.tag_name) {
  $remoteVerRaw = [string]$manifest.tag_name
  if ($manifest.assets) {
    $zipAsset = $manifest.assets | Where-Object { $_.name -like '*.zip' } | Select-Object -First 1
    if ($zipAsset -and $zipAsset.browser_download_url) {
      $downloadUrl = [string]$zipAsset.browser_download_url
    }
  }
  if (-not $downloadUrl -and $manifest.zipball_url) {
    $downloadUrl = [string]$manifest.zipball_url
  }
}

if (-not $remoteVerRaw -or -not $downloadUrl) {
  exit 0
}

$currentVer = Parse-SemverTuple -Ver $currentVerStr
$remoteVer = Parse-SemverTuple -Ver $remoteVerRaw
$hasUpdate = $remoteVer -gt $currentVer

$statePayload = @{
  checkedAt = (Get-Date).ToString('o')
  currentVersion = $currentVerStr
  latestVersion = $remoteVer.ToString()
  updateAvailable = $hasUpdate
  downloadUrl = $downloadUrl
} | ConvertTo-Json
Set-Content -Path $stateFile -Value $statePayload -Encoding UTF8

if (-not $hasUpdate) {
  if (-not $BackgroundCheck) {
    Write-Host "[OK] SIGNAL is already up to date (v$currentVerStr)." -ForegroundColor Green
  }
  exit 0
}

Write-Host "[..] Updating SIGNAL v$currentVerStr -> v$($remoteVer.ToString())..." -ForegroundColor Cyan

$workDir = Join-Path $env:TEMP ('signal-update-' + [Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $workDir -Force | Out-Null

try {
  $pkgPath = Join-Path $workDir 'update-package.bin'
  Invoke-WebRequest -Uri $downloadUrl -Headers @{ 'User-Agent' = 'VEXORA-Studio-by-TRGVC-Updater' } -OutFile $pkgPath -TimeoutSec 120

  $extractDir = Join-Path $workDir 'extracted'
  New-Item -ItemType Directory -Path $extractDir -Force | Out-Null
  $extractFull = ([IO.Path]::GetFullPath($extractDir)).TrimEnd('\') + '\'

  Add-Type -AssemblyName System.IO.Compression
  Add-Type -AssemblyName System.IO.Compression.FileSystem
  $fs = [IO.File]::Open($pkgPath, [IO.FileMode]::Open, [IO.FileAccess]::Read, [IO.FileShare]::Read)
  try {
    $zip = New-Object IO.Compression.ZipArchive($fs, [IO.Compression.ZipArchiveMode]::Read)
    try {
      foreach ($entry in $zip.Entries) {
        if (-not $entry.Name) { continue }
        $dst = [IO.Path]::GetFullPath((Join-Path $extractDir ($entry.FullName -replace '/', '\')))
        if (-not $dst.StartsWith($extractFull, [StringComparison]::OrdinalIgnoreCase)) {
          throw 'Blocked unsafe archive path in update package.'
        }
        $dir = Split-Path -Parent $dst
        if ($dir) { [IO.Directory]::CreateDirectory($dir) | Out-Null }
        [IO.Compression.ZipFileExtensions]::ExtractToFile($entry, $dst, $true)
      }
    } finally { $zip.Dispose() }
  } finally { $fs.Dispose() }

  # Support both installer.exe / kit zip (VEXORA-TRGVC-Studio/...) and GitHub zipball root folder
  $payloadRoot = $extractDir
  $topDirs = Get-ChildItem -Path $extractDir -Directory
  if ($topDirs.Count -eq 1 -and -not (Test-Path (Join-Path $extractDir 'package.json'))) {
    $payloadRoot = $topDirs[0].FullName
  }

  if (-not (Test-Path (Join-Path $payloadRoot 'package.json'))) {
    throw 'Downloaded update package does not contain package.json.'
  }

  $stopScript = Join-Path $InstallDir 'windows\stop.ps1'
  if (Test-Path $stopScript) {
    & powershell -NoProfile -ExecutionPolicy Bypass -File $stopScript | Out-Null
  }

  $excludeDirs = @('node_modules', '.git', '.playwright-cli', '.aistudio', 'tmp', 'logs', 'runtime', '.app-window-profile')
  & robocopy $payloadRoot $InstallDir /E /XD $excludeDirs /XF '*.exe' '*.mp4' '.signal-server.pid' '.vexora-server.pid' '.env' /NFL /NDL /NJH /NJS /NC /NS | Out-Null
  if ($LASTEXITCODE -ge 8) {
    throw "Update copy failed with robocopy exit code $LASTEXITCODE."
  }

  Push-Location $InstallDir
  try {
    $portableNode = Join-Path $InstallDir 'runtime\node'
    if (Test-Path -LiteralPath $portableNode) {
      $env:Path = "$portableNode;$env:Path"
    }
    $npmCmd = (Get-Command 'npm.cmd' -ErrorAction SilentlyContinue | Select-Object -First 1).Source
    if (-not $npmCmd) { $npmCmd = 'npm' }
    $prevPref = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try {
      & $npmCmd install --no-audit --no-fund 2>&1 | Out-Null
      if ($LASTEXITCODE -ne 0) {
        throw "npm install failed with exit code $LASTEXITCODE."
      }
      if (-not (Test-Path (Join-Path $InstallDir 'dist\index.html'))) {
        & $npmCmd run build 2>&1 | Out-Null
        if ($LASTEXITCODE -ne 0) {
          throw "Production build failed with exit code $LASTEXITCODE."
        }
      }
    } finally {
      $ErrorActionPreference = $prevPref
    }
  } finally {
    Pop-Location
  }

  foreach ($regKey in @('VEXORA Studio by TRGVC', 'VEXORA-TRGVC', 'SIGNAL-TRGVC')) {
    $uninstallRegPath = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\$regKey"
    if (Test-Path $uninstallRegPath) {
      Set-ItemProperty -Path $uninstallRegPath -Name 'DisplayVersion' -Value ($remoteVer.ToString())
    }
  }

  Write-Host "[OK] Updated VEXORA Studio by TRGVC to v$($remoteVer.ToString())!" -ForegroundColor Green

  if (-not $BackgroundCheck) {
    Write-Host '[..] Relaunching VEXORA Studio by TRGVC...' -ForegroundColor Cyan
    & powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $InstallDir 'windows\launch.ps1')
  }
} finally {
  Remove-Item -Path $workDir -Recurse -Force -ErrorAction SilentlyContinue
}
