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
$RuntimeDir = Join-Path $InstallDir 'runtime'
$PortableNodeDir = Join-Path $RuntimeDir 'node'
$PortableFfmpegDir = Join-Path $RuntimeDir 'ffmpeg'
$LogsDir = Join-Path $InstallDir 'logs'
$PersistentLogPath = Join-Path $LogsDir 'install.log'

New-Item -ItemType Directory -Path $InstallDir -Force | Out-Null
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
  # PowerShell 5.1 turns any native stderr warning (e.g. npm/vite build notices) into a terminating
  # NativeCommandError when ErrorActionPreference is Stop. Run under Continue and trust $LASTEXITCODE.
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

function Refresh-SessionPath {
  $machinePath = [Environment]::GetEnvironmentVariable('Path', 'Machine')
  $userPath = [Environment]::GetEnvironmentVariable('Path', 'User')
  $extraPaths = @(
    $PortableNodeDir,
    (Join-Path $PortableFfmpegDir 'bin'),
    (Join-Path $env:ProgramFiles 'nodejs'),
    (Join-Path $env:LOCALAPPDATA 'Microsoft\WinGet\Links')
  ) | Where-Object { $_ -and (Test-Path -LiteralPath $_) }
  $prefix = ($extraPaths -join ';')
  $env:Path = "$prefix;$machinePath;$userPath;$env:Path"
}

function Get-WorkingNodeMajorVersion {
  Refresh-SessionPath
  $nodeCmd = Get-Command 'node.exe' -ErrorAction SilentlyContinue | Select-Object -First 1
  if (-not $nodeCmd) { return 0 }
  try {
    $verRaw = (& $nodeCmd.Source -v 2>$null).Trim().TrimStart('v')
    if ($verRaw -match '^(\d+)\.') {
      return [int]$Matches[1]
    }
  } catch {}
  return 0
}

function Install-PortableNodeLts {
  Write-SetupLog -Progress 16 -Message 'Downloading portable Node.js LTS runtime (no admin prompt)...' -Color Cyan
  $indexUrl = 'https://nodejs.org/dist/index.json'
  $releases = Invoke-RestMethod -Uri $indexUrl -TimeoutSec 30
  $lts = $releases | Where-Object { $_.lts -and $_.files -contains 'win-x64-zip' } | Select-Object -First 1
  if (-not $lts -or -not $lts.version) {
    throw 'Could not locate an official Node.js LTS Windows x64 release.'
  }
  $ver = [string]$lts.version
  if ($ver -notmatch '^v\d+\.\d+\.\d+$') {
    throw "Unexpected Node.js release version format: $ver"
  }

  $zipUrl = "https://nodejs.org/dist/$ver/node-$ver-win-x64.zip"
  $tmpDir = Join-Path $env:TEMP ('vexora-node-' + [Guid]::NewGuid().ToString('N'))
  $zipPath = Join-Path $tmpDir 'node.zip'
  New-Item -ItemType Directory -Path $tmpDir -Force | Out-Null

  try {
    Write-SetupLog -Progress 22 -Message "Fetching Node.js $ver (portable x64)..." -Color Gray
    Invoke-WebRequest -Uri $zipUrl -OutFile $zipPath -UseBasicParsing -TimeoutSec 180
    Write-SetupLog -Progress 28 -Message 'Extracting portable Node.js runtime...' -Color Gray
    $extractDir = Join-Path $tmpDir 'ext'
    Expand-Archive -LiteralPath $zipPath -DestinationPath $extractDir -Force

    $innerFolder = Get-ChildItem -Path $extractDir -Directory | Select-Object -First 1
    if (-not $innerFolder -or -not (Test-Path (Join-Path $innerFolder.FullName 'node.exe'))) {
      throw 'Downloaded Node.js archive did not contain node.exe.'
    }

    if (Test-Path -LiteralPath $PortableNodeDir) {
      Remove-Item -LiteralPath $PortableNodeDir -Recurse -Force -ErrorAction SilentlyContinue
    }
    New-Item -ItemType Directory -Path $RuntimeDir -Force | Out-Null
    Move-Item -LiteralPath $innerFolder.FullName -Destination $PortableNodeDir -Force
    Refresh-SessionPath
    Write-SetupLog -Progress 34 -Message "[OK] Portable Node.js $ver ready." -Color Green
  } finally {
    Remove-Item -LiteralPath $tmpDir -Recurse -Force -ErrorAction SilentlyContinue
  }
}

function Ensure-NodeRuntime {
  $major = Get-WorkingNodeMajorVersion
  if ($major -ge 20) {
    Write-SetupLog -Progress 32 -Message "[OK] Node.js v$major detected." -Color Green
    return
  }

  # Download official portable Node.js LTS directly (100% UAC-free, zero winget dependency)
  Install-PortableNodeLts
  $afterMajor = Get-WorkingNodeMajorVersion
  if ($afterMajor -lt 20) {
    throw 'Node.js runtime setup did not complete cleanly. Check your internet connection and re-run setup.exe.'
  }
}

function Ensure-PortableFfmpeg {
  Refresh-SessionPath
  if (Get-Command 'ffmpeg.exe' -ErrorAction SilentlyContinue) {
    Write-SetupLog -Progress 44 -Message '[OK] FFmpeg export engine detected.' -Color Green
    return
  }

  Write-SetupLog -Progress 38 -Message 'Downloading portable FFmpeg for H.265 / GPU video export...' -Color Cyan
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
      Refresh-SessionPath
      Write-SetupLog -Progress 46 -Message '[OK] Portable FFmpeg ready for GPU/HEVC exports.' -Color Green
    }
  } catch {
    Write-SetupLog -Message "[INFO] Optional FFmpeg download skipped ($_). Browser studio & WebCodecs still work; you can re-run setup.exe online anytime." -Color Yellow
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
  Write-SetupLog -Progress 8 -Message 'Checking Windows runtime prerequisites...' -Color Cyan

  # 1. Zero-prerequisite automatic runtimes (portable fallback, no UAC)
  Ensure-NodeRuntime
  Ensure-PortableFfmpeg

  # 2. Stop any previously running VEXORA / legacy SIGNAL server (preferring this installer's hardened stop.ps1)
  $bundledStopScript = Join-Path $SourceRoot 'windows\stop.ps1'
  $installedStopScript = Join-Path $InstallDir 'windows\stop.ps1'
  $stopScript = if (Test-Path -LiteralPath $bundledStopScript) { $bundledStopScript } elseif (Test-Path -LiteralPath $installedStopScript) { $installedStopScript } else { $null }
  if ($stopScript) {
    Write-SetupLog -Progress 50 -Message 'Stopping previous VEXORA background service...' -Color Yellow
    & powershell -NoProfile -ExecutionPolicy Bypass -File $stopScript | Out-Null
  }

  # 3. Copy application files to install directory (preserving .env and portable runtime/)
  Write-SetupLog -Progress 56 -Message "Copying VEXORA Studio by TRGVC files..." -Color Cyan

  $preservedEnv = $null
  $existingEnvPath = Join-Path $InstallDir '.env'
  if (Test-Path -LiteralPath $existingEnvPath) {
    $preservedEnv = ([System.IO.File]::ReadAllText($existingEnvPath, [System.Text.Encoding]::UTF8) -replace '^\uFEFF', '')
  } else {
    # Migrate existing .env from legacy install directories if upgrading after the app rename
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

  $excludeDirs = @('node_modules', '.git', '.playwright-cli', '.aistudio', 'tmp', 'logs', 'runtime', '.app-window-profile')
  $srcNormalized = [System.IO.Path]::GetFullPath($SourceRoot).TrimEnd('\')
  $dstNormalized = [System.IO.Path]::GetFullPath($InstallDir).TrimEnd('\')

  if ($srcNormalized -ne $dstNormalized) {
    & robocopy $srcNormalized $dstNormalized /E /XD $excludeDirs /XF '*.exe' '*.mp4' '.signal-server.pid' '.vexora-server.pid' '.env' /NFL /NDL /NJH /NJS /NC /NS | Out-Null
    if ($LASTEXITCODE -ge 8) {
      throw "File copy failed with robocopy exit code $LASTEXITCODE."
    }
  }

  if ($preservedEnv -and -not (Test-Path -LiteralPath $existingEnvPath)) {
    $utf8NoBomPreserve = New-Object System.Text.UTF8Encoding($false)
    [System.IO.File]::WriteAllText($existingEnvPath, $preservedEnv, $utf8NoBomPreserve)
  }

  # 4. Install server/app packages & verify production bundle
  Push-Location $InstallDir
  try {
    Refresh-SessionPath
    Write-SetupLog -Progress 66 -Message 'Installing studio packages (typically 30-90 seconds)...' -Color Cyan
    $npmCmd = (Get-Command 'npm.cmd' -ErrorAction SilentlyContinue | Select-Object -First 1).Source
    if (-not $npmCmd) { $npmCmd = Join-Path $PortableNodeDir 'npm.cmd' }

    $npmExit = Invoke-NativeCli -FilePath $npmCmd -Arguments @('install', '--no-audit', '--no-fund', '--loglevel=error')
    if ($npmExit -ne 0) {
      Write-SetupLog -Progress 74 -Message 'Retrying package install with legacy peer resolution...' -Color Yellow
      if (Test-Path 'node_modules') {
        Remove-Item -Recurse -Force 'node_modules' -ErrorAction SilentlyContinue
      }
      $npmRetryExit = Invoke-NativeCli -FilePath $npmCmd -Arguments @('install', '--no-audit', '--no-fund', '--legacy-peer-deps', '--loglevel=error')
      if ($npmRetryExit -ne 0) {
        throw "npm install failed with exit code $npmRetryExit."
      }
    }
    Write-SetupLog -Progress 82 -Message '[OK] Studio packages installed.' -Color Green

    $distIndex = Join-Path $InstallDir 'dist\index.html'
    $srcAppTsx = Join-Path $InstallDir 'src\App.tsx'
    $needsBuild = -not (Test-Path -LiteralPath $distIndex)
    if (-not $needsBuild -and (Test-Path -LiteralPath $srcAppTsx)) {
      try {
        if ((Get-Item -LiteralPath $srcAppTsx).LastWriteTimeUtc -gt (Get-Item -LiteralPath $distIndex).LastWriteTimeUtc) {
          $needsBuild = $true
        }
      } catch {}
    }

    if ($needsBuild) {
      Write-SetupLog -Progress 86 -Message 'Building optimized studio bundle...' -Color Cyan
      $buildExit = Invoke-NativeCli -FilePath $npmCmd -Arguments @('run', 'build')
      if ($buildExit -ne 0) {
        throw "Production build failed with exit code $buildExit."
      }
      Write-SetupLog -Progress 88 -Message '[OK] Production studio bundle built.' -Color Green
    } else {
      Write-SetupLog -Progress 88 -Message '[OK] Pre-built production bundle verified.' -Color Green
    }

    # 5. Ensure local .env exists (BOM-free UTF-8) and apply optional Gemini API key provided during setup
    $utf8NoBomEnv = New-Object System.Text.UTF8Encoding($false)
    $targetEnv = Join-Path $InstallDir '.env'
    if (-not (Test-Path -LiteralPath $targetEnv)) {
      $exampleEnv = Join-Path $InstallDir '.env.example'
      if (Test-Path -LiteralPath $exampleEnv) {
        $exampleRaw = ([System.IO.File]::ReadAllText($exampleEnv, [System.Text.Encoding]::UTF8) -replace '^\uFEFF', '')
        # Replace placeholder with blank value so fresh installs never send MY_GEMINI_API_KEY
        $exampleRaw = $exampleRaw -replace 'GEMINI_API_KEY\s*=\s*"MY_GEMINI_API_KEY"', 'GEMINI_API_KEY=""'
        [System.IO.File]::WriteAllText($targetEnv, $exampleRaw, $utf8NoBomEnv)
      } else {
        [System.IO.File]::WriteAllText($targetEnv, "GEMINI_API_KEY=`"`"`r`n", $utf8NoBomEnv)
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
          [System.IO.File]::WriteAllLines($envFile, $envLines.ToArray(), $utf8NoBomEnv)
        }
        Write-SetupLog -Progress 90 -Message '[OK] Saved Gemini API key to local .env (AI Auto-Lyrics enabled).' -Color Green
      }
    }
  } finally {
    Pop-Location
  }

  # 6. Generate Windows .ico & create Desktop + Start Menu shortcuts
  Write-SetupLog -Progress 92 -Message 'Creating Desktop & Start Menu shortcuts...' -Color Cyan
  $logoPng = Join-Path $InstallDir 'public\assets\aistudio\logoback_18eb1053.png'
  $iconIco = Join-Path $InstallDir 'windows\vexora-studio-by-trgvc.ico'
  $hasIco = Convert-PngToIco -PngPath $logoPng -IcoPath $iconIco

  $wshShell = New-Object -ComObject WScript.Shell
  $desktopDir = [Environment]::GetFolderPath('Desktop')
  $programsMenuRoot = [Environment]::GetFolderPath('Programs')
  $startMenuDir = Join-Path $programsMenuRoot 'VEXORA Studio by TRGVC'
  New-Item -ItemType Directory -Path $startMenuDir -Force | Out-Null

  # Clean up obsolete legacy shortcuts so clicking old icons cannot launch outdated pre-update servers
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

  $vbsLauncher = Join-Path $InstallDir 'windows\launch-silent.vbs'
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

  if (-not $NoDesktopShortcut) {
    New-ShortcutFile `
      -ShortcutPath (Join-Path $desktopDir 'VEXORA Studio by TRGVC.lnk') `
      -TargetPath 'wscript.exe' `
      -Arguments "`"$vbsLauncher`"" `
      -WorkingDirectory $InstallDir `
      -Description 'Launch VEXORA Studio by TRGVC'
  }

  New-ShortcutFile `
    -ShortcutPath (Join-Path $startMenuDir 'VEXORA Studio by TRGVC.lnk') `
    -TargetPath 'wscript.exe' `
    -Arguments "`"$vbsLauncher`"" `
    -WorkingDirectory $InstallDir `
    -Description 'Launch VEXORA Studio by TRGVC'

  New-ShortcutFile `
    -ShortcutPath (Join-Path $startMenuDir 'Configure Gemini API Key.lnk') `
    -TargetPath 'wscript.exe' `
    -Arguments "`"$vbsApiKeyConfig`"" `
    -WorkingDirectory $InstallDir `
    -Description 'Add, update, or remove your Gemini API key for AI Auto-Lyrics'

  New-ShortcutFile `
    -ShortcutPath (Join-Path $startMenuDir 'Stop VEXORA Server.lnk') `
    -TargetPath 'powershell.exe' `
    -Arguments "-NoProfile -ExecutionPolicy Bypass -File `"$(Join-Path $InstallDir 'windows\stop.ps1')`"" `
    -WorkingDirectory $InstallDir `
    -Description 'Stop the background VEXORA Studio by TRGVC server'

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

  # 7. Register in Windows Installed Apps (per-user, no Admin UAC prompt)
  $pkgVersion = '2.0.0'
  $pkgJsonPath = Join-Path $InstallDir 'package.json'
  if (Test-Path -LiteralPath $pkgJsonPath) {
    try {
      $pkgMeta = Get-Content -Path $pkgJsonPath -Raw | ConvertFrom-Json
      if ($pkgMeta.version) { $pkgVersion = [string]$pkgMeta.version }
    } catch {}
  }

  $uninstallRegPath = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\VEXORA Studio by TRGVC'
  New-Item -Path $uninstallRegPath -Force | Out-Null
  Set-ItemProperty -Path $uninstallRegPath -Name 'DisplayName' -Value 'VEXORA Studio by TRGVC'
  Set-ItemProperty -Path $uninstallRegPath -Name 'Publisher' -Value 'TRGVC'
  Set-ItemProperty -Path $uninstallRegPath -Name 'DisplayVersion' -Value $pkgVersion
  Set-ItemProperty -Path $uninstallRegPath -Name 'InstallLocation' -Value $InstallDir
  if ($hasIco -and (Test-Path -LiteralPath $iconIco)) {
    Set-ItemProperty -Path $uninstallRegPath -Name 'DisplayIcon' -Value $iconIco
  }
  Set-ItemProperty -Path $uninstallRegPath -Name 'UninstallString' -Value "powershell.exe -NoProfile -ExecutionPolicy Bypass -File `"$(Join-Path $InstallDir 'windows\uninstall.ps1')`""
  Set-ItemProperty -Path $uninstallRegPath -Name 'NoModify' -Value 1 -Type DWord
  Set-ItemProperty -Path $uninstallRegPath -Name 'NoRepair' -Value 1 -Type DWord

  if (-not $SkipLaunch) {
    Write-SetupLog -Progress 97 -Message 'Launching VEXORA Studio by TRGVC...' -Color Cyan
    & powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $InstallDir 'windows\launch.ps1')
  }
  Write-SetupLog -Progress 100 -Message '[OK] Installation complete! VEXORA Studio by TRGVC is ready.' -Color Green
} catch {
  Write-SetupLog -Message "[ERROR] $($_.Exception.Message)" -Color Red
  exit 1
}
