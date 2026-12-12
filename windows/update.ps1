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
$autoUpdateSetting = Read-DotEnvValue -EnvPath $envPath -Key 'TRGVC_AUTO_UPDATE'
if ($BackgroundCheck -and $autoUpdateSetting -eq 'false') {
  exit 0
}

if ([string]::IsNullOrWhiteSpace($ManifestUrl)) {
  $ManifestUrl = $env:TRGVC_UPDATE_MANIFEST_URL
}
if ([string]::IsNullOrWhiteSpace($ManifestUrl)) {
  $ManifestUrl = Read-DotEnvValue -EnvPath $envPath -Key 'TRGVC_UPDATE_MANIFEST_URL'
}

if ([string]::IsNullOrWhiteSpace($ManifestUrl)) {
  if (-not $BackgroundCheck) {
    Write-Host '[INFO] No TRGVC_UPDATE_MANIFEST_URL configured in .env.' -ForegroundColor Yellow
    Write-Host '       Set TRGVC_UPDATE_MANIFEST_URL="https://<your-host>/api/app/update-manifest" or your GitHub Releases API URL in .env to enable remote Windows auto-updates.' -ForegroundColor Gray
  }
  exit 0
}

$pkgPath = Join-Path $InstallDir 'resources\app\package.json'
if (-not (Test-Path $pkgPath)) {
  $pkgPath = Join-Path $InstallDir 'package.json'
}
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
  $headers = @{ 'User-Agent' = 'TRGVC-Studio-Updater' }
  $manifest = Invoke-RestMethod -Uri $ManifestUrl -Headers $headers -TimeoutSec 12
} catch {
  if (-not $BackgroundCheck) {
    Write-Host "[WARN] Could not reach update server: $_" -ForegroundColor Yellow
  }
  exit 0
}

$remoteVerRaw = $null
$downloadUrl = $null

$isNsisInstaller = $false

if ($manifest.version -and ($manifest.installerUrl -or $manifest.downloadUrl)) {
  $remoteVerRaw = [string]$manifest.version
  $downloadUrl = if ($manifest.installerUrl) { [string]$manifest.installerUrl } else { [string]$manifest.downloadUrl }
  if ($downloadUrl -match '\.exe(\?|$)') {
    $isNsisInstaller = $true
  }
} elseif ($manifest.tag_name) {
  $remoteVerRaw = [string]$manifest.tag_name
  if ($manifest.assets) {
    $exeAsset = $manifest.assets | Where-Object { $_.name -like '*.exe' } | Select-Object -First 1
    if ($exeAsset -and $exeAsset.browser_download_url) {
      $downloadUrl = [string]$exeAsset.browser_download_url
      $isNsisInstaller = $true
    } else {
      $zipAsset = $manifest.assets | Where-Object { $_.name -like '*.zip' } | Select-Object -First 1
      if ($zipAsset -and $zipAsset.browser_download_url) {
        $downloadUrl = [string]$zipAsset.browser_download_url
      }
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
    Write-Host "[OK] TRGVC Studio is already up to date (v$currentVerStr)." -ForegroundColor Green
  }
  exit 0
}

Write-Host "[..] Updating TRGVC Studio v$currentVerStr -> v$($remoteVer.ToString())..." -ForegroundColor Cyan

$workDir = Join-Path $env:TEMP ('trgvc-update-' + [Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $workDir -Force | Out-Null

$keepWorkDirForInstaller = $false

try {
  $pkgPath = Join-Path $workDir (if ($isNsisInstaller) { 'setup.exe' } else { 'update-package.bin' })
  Invoke-WebRequest -Uri $downloadUrl -Headers @{ 'User-Agent' = 'TRGVC-Studio-Updater' } -OutFile $pkgPath -TimeoutSec 180

  # Fast silent in-place NSIS upgrade: preserves login profile, settings, .env, and Desktop/Taskbar icon placement
  if ($isNsisInstaller) {
    Write-Host "[..] Applying seamless in-place update v$($remoteVer.ToString()) (keeping profile, login & icon)..." -ForegroundColor Cyan
    $cleanInstallDir = $InstallDir.TrimEnd('\')
    $nsisArgs = @('/S', '--updated', '--force-run', "/D=$cleanInstallDir")
    Start-Process -FilePath $pkgPath -ArgumentList $nsisArgs -WorkingDirectory $workDir
    $keepWorkDirForInstaller = $true
    exit 0
  }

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

  # Support both installer.exe / kit zip (TRGVC Studio/...) and GitHub zipball root folder
  $payloadRoot = $extractDir
  $topDirs = Get-ChildItem -Path $extractDir -Directory
  if ($topDirs.Count -eq 1 -and -not (Test-Path (Join-Path $extractDir 'package.json'))) {
    $payloadRoot = $topDirs[0].FullName
  }

  if (-not (Test-Path (Join-Path $payloadRoot 'package.json'))) {
    throw 'Downloaded update package does not contain package.json.'
  }

  $stopScript = Join-Path $InstallDir 'windows\stop.ps1'
  if (Test-Path -LiteralPath $stopScript) {
    & powershell -NoProfile -ExecutionPolicy Bypass -File $stopScript | Out-Null
  }

  $resourcesAppDir = Join-Path $InstallDir 'resources\app'
  New-Item -ItemType Directory -Path $resourcesAppDir -Force | Out-Null

  # Copy packaged native app payload into resources\app (zero npm install needed when pre-built!)
  foreach ($subDir in @('dist', 'dist-desktop', 'electron', 'public')) {
    $srcSub = Join-Path $payloadRoot $subDir
    $dstSub = Join-Path $resourcesAppDir $subDir
    if (Test-Path -LiteralPath $srcSub) {
      & robocopy $srcSub $dstSub /MIR /NFL /NDL /NJH /NJS /NC /NS | Out-Null
      if ($LASTEXITCODE -ge 8) {
        throw "Update copy of $subDir failed with robocopy exit code $LASTEXITCODE."
      }
    }
  }
  foreach ($appFile in @('firebase-applet-config.json', '.env.example', 'metadata.json')) {
    $srcFile = Join-Path $payloadRoot $appFile
    if (Test-Path -LiteralPath $srcFile) {
      Copy-Item -LiteralPath $srcFile -Destination (Join-Path $resourcesAppDir $appFile) -Force
    }
  }
  $dstWindowsDir = Join-Path $InstallDir 'windows'
  if (Test-Path -LiteralPath (Join-Path $payloadRoot 'windows')) {
    & robocopy (Join-Path $payloadRoot 'windows') $dstWindowsDir /E /NFL /NDL /NJH /NJS /NC /NS | Out-Null
    if ($LASTEXITCODE -ge 8) {
      throw "Update copy of windows scripts failed with robocopy exit code $LASTEXITCODE."
    }
  }

  # Refresh packaged resources\app\package.json version & Electron main entry
  $desktopPkgJson = @{
    name        = 'trgvc-studio'
    productName = 'TRGVC Studio'
    version     = ($remoteVer.ToString())
    private     = $true
    main        = 'electron/main.cjs'
  } | ConvertTo-Json -Depth 4
  $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
  [System.IO.File]::WriteAllText((Join-Path $resourcesAppDir 'package.json'), $desktopPkgJson, $utf8NoBom)

  # Fallback build only if a raw unbuilt source update package was provided
  if ((-not (Test-Path -LiteralPath (Join-Path $resourcesAppDir 'dist\index.html'))) -or (-not (Test-Path -LiteralPath (Join-Path $resourcesAppDir 'dist-desktop\server.cjs')))) {
    Push-Location $payloadRoot
    try {
      $npmCmd = (Get-Command 'npm.cmd' -ErrorAction SilentlyContinue | Select-Object -First 1).Source
      if ($npmCmd) {
        $prevPref = $ErrorActionPreference
        $ErrorActionPreference = 'Continue'
        try {
          & $npmCmd run build 2>&1 | Out-Null
          if ($LASTEXITCODE -ne 0) {
            throw "Production build failed with exit code $LASTEXITCODE."
          }
        } finally {
          $ErrorActionPreference = $prevPref
        }
      }
    } finally {
      Pop-Location
    }
  }

  foreach ($regKey in @('TRGVC Studio', 'TRGVC-Studio')) {
    $uninstallRegPath = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\$regKey"
    if (Test-Path $uninstallRegPath) {
      Set-ItemProperty -Path $uninstallRegPath -Name 'DisplayVersion' -Value ($remoteVer.ToString())
    }
  }

  Write-Host "[OK] Updated TRGVC Studio to v$($remoteVer.ToString())!" -ForegroundColor Green

  if (-not $BackgroundCheck) {
    Write-Host '[..] Relaunching native TRGVC Studio...' -ForegroundColor Cyan
    & powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $InstallDir 'windows\launch.ps1')
  }
} finally {
  if (-not $keepWorkDirForInstaller) {
    Remove-Item -Path $workDir -Recurse -Force -ErrorAction SilentlyContinue
  }
}
