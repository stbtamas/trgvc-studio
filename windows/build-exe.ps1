$ErrorActionPreference = 'Stop'
$SourceRoot = Split-Path -Parent $PSScriptRoot
$IExpressExe = Join-Path $env:WINDIR 'System32\iexpress.exe'

if (-not (Test-Path $IExpressExe)) {
  throw "Windows built-in IExpress packager ($IExpressExe) was not found on this machine."
}

Write-Host ''
Write-Host '============================================================' -ForegroundColor Cyan
Write-Host '  Building VEXORA Studio by TRGVC setup.exe' -ForegroundColor White
Write-Host '============================================================' -ForegroundColor Cyan
Write-Host ''

# Build production dist/ and dist-desktop/ bundles before packaging so setup.exe needs zero build tools on target PCs
$npmCmd = (Get-Command 'npm.cmd' -ErrorAction SilentlyContinue | Select-Object -First 1).Source
if ($npmCmd) {
  Push-Location $SourceRoot
  $prevErrorAction = $ErrorActionPreference
  try {
    $ErrorActionPreference = 'Continue'
    $viteCmdPath = Join-Path $SourceRoot 'node_modules\.bin\vite.cmd'
    $esbuildPkgPath = Join-Path $SourceRoot 'node_modules\esbuild\package.json'
    if ((-not (Test-Path -LiteralPath $viteCmdPath)) -or (-not (Test-Path -LiteralPath $esbuildPkgPath))) {
      Write-Host '[..] Installing build dependencies (npm install --include=dev)...' -ForegroundColor Cyan
      & $npmCmd install --include=dev --no-audit --no-fund 2>&1 | ForEach-Object { Write-Host $_ }
      if ($LASTEXITCODE -ne 0) {
        throw "npm install failed with exit code $LASTEXITCODE."
      }
    }
    Write-Host '[..] Refreshing production dist/ & dist-desktop/ bundles before packaging...' -ForegroundColor Cyan
    & $npmCmd run build 2>&1 | ForEach-Object { Write-Host $_ }
    if ($LASTEXITCODE -ne 0) {
      throw "npm run build failed with exit code $LASTEXITCODE."
    }
  } finally {
    $ErrorActionPreference = $prevErrorAction
    Pop-Location
  }
}

$workDir = Join-Path $env:TEMP ('vexora-exe-build-' + [Guid]::NewGuid().ToString('N'))
$stageDir = Join-Path $workDir 'stage'
New-Item -ItemType Directory -Path $stageDir -Force | Out-Null

try {
  $excludeDirs = @('node_modules', '.git', '.github', '.playwright-cli', '.aistudio', 'tmp', 'logs', 'dev-dist', 'runtime', 'release', 'dist-electron', 'resources', '.app-window-profile')
  & robocopy $SourceRoot $stageDir /E /XD $excludeDirs /XF '*.exe' '*.mp4' '.signal-server.pid' '.vexora-server.pid' '.env' /NFL /NDL /NJH /NJS /NC /NS | Out-Null
  if ($LASTEXITCODE -ge 8) {
    throw "Staging copy failed with robocopy exit code $LASTEXITCODE."
  }

  $payloadZip = Join-Path $workDir 'payload.zip'
  Write-Host '[..] Compressing native desktop application payload...' -ForegroundColor Cyan
  Add-Type -AssemblyName System.IO.Compression.FileSystem
  [System.IO.Compression.ZipFile]::CreateFromDirectory($stageDir, $payloadZip, [System.IO.Compression.CompressionLevel]::Optimal, $false)

  $bootstrapCmd = Join-Path $workDir 'setup-bootstrap.cmd'
  $bootstrapContent = @"
@echo off
setlocal
set "STAGE_DIR=%TEMP%\VEXORA-Setup-%RANDOM%%RANDOM%"
powershell -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -Command "Expand-Archive -LiteralPath '%~dp0payload.zip' -DestinationPath '%STAGE_DIR%' -Force; & '%STAGE_DIR%\windows\setup-gui.ps1'"
set "EXIT_CODE=%ERRORLEVEL%"
rmdir /s /q "%STAGE_DIR%" >nul 2>&1
exit /b %EXIT_CODE%
"@
  Set-Content -Path $bootstrapCmd -Value $bootstrapContent -Encoding ASCII

  $outputExe = Join-Path $SourceRoot 'setup.exe'
  if (Test-Path $outputExe) {
    Remove-Item -Path $outputExe -Force
  }

  $sedPath = Join-Path $workDir 'vexora-setup.sed'
  $sedContent = @"
[Version]
Class=IEXPRESS
SEDVersion=3
[Options]
PackagePurpose=InstallApp
ShowInstallProgramWindow=1
HideExtractAnimation=1
UseLongFileName=1
InsideCompressed=0
CAB_FixedSize=0
CAB_ResvCodeSigning=0
RebootMode=N
InstallPrompt=
DisplayLicense=
FinishMessage=
TargetName=$outputExe
FriendlyName=VEXORA Studio by TRGVC Installer
AppLaunched=cmd.exe /c setup-bootstrap.cmd
PostInstallCmd=<None>
AdminQuietInstCmd=
UserQuietInstCmd=
SourceFiles=SourceFiles
[Strings]
FILE0="setup-bootstrap.cmd"
FILE1="payload.zip"
[SourceFiles]
SourceFiles0=$workDir\
[SourceFiles0]
%FILE0%=
%FILE1%=
"@
  Set-Content -Path $sedPath -Value $sedContent -Encoding ASCII

  Write-Host '[..] Compiling setup.exe with Windows IExpress...' -ForegroundColor Cyan
  $proc = Start-Process -FilePath $IExpressExe -ArgumentList @('/N', '/Q', "`"$sedPath`"") -Wait -PassThru
  if ($proc.ExitCode -ne 0 -or -not (Test-Path $outputExe)) {
    throw "IExpress failed to produce $outputExe (exit code $($proc.ExitCode))."
  }

  $sizeMb = [Math]::Round(((Get-Item $outputExe).Length / 1MB), 2)
  Write-Host ''
  Write-Host "[OK] Created standalone Windows installer: $outputExe ($sizeMb MB)" -ForegroundColor Green
  Write-Host '     Double-click setup.exe on any Windows 10/11 PC to install and launch automatically.' -ForegroundColor Gray
  Write-Host ''
} finally {
  Remove-Item -Path $workDir -Recurse -Force -ErrorAction SilentlyContinue
}
