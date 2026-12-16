$ErrorActionPreference = 'Stop'
$SourceRoot = Split-Path -Parent $PSScriptRoot

Write-Host ''
Write-Host '============================================================' -ForegroundColor Cyan
Write-Host '  Building TRGVC Studio setup.exe (Electron Builder)' -ForegroundColor White
Write-Host '============================================================' -ForegroundColor Cyan
Write-Host ''

$npmCmd = (Get-Command 'npm.cmd' -ErrorAction SilentlyContinue | Select-Object -First 1).Source
if (-not $npmCmd) {
  throw 'Node.js / npm was not found on PATH. Install Node.js 20+ from https://nodejs.org/ and re-run Build-Installer-EXE.cmd.'
}

Push-Location $SourceRoot
$prevErrorAction = $ErrorActionPreference
try {
  $ErrorActionPreference = 'Continue'
  $viteCmdPath = Join-Path $SourceRoot 'node_modules\.bin\vite.cmd'
  $esbuildPkgPath = Join-Path $SourceRoot 'node_modules\esbuild\package.json'
  $builderCmdPath = Join-Path $SourceRoot 'node_modules\.bin\electron-builder.cmd'
  if ((-not (Test-Path -LiteralPath $viteCmdPath)) -or (-not (Test-Path -LiteralPath $esbuildPkgPath)) -or (-not (Test-Path -LiteralPath $builderCmdPath))) {
    Write-Host '[..] Installing dependencies including Electron & Electron Builder (npm install --include=dev)...' -ForegroundColor Cyan
    & $npmCmd install --include=dev --no-audit --no-fund 2>&1 | ForEach-Object { Write-Host $_ }
    if ($LASTEXITCODE -ne 0) {
      throw "npm install failed with exit code $LASTEXITCODE."
    }
  }

  Write-Host '[..] Building production bundles & packaging native NSIS setup.exe via Electron Builder...' -ForegroundColor Cyan
  & $npmCmd run build:setup-exe 2>&1 | ForEach-Object { Write-Host $_ }
  if ($LASTEXITCODE -ne 0) {
    throw "Electron Builder failed with exit code $LASTEXITCODE."
  }
} finally {
  $ErrorActionPreference = $prevErrorAction
  Pop-Location
}

$pkg = Get-Content -LiteralPath (Join-Path $SourceRoot 'package.json') -Raw | ConvertFrom-Json
$expectedExeName = if ($pkg.version) { "TRGVC-Studio-Setup-$($pkg.version).exe" } else { 'TRGVC-Studio-Setup.exe' }
$outputExe = Join-Path $SourceRoot (Join-Path 'release' $expectedExeName)
if (-not (Test-Path -LiteralPath $outputExe)) {
  $fallback = Get-ChildItem -Path (Join-Path $SourceRoot 'release') -Filter 'TRGVC-Studio-Setup-*.exe' -ErrorAction SilentlyContinue | Sort-Object LastWriteTime -Descending | Select-Object -First 1
  if ($fallback) { $outputExe = $fallback.FullName }
}
if (-not (Test-Path -LiteralPath $outputExe)) {
  throw "Electron Builder finished, but expected output was not found: $outputExe"
}

$outputFileName = Split-Path -Leaf $outputExe
$sizeMb = [Math]::Round(((Get-Item -LiteralPath $outputExe).Length / 1MB), 2)
Write-Host ''
Write-Host "[OK] Created native Electron Builder Windows installer: $outputExe ($sizeMb MB)" -ForegroundColor Green
Write-Host "     Double-click release\$outputFileName on any Windows 10/11 (x64) PC to install TRGVC Studio." -ForegroundColor Gray
Write-Host ''
