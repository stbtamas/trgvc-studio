param(
  [switch]$Unattended,
  [string]$InstallDir = (Join-Path $env:LOCALAPPDATA 'Programs\VEXORA Studio by TRGVC'),
  [string]$LiveLogPath = '',
  [switch]$NoDesktopShortcut,
  [switch]$SkipLaunch
)

$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$SourceRoot = Split-Path -Parent $PSScriptRoot
$NativeExeName = 'VEXORA Studio by TRGVC.exe'
$NativeExePath = Join-Path $InstallDir $NativeExeName
$ResourcesAppDir = Join-Path $InstallDir 'resources\app'
$RuntimeDir = Join-Path $InstallDir 'runtime'
$PortableFfmpegDir = Join-Path $RuntimeDir 'ffmpeg'
$LogsDir = Join-Path $InstallDir 'logs'
$PersistentLogPath = Join-Path $LogsDir 'install.log'
$ElectronVersionMarker = Join-Path $RuntimeDir 'electron-version.txt'
$PinnedFallbackElectronVersion = '35.1.5'

New-Item -ItemType Directory -Path $InstallDir -Force | Out-Null
New-Item -ItemType Directory -Path $RuntimeDir -Force | Out-Null
New-Item -ItemType Directory -Path $LogsDir -Force | Out-Null

function Write-SetupLog {
  param(
    [string]$Message,
    [int]$Progress = -1,
    [ConsoleColor]$Color = [ConsoleColor]::Gray
  )
  $line = if ($Progress -ge 0) { "[PROGRESS $Progress] $Message" } else { $Message }
  try {
    Add-Content -Path $PersistentLogPath -Value "$(Get-Date -Format 'HH:mm:ss') $line" -Encoding UTF8 -ErrorAction SilentlyContinue
  } catch {}
  if ($LiveLogPath) {
    try {
      Add-Content -Path $LiveLogPath -Value $line -Encoding UTF8 -ErrorAction SilentlyContinue
    } catch {}
  }
  Write-Host $Message -ForegroundColor $Color
}

function Invoke-NativeCli {
  param(
    [Parameter(Mandatory = $true)][string]$FilePath,
    [string[]]$Arguments = @()
  )
  # PowerShell 5.1 turns any native stderr warning into a terminating NativeCommandError under Stop.
  $prevPref = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  try {
    $global:LASTEXITCODE = 0
    $output = & $FilePath @Arguments 2>&1
    $exitCode = if ($null -ne $LASTEXITCODE) { [int]$LASTEXITCODE } else { 0 }
    if ($exitCode -ne 0 -and $output) {
      $tail = ($output | ForEach-Object { [string]$_ } | Select-Object -Last 8) -join "`n"
      if (-not [string]::IsNullOrWhiteSpace($tail)) {
        Write-SetupLog -Message $tail -Color Yellow
      }
    }
    return $exitCode
  } finally {
    $ErrorActionPreference = $prevPref
  }
}

function Resolve-LatestStableElectronRelease {
  $headers = @{ 'User-Agent' = 'VEXORA-Studio-by-TRGVC-Installer' }
  # 1. Try official Electron Releases metadata feed (most reliable, no GitHub API rate limit)
  try {
    $releases = Invoke-RestMethod -Uri 'https://releases.electronjs.org/releases.json' -Headers $headers -TimeoutSec 20
    $stable = $releases | Where-Object {
      $_.version -match '^\d+\.\d+\.\d+$' -and $_.node -and ([int](($_.node -split '\.')[0]) -ge 20)
    } | Select-Object -First 1
    if ($stable -and $stable.version) {
      $ver = [string]$stable.version
      return @{
        Version = $ver
        ZipName = "electron-v$ver-win32-x64.zip"
        ZipUrl  = "https://github.com/electron/electron/releases/download/v$ver/electron-v$ver-win32-x64.zip"
        ShaUrl  = "https://github.com/electron/electron/releases/download/v$ver/SHASUMS256.txt"
      }
    }
  } catch {}

  # 2. Fallback to GitHub Releases API
  try {
    $gh = Invoke-RestMethod -Uri 'https://api.github.com/repos/electron/electron/releases/latest' -Headers $headers -TimeoutSec 20
    if ($gh -and $gh.tag_name) {
      $ver = ([string]$gh.tag_name).TrimStart('v', 'V')
      if ($ver -match '^\d+\.\d+\.\d+$') {
        return @{
          Version = $ver
          ZipName = "electron-v$ver-win32-x64.zip"
          ZipUrl  = "https://github.com/electron/electron/releases/download/v$ver/electron-v$ver-win32-x64.zip"
          ShaUrl  = "https://github.com/electron/electron/releases/download/v$ver/SHASUMS256.txt"
        }
      }
    }
  } catch {}

  # 3. Deterministic known-good pinned fallback
  $v = $PinnedFallbackElectronVersion
  return @{
    Version = $v
    ZipName = "electron-v$v-win32-x64.zip"
    ZipUrl  = "https://github.com/electron/electron/releases/download/v$v/electron-v$v-win32-x64.zip"
    ShaUrl  = "https://github.com/electron/electron/releases/download/v$v/SHASUMS256.txt"
  }
}

function Verify-ElectronZipChecksum {
  param(
    [string]$ZipPath,
    [string]$ZipName,
    [string]$ShaUrl
  )
  try {
    $headers = @{ 'User-Agent' = 'VEXORA-Studio-by-TRGVC-Installer' }
    $shaText = (Invoke-WebRequest -Uri $ShaUrl -Headers $headers -UseBasicParsing -TimeoutSec 15).Content
    $expectedHash = ''
    foreach ($line in ($shaText -split "\r?\n")) {
      if ($line -match ("^([0-9a-fA-F]{64})\s+\*?" + [Regex]::Escape($ZipName) + '$')) {
        $expectedHash = $Matches[1].ToLowerInvariant()
        break
      }
    }
    if (-not [string]::IsNullOrWhiteSpace($expectedHash)) {
      $actualHash = (Get-FileHash -LiteralPath $ZipPath -Algorithm SHA256).Hash.ToLowerInvariant()
      if ($actualHash -ne $expectedHash) {
        throw "Downloaded native desktop engine failed SHA-256 integrity verification."
      }
      Write-SetupLog -Progress 34 -Message '[OK] Verified native desktop engine SHA-256 signature.' -Color Green
    }
  } catch {
    if ($_.Exception.Message -match 'SHA-256 integrity verification') {
      throw
    }
  }
}

function Ensure-NativeDesktopRuntime {
  $installedVer = ''
  if (Test-Path -LiteralPath $ElectronVersionMarker) {
    try { $installedVer = (Get-Content -LiteralPath $ElectronVersionMarker -Raw).Trim() } catch {}
  }

  $release = Resolve-LatestStableElectronRelease
  if ((Test-Path -LiteralPath $NativeExePath) -and ($installedVer -eq $release.Version)) {
    Write-SetupLog -Progress 38 -Message "[OK] Native Windows Desktop Engine v$installedVer already installed." -Color Green
    return
  }

  Write-SetupLog -Progress 16 -Message "Downloading Native Windows Desktop Engine (v$($release.Version) x64)..." -Color Cyan
  $tmpDir = Join-Path $env:TEMP ('vexora-desktop-engine-' + [Guid]::NewGuid().ToString('N'))
  $zipPath = Join-Path $tmpDir $release.ZipName
  $extractDir = Join-Path $tmpDir 'ext'
  New-Item -ItemType Directory -Path $tmpDir -Force | Out-Null

  try {
    Invoke-WebRequest -Uri $release.ZipUrl -OutFile $zipPath -UseBasicParsing -TimeoutSec 300
    Write-SetupLog -Progress 30 -Message 'Verifying & extracting native Windows desktop binaries...' -Color Cyan
    Verify-ElectronZipChecksum -ZipPath $zipPath -ZipName $release.ZipName -ShaUrl $release.ShaUrl

    Expand-Archive -LiteralPath $zipPath -DestinationPath $extractDir -Force

    $electronExe = Join-Path $extractDir 'electron.exe'
    if (-not (Test-Path -LiteralPath $electronExe)) {
      throw 'Downloaded native desktop runtime archive did not contain electron.exe.'
    }

    # Remove default Electron demo archive so VEXORA Studio launches directly from resources\app
    $defaultAsar = Join-Path $extractDir 'resources\default_app.asar'
    if (Test-Path -LiteralPath $defaultAsar) {
      Remove-Item -LiteralPath $defaultAsar -Force -ErrorAction SilentlyContinue
    }

    # Rename electron.exe -> VEXORA Studio by TRGVC.exe so Windows Taskbar & Task Manager show the true native app
    $renamedExe = Join-Path $extractDir $NativeExeName
    Move-Item -LiteralPath $electronExe -Destination $renamedExe -Force

    # Clean out old default_app.asar or legacy electron.exe if upgrading
    foreach ($obsolete in @(
      (Join-Path $InstallDir 'electron.exe'),
      (Join-Path $InstallDir 'resources\default_app.asar')
    )) {
      if (Test-Path -LiteralPath $obsolete) {
        Remove-Item -LiteralPath $obsolete -Force -ErrorAction SilentlyContinue
      }
    }

    # Copy native Electron binaries into InstallDir (preserving existing resources\app, runtime, logs, .env)
    & robocopy $extractDir $InstallDir /E /XD 'app' /NFL /NDL /NJH /NJS /NC /NS | Out-Null
    if ($LASTEXITCODE -ge 8) {
      throw "Failed copying native Windows desktop runtime (robocopy exit $LASTEXITCODE)."
    }

    if (-not (Test-Path -LiteralPath $NativeExePath)) {
      throw "Expected native executable missing after install: $NativeExePath"
    }

    Set-Content -LiteralPath $ElectronVersionMarker -Value $release.Version -Encoding ASCII
    Write-SetupLog -Progress 42 -Message "[OK] Native Windows Desktop Engine ready ($NativeExeName)." -Color Green
  } finally {
    Remove-Item -LiteralPath $tmpDir -Recurse -Force -ErrorAction SilentlyContinue
  }
}

function Ensure-PortableFfmpeg {
  $existingPortable = Join-Path $PortableFfmpegDir 'bin\ffmpeg.exe'
  if ((Test-Path -LiteralPath $existingPortable) -or (Get-Command 'ffmpeg.exe' -ErrorAction SilentlyContinue)) {
    Write-SetupLog -Progress 54 -Message '[OK] FFmpeg GPU / HEVC export engine ready.' -Color Green
    return
  }

  Write-SetupLog -Progress 46 -Message 'Downloading portable FFmpeg for H.265 / 4K GPU video export...' -Color Cyan
  $tmpDir = Join-Path $env:TEMP ('vexora-ffmpeg-' + [Guid]::NewGuid().ToString('N'))
  $zipPath = Join-Path $tmpDir 'ffmpeg.zip'
  New-Item -ItemType Directory -Path $tmpDir -Force | Out-Null

  try {
    $ffmpegUrl = 'https://www.gyan.dev/ffmpeg/builds/ffmpeg-release-essentials.zip'
    Invoke-WebRequest -Uri $ffmpegUrl -OutFile $zipPath -UseBasicParsing -TimeoutSec 240
    $extractDir = Join-Path $tmpDir 'ext'
    Expand-Archive -LiteralPath $zipPath -DestinationPath $extractDir -Force

    $ffmpegBin = Get-ChildItem -Path $extractDir -Recurse -Filter 'ffmpeg.exe' | Select-Object -First 1
    if ($ffmpegBin) {
      $binDir = Split-Path -Parent $ffmpegBin.FullName
      $targetBin = Join-Path $PortableFfmpegDir 'bin'
      New-Item -ItemType Directory -Path $targetBin -Force | Out-Null
      Copy-Item -Path (Join-Path $binDir '*') -Destination $targetBin -Force
      Write-SetupLog -Progress 56 -Message '[OK] Portable FFmpeg ready for GPU/HEVC exports.' -Color Green
    }
  } catch {
    Write-SetupLog -Message "[INFO] Optional FFmpeg download skipped ($_). Native studio & WebCodecs still work; you can re-run setup.exe online anytime." -Color Yellow
  } finally {
    Remove-Item -LiteralPath $tmpDir -Recurse -Force -ErrorAction SilentlyContinue
  }
}

function Convert-PngToIco {
  param(
    [string]$PngPath,
    [string]$IcoPath
  )

  if (-not (Test-Path -LiteralPath $PngPath)) {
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
    $bw.Write([UInt16]0)
    $bw.Write([UInt16]1)
    $bw.Write([UInt16]1)
    $bw.Write([Byte]0)
    $bw.Write([Byte]0)
    $bw.Write([Byte]0)
    $bw.Write([Byte]0)
    $bw.Write([UInt16]1)
    $bw.Write([UInt16]32)
    $bw.Write([UInt32]$pngBytes.Length)
    $bw.Write([UInt32]22)
    $bw.Write($pngBytes)
    $bw.Close()
    $fs.Close()
    return $true
  } catch {
    return $false
  }
}

try {
  Write-SetupLog -Progress 6 -Message 'Preparing VEXORA Studio by TRGVC Native Windows installation...' -Color Cyan

  # 1. Stop any running native VEXORA Studio desktop instance or legacy background server
  $bundledStopScript = Join-Path $SourceRoot 'windows\stop.ps1'
  $installedStopScript = Join-Path $InstallDir 'windows\stop.ps1'
  $stopScript = if (Test-Path -LiteralPath $bundledStopScript) { $bundledStopScript } elseif (Test-Path -LiteralPath $installedStopScript) { $installedStopScript } else { $null }
  if ($stopScript) {
    Write-SetupLog -Progress 10 -Message 'Stopping any previous VEXORA Studio process...' -Color Yellow
    & powershell -NoProfile -ExecutionPolicy Bypass -File $stopScript | Out-Null
  }

  # 2. Preserve existing .env configuration (including upgrades from legacy installs)
  $preservedEnv = $null
  $existingEnvPath = Join-Path $InstallDir '.env'
  if (Test-Path -LiteralPath $existingEnvPath) {
    $preservedEnv = ([System.IO.File]::ReadAllText($existingEnvPath, [System.Text.Encoding]::UTF8) -replace '^\uFEFF', '')
  } else {
    $legacyInstallDirs = @(
      (Join-Path $env:LOCALAPPDATA 'Programs\VEXORA-TRGVC'),
      (Join-Path $env:LOCALAPPDATA 'Programs\SIGNAL-TRGVC')
    )
    foreach ($legacyDir in $legacyInstallDirs) {
      $legacyEnv = Join-Path $legacyDir '.env'
      if (Test-Path -LiteralPath $legacyEnv) {
        $legacyText = ([System.IO.File]::ReadAllText($legacyEnv, [System.Text.Encoding]::UTF8) -replace '^\uFEFF', '')
        if (-not [string]::IsNullOrWhiteSpace($legacyText)) {
          $preservedEnv = $legacyText
          Write-SetupLog -Message "[OK] Migrated existing .env configuration from $legacyDir" -Color Green
          break
        }
      }
    }
  }

  # 3. Install genuine Native Windows Desktop Engine (Electron x64 -> VEXORA Studio by TRGVC.exe)
  Ensure-NativeDesktopRuntime

  # 4. Install optional portable FFmpeg for GPU HEVC / 4K export
  Ensure-PortableFfmpeg

  # 5. Stage packaged native application into <InstallDir>\resources\app
  Write-SetupLog -Progress 64 -Message 'Installing VEXORA Studio native app payload into resources\app...' -Color Cyan
  New-Item -ItemType Directory -Path $ResourcesAppDir -Force | Out-Null

  # Ensure pre-built bundles exist; if installing from raw unbuilt GitHub checkout, install dev build tools & build them now
  $srcDistIndex = Join-Path $SourceRoot 'dist\index.html'
  $srcDesktopServer = Join-Path $SourceRoot 'dist-desktop\server.cjs'
  if ((-not (Test-Path -LiteralPath $srcDistIndex)) -or (-not (Test-Path -LiteralPath $srcDesktopServer))) {
    $tempBuildNodeDir = $null
    $prevPath = $env:PATH
    try {
      $npmCmd = (Get-Command 'npm.cmd' -ErrorAction SilentlyContinue | Select-Object -First 1).Source
      if (-not $npmCmd) {
        $portableNodeVer = 'v22.14.0'
        $nodeZipName = "node-$portableNodeVer-win-x64.zip"
        $nodeUrl = "https://nodejs.org/dist/$portableNodeVer/$nodeZipName"
        Write-SetupLog -Progress 65 -Message "Node.js not found — downloading temporary Node.js $portableNodeVer to build from source..." -Color Cyan
        $tempBuildNodeDir = Join-Path $env:TEMP ('vexora-build-node-' + [Guid]::NewGuid().ToString('N'))
        $nodeZipPath = Join-Path $tempBuildNodeDir $nodeZipName
        $nodeExtDir = Join-Path $tempBuildNodeDir 'ext'
        New-Item -ItemType Directory -Path $tempBuildNodeDir -Force | Out-Null
        Invoke-WebRequest -Uri $nodeUrl -OutFile $nodeZipPath -UseBasicParsing -TimeoutSec 240
        Expand-Archive -LiteralPath $nodeZipPath -DestinationPath $nodeExtDir -Force
        $nodeBinDir = Join-Path $nodeExtDir "node-$portableNodeVer-win-x64"
        $candidateNpm = Join-Path $nodeBinDir 'npm.cmd'
        if (-not (Test-Path -LiteralPath $candidateNpm)) {
          throw 'Temporary Node.js download succeeded, but npm.cmd was not found inside the archive.'
        }
        $env:PATH = "$nodeBinDir;$env:PATH"
        $npmCmd = $candidateNpm
      }

      Push-Location $SourceRoot
      try {
        $viteCmdPath = Join-Path $SourceRoot 'node_modules\.bin\vite.cmd'
        $esbuildPkgPath = Join-Path $SourceRoot 'node_modules\esbuild\package.json'
        if ((-not (Test-Path -LiteralPath $viteCmdPath)) -or (-not (Test-Path -LiteralPath $esbuildPkgPath))) {
          Write-SetupLog -Progress 66 -Message 'Installing studio build dependencies (npm install --include=dev)...' -Color Cyan
          $installExit = Invoke-NativeCli -FilePath $npmCmd -Arguments @('install', '--include=dev', '--no-audit', '--no-fund')
          if ($installExit -ne 0) {
            throw "Dependency installation (npm install) failed with exit code $installExit."
          }
        }

        Write-SetupLog -Progress 70 -Message 'Building native studio frontend & embedded backend bundle...' -Color Cyan
        $buildExit = Invoke-NativeCli -FilePath $npmCmd -Arguments @('run', 'build')
        if ($buildExit -ne 0) {
          throw "Studio build failed with exit code $buildExit."
        }
      } finally {
        Pop-Location
      }
    } finally {
      $env:PATH = $prevPath
      if ($tempBuildNodeDir -and (Test-Path -LiteralPath $tempBuildNodeDir)) {
        Remove-Item -LiteralPath $tempBuildNodeDir -Recurse -Force -ErrorAction SilentlyContinue
      }
    }

    if ((-not (Test-Path -LiteralPath $srcDistIndex)) -or (-not (Test-Path -LiteralPath $srcDesktopServer))) {
      throw 'Studio build completed, but expected dist/index.html or dist-desktop/server.cjs is still missing.'
    }
  }

  # Copy packaged native app directories into <InstallDir>\resources\app
  foreach ($subDir in @('dist', 'dist-desktop', 'electron', 'public')) {
    $srcSub = Join-Path $SourceRoot $subDir
    $dstSub = Join-Path $ResourcesAppDir $subDir
    if (Test-Path -LiteralPath $srcSub) {
      & robocopy $srcSub $dstSub /MIR /NFL /NDL /NJH /NJS /NC /NS | Out-Null
      if ($LASTEXITCODE -ge 8) {
        throw "Failed staging $subDir into resources\app (robocopy exit $LASTEXITCODE)."
      }
    }
  }

  foreach ($appFile in @('firebase-applet-config.json', '.env.example', 'metadata.json')) {
    $srcFile = Join-Path $SourceRoot $appFile
    if (Test-Path -LiteralPath $srcFile) {
      Copy-Item -LiteralPath $srcFile -Destination (Join-Path $ResourcesAppDir $appFile) -Force
    }
  }

  # Write clean packaged desktop package.json pointing main -> electron/main.cjs
  $pkgVersion = '2.0.0'
  $srcPkgPath = Join-Path $SourceRoot 'package.json'
  if (Test-Path -LiteralPath $srcPkgPath) {
    try {
      $pkgMeta = Get-Content -LiteralPath $srcPkgPath -Raw | ConvertFrom-Json
      if ($pkgMeta.version) { $pkgVersion = [string]$pkgMeta.version }
    } catch {}
  }

  $desktopPkgJson = @{
    name        = 'vexora-studio-by-trgvc'
    productName = 'VEXORA Studio by TRGVC'
    version     = $pkgVersion
    private     = $true
    main        = 'electron/main.cjs'
  } | ConvertTo-Json -Depth 4
  $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
  [System.IO.File]::WriteAllText((Join-Path $ResourcesAppDir 'package.json'), $desktopPkgJson, $utf8NoBom)

  # Copy Windows helper scripts & root launcher into <InstallDir>\windows
  Write-SetupLog -Progress 78 -Message 'Installing Windows management tools & shortcuts...' -Color Cyan
  $dstWindowsDir = Join-Path $InstallDir 'windows'
  & robocopy (Join-Path $SourceRoot 'windows') $dstWindowsDir /E /NFL /NDL /NJH /NJS /NC /NS | Out-Null
  if ($LASTEXITCODE -ge 8) {
    throw "Failed copying Windows management scripts (robocopy exit $LASTEXITCODE)."
  }
  foreach ($rootFile in @('.env.example', 'Launch-VEXORA-Studio-by-TRGVC.cmd')) {
    $srcRootFile = Join-Path $SourceRoot $rootFile
    if (Test-Path -LiteralPath $srcRootFile) {
      Copy-Item -LiteralPath $srcRootFile -Destination (Join-Path $InstallDir $rootFile) -Force
    }
  }

  # 6. Ensure local .env exists (BOM-free UTF-8) and apply optional Gemini API key provided during setup
  $targetEnv = Join-Path $InstallDir '.env'
  if ($preservedEnv -and -not (Test-Path -LiteralPath $targetEnv)) {
    [System.IO.File]::WriteAllText($targetEnv, $preservedEnv, $utf8NoBom)
  }
  if (-not (Test-Path -LiteralPath $targetEnv)) {
    $exampleEnv = Join-Path $InstallDir '.env.example'
    if (Test-Path -LiteralPath $exampleEnv) {
      $exampleRaw = ([System.IO.File]::ReadAllText($exampleEnv, [System.Text.Encoding]::UTF8) -replace '^\uFEFF', '')
      $exampleRaw = $exampleRaw -replace 'GEMINI_API_KEY\s*=\s*"MY_GEMINI_API_KEY"', 'GEMINI_API_KEY=""'
      [System.IO.File]::WriteAllText($targetEnv, $exampleRaw, $utf8NoBom)
    } else {
      [System.IO.File]::WriteAllText($targetEnv, "GEMINI_API_KEY=`"`"`r`n", $utf8NoBom)
    }
  }

  $setupGeminiKey = [string]$env:VEXORA_SETUP_GEMINI_KEY
  Remove-Item Env:\VEXORA_SETUP_GEMINI_KEY -ErrorAction SilentlyContinue
  if (-not [string]::IsNullOrWhiteSpace($setupGeminiKey)) {
    $cleanKey = ($setupGeminiKey -replace '[\u200B-\u200F\u202A-\u202E\u2060\uFEFF]', '' -replace '[\r\n\x00-\x1F\x7F]', '' -replace '\u00A0', ' ').Trim()
    if ($cleanKey -match '^(?:export\s+)?(?:GEMINI_API_KEY|GOOGLE_API_KEY|API_KEY)\s*=\s*(.+)$') {
      $cleanKey = $Matches[1].Trim()
    }
    $cleanKey = ($cleanKey -replace '^Bearer\s+', '').Trim()
    $cleanKey = $cleanKey.Trim('"', "'", '`', [char]0x201C, [char]0x201D, [char]0x2018, [char]0x2019, ',', ';')
    $cleanKey = ($cleanKey -replace '\s+', '')
    if (-not [string]::IsNullOrWhiteSpace($cleanKey) -and $cleanKey -notmatch '[•*]') {
      $escapedKey = $cleanKey.Replace('\', '\\').Replace('"', '\"')
      $keyLine = "GEMINI_API_KEY=`"$escapedKey`""
      $envTargets = @($targetEnv)
      $localEnv = Join-Path $InstallDir '.env.local'
      if (Test-Path -LiteralPath $localEnv) {
        $envTargets += $localEnv
      }
      foreach ($envFile in $envTargets) {
        $rawEnvText = ([System.IO.File]::ReadAllText($envFile, [System.Text.Encoding]::UTF8) -replace '^\uFEFF', '')
        $existingLines = $rawEnvText -split "\r?\n"
        $envLines = New-Object System.Collections.Generic.List[string]
        $replacedKey = $false
        foreach ($l in $existingLines) {
          $cleanLine = ($l -replace '^\uFEFF', '')
          if ($cleanLine -match '^\s*(?:export\s+)?GEMINI_API_KEY\s*=') {
            if (-not $replacedKey) {
              $envLines.Add($keyLine)
              $replacedKey = $true
            }
          } else {
            $envLines.Add($cleanLine)
          }
        }
        if (-not $replacedKey -and ($envFile -eq $targetEnv)) {
          $envLines.Add($keyLine)
        }
        [System.IO.File]::WriteAllLines($envFile, $envLines.ToArray(), $utf8NoBom)
      }
      Write-SetupLog -Progress 86 -Message '[OK] Saved Gemini API key to local .env (AI Creative Studio enabled).' -Color Green
    }
  }

  # 7. Generate native 256x256 Windows .ico & create direct Desktop + Start Menu shortcuts to VEXORA Studio by TRGVC.exe
  Write-SetupLog -Progress 90 -Message 'Creating native Desktop & Start Menu shortcuts...' -Color Cyan
  $logoPng = Join-Path $ResourcesAppDir 'public\assets\aistudio\logoback_18eb1053.png'
  if (-not (Test-Path -LiteralPath $logoPng)) {
    $logoPng = Join-Path $ResourcesAppDir 'public\pwa-512x512.png'
  }
  $iconIco = Join-Path $InstallDir 'windows\vexora-studio-by-trgvc.ico'
  $hasIco = Convert-PngToIco -PngPath $logoPng -IcoPath $iconIco

  $wshShell = New-Object -ComObject WScript.Shell
  $desktopDir = [Environment]::GetFolderPath('Desktop')
  $programsMenuRoot = [Environment]::GetFolderPath('Programs')
  $startMenuDir = Join-Path $programsMenuRoot 'VEXORA Studio by TRGVC'
  New-Item -ItemType Directory -Path $startMenuDir -Force | Out-Null

  # Clean up obsolete legacy shortcuts
  foreach ($oldDesktopLnk in @('VEXORA TRGVC.lnk', 'VEXORA Studio.lnk', 'SIGNAL.lnk', 'SIGNAL Studio.lnk')) {
    $oldPath = Join-Path $desktopDir $oldDesktopLnk
    if (Test-Path -LiteralPath $oldPath) {
      Remove-Item -LiteralPath $oldPath -Force -ErrorAction SilentlyContinue
    }
  }
  foreach ($oldMenuName in @('VEXORA TRGVC', 'VEXORA Studio', 'SIGNAL', 'SIGNAL Studio')) {
    $oldMenuDir = Join-Path $programsMenuRoot $oldMenuName
    if (Test-Path -LiteralPath $oldMenuDir) {
      Remove-Item -LiteralPath $oldMenuDir -Recurse -Force -ErrorAction SilentlyContinue
    }
  }

  $vbsApiKeyConfig = Join-Path $InstallDir 'windows\configure-api-key-silent.vbs'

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
    if ($hasIco -and (Test-Path -LiteralPath $iconIco)) {
      $sc.IconLocation = "$iconIco,0"
    }
    $sc.Save()
  }

  # Direct native executable shortcuts (ZERO browser / ZERO wscript launcher!)
  if (-not $NoDesktopShortcut) {
    New-ShortcutFile `
      -ShortcutPath (Join-Path $desktopDir 'VEXORA Studio by TRGVC.lnk') `
      -TargetPath $NativeExePath `
      -Arguments '' `
      -WorkingDirectory $InstallDir `
      -Description 'Launch VEXORA Studio by TRGVC (Native Windows Desktop App)'
  }

  New-ShortcutFile `
    -ShortcutPath (Join-Path $startMenuDir 'VEXORA Studio by TRGVC.lnk') `
    -TargetPath $NativeExePath `
    -Arguments '' `
    -WorkingDirectory $InstallDir `
    -Description 'Launch VEXORA Studio by TRGVC (Native Windows Desktop App)'

  New-ShortcutFile `
    -ShortcutPath (Join-Path $startMenuDir 'Configure Gemini API Key.lnk') `
    -TargetPath 'wscript.exe' `
    -Arguments "`"$vbsApiKeyConfig`"" `
    -WorkingDirectory $InstallDir `
    -Description 'Add, update, or remove your Gemini API key for AI Creative Studio'

  New-ShortcutFile `
    -ShortcutPath (Join-Path $startMenuDir 'Check for VEXORA Updates.lnk') `
    -TargetPath 'powershell.exe' `
    -Arguments "-NoProfile -ExecutionPolicy Bypass -File `"$(Join-Path $InstallDir 'windows\update.ps1')`" -Force" `
    -WorkingDirectory $InstallDir `
    -Description 'Check for and install VEXORA Studio by TRGVC updates'

  New-ShortcutFile `
    -ShortcutPath (Join-Path $startMenuDir 'Uninstall VEXORA Studio by TRGVC.lnk') `
    -TargetPath 'powershell.exe' `
    -Arguments "-NoProfile -ExecutionPolicy Bypass -File `"$(Join-Path $InstallDir 'windows\uninstall.ps1')`"" `
    -WorkingDirectory $InstallDir `
    -Description 'Uninstall VEXORA Studio by TRGVC'

  # 8. Register in Windows Installed Apps (per-user, no Admin UAC prompt)
  $uninstallRegPath = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\VEXORA Studio by TRGVC'
  New-Item -Path $uninstallRegPath -Force | Out-Null
  Set-ItemProperty -Path $uninstallRegPath -Name 'DisplayName' -Value 'VEXORA Studio by TRGVC'
  Set-ItemProperty -Path $uninstallRegPath -Name 'Publisher' -Value 'TRGVC'
  Set-ItemProperty -Path $uninstallRegPath -Name 'DisplayVersion' -Value $pkgVersion
  Set-ItemProperty -Path $uninstallRegPath -Name 'InstallLocation' -Value $InstallDir
  if ($hasIco -and (Test-Path -LiteralPath $iconIco)) {
    Set-ItemProperty -Path $uninstallRegPath -Name 'DisplayIcon' -Value $iconIco
  } else {
    Set-ItemProperty -Path $uninstallRegPath -Name 'DisplayIcon' -Value $NativeExePath
  }
  Set-ItemProperty -Path $uninstallRegPath -Name 'UninstallString' -Value "powershell.exe -NoProfile -ExecutionPolicy Bypass -File `"$(Join-Path $InstallDir 'windows\uninstall.ps1')`""
  Set-ItemProperty -Path $uninstallRegPath -Name 'NoModify' -Value 1 -Type DWord
  Set-ItemProperty -Path $uninstallRegPath -Name 'NoRepair' -Value 1 -Type DWord

  if (-not $SkipLaunch) {
    Write-SetupLog -Progress 97 -Message "Launching native $NativeExeName..." -Color Cyan
    Start-Process -FilePath $NativeExePath -WorkingDirectory $InstallDir
  }
  Write-SetupLog -Progress 100 -Message '[OK] Native Windows installation complete! VEXORA Studio by TRGVC is ready.' -Color Green
} catch {
  Write-SetupLog -Message "[ERROR] $($_.Exception.Message)" -Color Red
  exit 1
}
