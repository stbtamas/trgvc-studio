param(
  [switch]$Unattended,
  [string]$InstallDir = (Join-Path $env:LOCALAPPDATA 'Programs\VEXORA-TRGVC')
)

$ErrorActionPreference = 'Stop'
$SourceRoot = Split-Path -Parent $PSScriptRoot

Write-Host ''
Write-Host '============================================================' -ForegroundColor Cyan
Write-Host '  VEXORA by TRGVC — Audio Visualizer & Lyric Video Studio' -ForegroundColor White
Write-Host '  Windows One-Click Installer' -ForegroundColor Cyan
Write-Host '============================================================' -ForegroundColor Cyan
Write-Host ''

function Refresh-SessionPath {
  $machinePath = [Environment]::GetEnvironmentVariable('Path', 'Machine')
  $userPath = [Environment]::GetEnvironmentVariable('Path', 'User')
  $env:Path = "$machinePath;$userPath"
}

function Ensure-WingetPackage {
  param(
    [string]$CommandName,
    [string]$WingetId,
    [string]$DisplayName
  )

  Refresh-SessionPath
  if (Get-Command $CommandName -ErrorAction SilentlyContinue) {
    Write-Host "[OK] $DisplayName is already installed." -ForegroundColor Green
    return
  }

  Write-Host "[..] $DisplayName not found. Installing via winget ($WingetId)..." -ForegroundColor Yellow
  if (-not (Get-Command 'winget' -ErrorAction SilentlyContinue)) {
    throw "$DisplayName is missing and Windows Package Manager (winget) is unavailable. Please install $DisplayName manually and re-run this installer."
  }

  & winget install --id $WingetId -e --accept-package-agreements --accept-source-agreements
  if ($LASTEXITCODE -ne 0) {
    throw "Failed to install $DisplayName via winget (exit code $LASTEXITCODE)."
  }

  Refresh-SessionPath
  if (-not (Get-Command $CommandName -ErrorAction SilentlyContinue)) {
    throw "$DisplayName was installed, but '$CommandName' is not yet visible in PATH. Close this window and double-click install.exe once more."
  }
  Write-Host "[OK] $DisplayName installed successfully." -ForegroundColor Green
}

function Convert-PngToIco {
  param(
    [string]$PngPath,
    [string]$IcoPath
  )

  if (-not (Test-Path $PngPath)) {
    return $false
  }

  try {
    Add-Type -AssemblyName System.Drawing
    $srcImg = [System.Drawing.Image]::FromFile($PngPath)
    $bmp = New-Object System.Drawing.Bitmap(256, 256)
    $gfx = [System.Drawing.Graphics]::FromImage($bmp)
    $gfx.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $gfx.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
    $gfx.DrawImage($srcImg, 0, 0, 256, 256)
    $gfx.Dispose()
    $srcImg.Dispose()

    $pngStream = New-Object System.IO.MemoryStream
    $bmp.Save($pngStream, [System.Drawing.Imaging.ImageFormat]::Png)
    $bmp.Dispose()
    $pngBytes = $pngStream.ToArray()
    $pngStream.Dispose()

    # Standard 256x256 PNG-embedded ICO header (22 bytes) + PNG payload
    $fs = [System.IO.File]::Open($IcoPath, [System.IO.FileMode]::Create)
    $bw = New-Object System.IO.BinaryWriter($fs)
    $bw.Write([UInt16]0) # reserved
    $bw.Write([UInt16]1) # type: 1 = icon
    $bw.Write([UInt16]1) # image count
    $bw.Write([Byte]0)   # width: 0 means 256
    $bw.Write([Byte]0)   # height: 0 means 256
    $bw.Write([Byte]0)   # color count
    $bw.Write([Byte]0)   # reserved
    $bw.Write([UInt16]1) # color planes
    $bw.Write([UInt16]32) # bits per pixel
    $bw.Write([UInt32]$pngBytes.Length)
    $bw.Write([UInt32]22) # offset of image data
    $bw.Write($pngBytes)
    $bw.Close()
    $fs.Close()
    return $true
  } catch {
    Write-Warning "Could not generate .ico icon: $_"
    return $false
  }
}

# 1. Prerequisites
Ensure-WingetPackage -CommandName 'node' -WingetId 'OpenJS.NodeJS.LTS' -DisplayName 'Node.js LTS'
$nodeVerRaw = (& node -v).Trim().TrimStart('v')
$nodeMajor = [int]($nodeVerRaw.Split('.')[0])
if ($nodeMajor -lt 20) {
  Write-Host "[..] Updating Node.js ($nodeVerRaw) to LTS..." -ForegroundColor Yellow
  & winget install --id OpenJS.NodeJS.LTS -e --accept-package-agreements --accept-source-agreements
  Refresh-SessionPath
}

Ensure-WingetPackage -CommandName 'ffmpeg' -WingetId 'Gyan.FFmpeg' -DisplayName 'FFmpeg (H.265 / GPU Export)'

# 2. Stop any previously running VEXORA server before updating files
$stopScript = Join-Path $InstallDir 'windows\stop.ps1'
if (Test-Path $stopScript) {
  Write-Host '[..] Stopping existing VEXORA background server...' -ForegroundColor Yellow
  & powershell -NoProfile -ExecutionPolicy Bypass -File $stopScript | Out-Null
}

# 3. Copy application files to install directory
Write-Host "[..] Installing VEXORA by TRGVC to: $InstallDir" -ForegroundColor Cyan
New-Item -ItemType Directory -Path $InstallDir -Force | Out-Null

$preservedEnv = $null
$existingEnvPath = Join-Path $InstallDir '.env'
if (Test-Path $existingEnvPath) {
  $preservedEnv = Get-Content -Path $existingEnvPath -Raw -Encoding UTF8
}

$excludeDirs = @('node_modules', '.git', '.playwright-cli', '.aistudio', 'tmp')
$srcNormalized = [System.IO.Path]::GetFullPath($SourceRoot).TrimEnd('\')
$dstNormalized = [System.IO.Path]::GetFullPath($InstallDir).TrimEnd('\')

if ($srcNormalized -ne $dstNormalized) {
  & robocopy $srcNormalized $dstNormalized /E /XD $excludeDirs /XF '*.exe' '*.mp4' '.signal-server.pid' '.vexora-server.pid' '.env' /NFL /NDL /NJH /NJS /NC /NS | Out-Null
  if ($LASTEXITCODE -ge 8) {
    throw "File copy failed with robocopy exit code $LASTEXITCODE."
  }
}

if ($preservedEnv -and -not (Test-Path $existingEnvPath)) {
  Set-Content -Path $existingEnvPath -Value $preservedEnv -Encoding UTF8
}

# 4. Install Node dependencies & build production bundle
Push-Location $InstallDir
try {
  Write-Host '[..] Installing Node packages (this may take 1-2 minutes)...' -ForegroundColor Cyan
  $npmCmd = (Get-Command 'npm.cmd' -ErrorAction SilentlyContinue | Select-Object -First 1).Source
  if (-not $npmCmd) { $npmCmd = 'npm' }

  & $npmCmd install --no-audit --no-fund
  if ($LASTEXITCODE -ne 0) {
    Write-Host '[..] Standard npm install hit an issue. Retrying with --legacy-peer-deps...' -ForegroundColor Yellow
    if (Test-Path 'node_modules') {
      Remove-Item -Recurse -Force 'node_modules' -ErrorAction SilentlyContinue
    }
    & $npmCmd install --no-audit --no-fund --legacy-peer-deps
    if ($LASTEXITCODE -ne 0) {
      throw "npm install failed with exit code $LASTEXITCODE."
    }
  }
  Write-Host '[OK] Dependencies installed.' -ForegroundColor Green

  if (-not (Test-Path (Join-Path $InstallDir 'dist\index.html'))) {
    Write-Host '[..] Building optimized production studio bundle...' -ForegroundColor Cyan
    & $npmCmd run build
    if ($LASTEXITCODE -ne 0) {
      throw "Production build failed with exit code $LASTEXITCODE."
    }
  } else {
    Write-Host '[OK] Pre-built production bundle verified.' -ForegroundColor Green
  }

  # 5. Configure .env (optional Gemini API key for AI Auto-Lyrics)
  $targetEnv = Join-Path $InstallDir '.env'
  if (-not (Test-Path $targetEnv)) {
    $exampleEnv = Join-Path $InstallDir '.env.example'
    if (Test-Path $exampleEnv) {
      Copy-Item $exampleEnv $targetEnv -Force
    } else {
      Set-Content -Path $targetEnv -Value 'GEMINI_API_KEY=""' -Encoding UTF8
    }

    if (-not $Unattended) {
      try {
        Add-Type -AssemblyName Microsoft.VisualBasic
        $apiKey = [Microsoft.VisualBasic.Interaction]::InputBox(
          "Optional: Paste your Google Gemini API key for AI Auto-Lyrics (from aistudio.google.com/apikey).`n`nLeave blank and click OK/Cancel to use all visualizer & MP4 export features offline.",
          'VEXORA by TRGVC Setup (Optional Gemini API Key)',
          ''
        )
        if (-not [string]::IsNullOrWhiteSpace($apiKey)) {
          $escaped = $apiKey.Trim().Replace('"', '')
          Set-Content -Path $targetEnv -Value "GEMINI_API_KEY=`"$escaped`"`r`n" -Encoding UTF8
          Write-Host '[OK] Saved GEMINI_API_KEY to .env.' -ForegroundColor Green
        }
      } catch {
        # Fallback cleanly if GUI prompt is unavailable
      }
    }
  }
} finally {
  Pop-Location
}

# 6. Generate Windows .ico from TRGVC Logo
$logoPng = Join-Path $InstallDir 'public\assets\aistudio\logoback_18eb1053.png'
$iconIco = Join-Path $InstallDir 'windows\vexora-trgvc.ico'
$hasIco = Convert-PngToIco -PngPath $logoPng -IcoPath $iconIco

# 7. Create Desktop & Start Menu shortcuts
$wshShell = New-Object -ComObject WScript.Shell
$desktopDir = [Environment]::GetFolderPath('Desktop')
$startMenuDir = Join-Path ([Environment]::GetFolderPath('Programs')) 'VEXORA - TRGVC Studio'
New-Item -ItemType Directory -Path $startMenuDir -Force | Out-Null

$vbsLauncher = Join-Path $InstallDir 'windows\launch-silent.vbs'

function New-ShortcutFile {
  param(
    [string]$ShortcutPath,
    [string]$TargetPath,
    [string]$Arguments,
    [string]$WorkingDirectory,
    [string]$Description
  )
  $sc = $wshShell.CreateShortcut($ShortcutPath)
  $sc.TargetPath = $TargetPath
  $sc.Arguments = $Arguments
  $sc.WorkingDirectory = $WorkingDirectory
  $sc.Description = $Description
  if ($hasIco -and (Test-Path $iconIco)) {
    $sc.IconLocation = "$iconIco,0"
  }
  $sc.Save()
}

New-ShortcutFile `
  -ShortcutPath (Join-Path $desktopDir 'VEXORA - TRGVC Studio.lnk') `
  -TargetPath 'wscript.exe' `
  -Arguments "`"$vbsLauncher`"" `
  -WorkingDirectory $InstallDir `
  -Description 'Launch VEXORA by TRGVC — Audio Visualizer & Lyric Video Studio'

New-ShortcutFile `
  -ShortcutPath (Join-Path $startMenuDir 'VEXORA - TRGVC Studio.lnk') `
  -TargetPath 'wscript.exe' `
  -Arguments "`"$vbsLauncher`"" `
  -WorkingDirectory $InstallDir `
  -Description 'Launch VEXORA by TRGVC — Audio Visualizer & Lyric Video Studio'

New-ShortcutFile `
  -ShortcutPath (Join-Path $startMenuDir 'Stop VEXORA Server.lnk') `
  -TargetPath 'powershell.exe' `
  -Arguments "-NoProfile -ExecutionPolicy Bypass -File `"$(Join-Path $InstallDir 'windows\stop.ps1')`"" `
  -WorkingDirectory $InstallDir `
  -Description 'Stop the background VEXORA server'

New-ShortcutFile `
  -ShortcutPath (Join-Path $startMenuDir 'Check for VEXORA Updates.lnk') `
  -TargetPath 'powershell.exe' `
  -Arguments "-NoProfile -ExecutionPolicy Bypass -File `"$(Join-Path $InstallDir 'windows\update.ps1')`" -Force" `
  -WorkingDirectory $InstallDir `
  -Description 'Check for and install VEXORA by TRGVC Studio updates'

New-ShortcutFile `
  -ShortcutPath (Join-Path $startMenuDir 'Uninstall VEXORA.lnk') `
  -TargetPath 'powershell.exe' `
  -Arguments "-NoProfile -ExecutionPolicy Bypass -File `"$(Join-Path $InstallDir 'windows\uninstall.ps1')`"" `
  -WorkingDirectory $InstallDir `
  -Description 'Uninstall VEXORA by TRGVC Studio'

# 8. Register in Windows Installed Apps (per-user, no Admin prompt required)
$pkgVersion = '1.4.0'
$pkgJsonPath = Join-Path $InstallDir 'package.json'
if (Test-Path $pkgJsonPath) {
  try {
    $pkgMeta = Get-Content -Path $pkgJsonPath -Raw | ConvertFrom-Json
    if ($pkgMeta.version) { $pkgVersion = [string]$pkgMeta.version }
  } catch {}
}

$uninstallRegPath = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\VEXORA-TRGVC'
New-Item -Path $uninstallRegPath -Force | Out-Null
Set-ItemProperty -Path $uninstallRegPath -Name 'DisplayName' -Value 'VEXORA by TRGVC — Audio Visualizer Studio'
Set-ItemProperty -Path $uninstallRegPath -Name 'Publisher' -Value 'TRGVC'
Set-ItemProperty -Path $uninstallRegPath -Name 'DisplayVersion' -Value $pkgVersion
Set-ItemProperty -Path $uninstallRegPath -Name 'InstallLocation' -Value $InstallDir
if ($hasIco -and (Test-Path $iconIco)) {
  Set-ItemProperty -Path $uninstallRegPath -Name 'DisplayIcon' -Value $iconIco
}
Set-ItemProperty -Path $uninstallRegPath -Name 'UninstallString' -Value "powershell.exe -NoProfile -ExecutionPolicy Bypass -File `"$(Join-Path $InstallDir 'windows\uninstall.ps1')`""
Set-ItemProperty -Path $uninstallRegPath -Name 'NoModify' -Value 1 -Type DWord
Set-ItemProperty -Path $uninstallRegPath -Name 'NoRepair' -Value 1 -Type DWord

Write-Host ''
Write-Host '[OK] Installation complete!' -ForegroundColor Green
Write-Host "     Installed folder : $InstallDir" -ForegroundColor Gray
Write-Host '     Desktop shortcut : VEXORA - TRGVC Studio' -ForegroundColor Gray
Write-Host '     Start Menu       : VEXORA - TRGVC Studio' -ForegroundColor Gray
Write-Host ''
Write-Host '[..] Launching VEXORA by TRGVC Studio...' -ForegroundColor Cyan

& powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $InstallDir 'windows\launch.ps1')
