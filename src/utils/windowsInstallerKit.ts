import { APP_VERSION } from './appVersion';

const EXCLUDED_TOP_SEGMENTS = new Set([
  'node_modules',
  '.git',
  '.github',
  '.playwright-cli',
  '.aistudio',
  'tmp',
  'logs',
  'dev-dist',
  'runtime',
  'release',
  'dist-electron',
  'resources',
  '.app-window-profile',
]);

const EXCLUDED_BASENAMES = new Set([
  '.env',
  '.trgvc-server.pid',
  'bun.lock',
]);

const EXCLUDED_EXTENSIONS = ['.mp4', '.exe', '.log', '.zip'];

export function buildWindowsInstallerExeName(version?: string): string {
  const clean = String(version || '')
    .trim()
    .replace(/^v/i, '')
    .replace(/[^0-9a-zA-Z._-]/g, '');
  return clean ? `TRGVC-Studio-Setup-${clean}.exe` : 'TRGVC-Studio-Setup.exe';
}

export const WINDOWS_INSTALLER_EXE_NAME = buildWindowsInstallerExeName(APP_VERSION);
export const WINDOWS_INSTALLER_LEGACY_EXE_NAME = 'setup.exe';
export const WINDOWS_INSTALLER_DOWNLOAD_PATH = '/api/installer/setup.exe';
export const WINDOWS_INSTALLER_ARCHIVE_NAME = 'TRGVC-Studio-Windows-Setup-Kit.zip';
export const WINDOWS_INSTALLER_ROOT_DIR = 'TRGVC Studio';

export function shouldIncludeInWindowsInstallerKit(relativePosixPath: string): boolean {
  const clean = relativePosixPath.replace(/\\/g, '/').replace(/^\/+/, '');
  if (!clean) return false;

  const segments = clean.split('/');
  if (segments.some((seg) => EXCLUDED_TOP_SEGMENTS.has(seg))) {
    return false;
  }

  const base = segments[segments.length - 1] ?? '';
  if (EXCLUDED_BASENAMES.has(base)) {
    return false;
  }

  const lower = base.toLowerCase();
  if (EXCLUDED_EXTENSIONS.some((ext) => lower.endsWith(ext))) {
    return false;
  }

  return true;
}

function escapePsSingleQuoted(raw: string): string {
  return String(raw || '')
    .replace(/[\r\n\x00]/g, '')
    .replace(/'/g, "''");
}

export function sanitizeWindowsUpdaterInstallDir(installDir: string): string {
  const cleaned = String(installDir || '').trim().replace(/[\\/]+$/, '');
  if (!cleaned) return '';
  if (/[\x00-\x1f\x7f"`$]/.test(cleaned)) return '';
  if (!/^[a-zA-Z]:[\\/]/.test(cleaned)) return '';
  return cleaned;
}

export interface WindowsUpdaterWatchdogOptions {
  installerPath: string;
  installDir?: string;
  serverPid?: number;
  requireElevation?: boolean;
  logPath?: string;
}

/**
 * Generates a PowerShell 5.1-compatible watchdog script that passes NSIS `/D=<installDir>`
 * verbatim without double-quoting (required by NSIS when paths contain spaces), falls back
 * to the interactive installer on non-zero exit, and ensures `TRGVC Studio.exe` relaunches.
 */
export function buildWindowsUpdaterWatchdogPs1(options: WindowsUpdaterWatchdogOptions): string {
  const installerPath = String(options.installerPath || '').trim();
  if (!installerPath || /[\x00-\x1f\x7f]/.test(installerPath) || !/^[a-zA-Z]:[\\/]/.test(installerPath)) {
    throw new Error('Invalid Windows installer path for updater script.');
  }
  const installDir = sanitizeWindowsUpdaterInstallDir(options.installDir || '');
  const logPath =
    typeof options.logPath === 'string' && !/[\x00-\x1f\x7f]/.test(options.logPath)
      ? options.logPath.trim()
      : '';
  const serverPid =
    Number.isInteger(options.serverPid) && (options.serverPid as number) > 0 && (options.serverPid as number) < 2147483647
      ? (options.serverPid as number)
      : 0;
  const requireElevation = Boolean(options.requireElevation);

  const psInstaller = escapePsSingleQuoted(installerPath);
  const psInstallDir = escapePsSingleQuoted(installDir);
  const psLogPath = escapePsSingleQuoted(logPath);

  return [
    "$ErrorActionPreference = 'Continue'",
    `$installerPath = '${psInstaller}'`,
    `$installDir = '${psInstallDir}'`,
    `$logPath = '${psLogPath}'`,
    `$serverPid = ${serverPid}`,
    `$requireElevation = $${requireElevation ? 'true' : 'false'}`,
    'try {',
    '  if ($serverPid -gt 0) {',
    '    Start-Sleep -Milliseconds 900',
    '  }',
    '  $elapsedMs = 0',
    '  while ($elapsedMs -lt 8000) {',
    '    $remaining = @()',
    '    try {',
    '      if ($installDir) {',
    '        $dirPrefix = $installDir.TrimEnd("\\") + "\\"',
    '        $cimProcs = Get-CimInstance -ClassName Win32_Process -ErrorAction SilentlyContinue | Where-Object {',
    '          $_.ProcessId -ne $PID -and $_.ExecutablePath -and $_.ExecutablePath.StartsWith($dirPrefix, [System.StringComparison]::OrdinalIgnoreCase)',
    '        }',
    '        if ($cimProcs) { $remaining += @($cimProcs | ForEach-Object { [int]$_.ProcessId }) }',
    '      }',
    '    } catch {}',
    "    $named = Get-Process -Name 'TRGVC Studio' -ErrorAction SilentlyContinue",
    '    if ($named) { $remaining += @($named | ForEach-Object { [int]$_.Id }) }',
    '    $uniquePids = @($remaining | Where-Object { $_ -gt 0 -and $_ -ne $PID } | Select-Object -Unique)',
    '    if ($uniquePids.Count -eq 0) { break }',
    '    if ($elapsedMs -ge 2500) {',
    '      foreach ($rp in $uniquePids) {',
    '        try { Stop-Process -Id $rp -Force -ErrorAction SilentlyContinue } catch {}',
    '      }',
    '    }',
    '    Start-Sleep -Milliseconds 300',
    '    $elapsedMs += 300',
    '  }',
    "  $nsisArgs = '/S --updated --force-run'",
    '  if ($installDir) {',
    "    $nsisArgs = '/S --updated --force-run /D=' + $installDir",
    '  }',
    '  $installStartUtc = [DateTime]::UtcNow',
    '  $exitCode = -1',
    '  $userCancelled = $false',
    '  try {',
    '    if ($requireElevation) {',
    '      $p = Start-Process -FilePath $installerPath -ArgumentList $nsisArgs -Verb RunAs -Wait -PassThru',
    '    } else {',
    '      $p = Start-Process -FilePath $installerPath -ArgumentList $nsisArgs -Wait -PassThru',
    '    }',
    '    if ($null -ne $p) { $exitCode = [int]$p.ExitCode }',
    '  } catch {',
    "    if ($_.Exception.Message -match 'cancel|1223') { $userCancelled = $true }",
    '    $exitCode = -1',
    '  }',
    '  $waitMs = 0',
    '  while ($waitMs -lt 90000) {',
    '    $inner = Get-CimInstance -ClassName Win32_Process -ErrorAction SilentlyContinue | Where-Object {',
    '      $_.ProcessId -ne $PID -and (($_.ExecutablePath -and $_.ExecutablePath.Equals($installerPath, [System.StringComparison]::OrdinalIgnoreCase)) -or ($_.Name -eq "old-uninstaller.exe"))',
    '    }',
    '    if (-not $inner) { break }',
    '    Start-Sleep -Milliseconds 500',
    '    $waitMs += 500',
    '  }',
    '  if ($logPath) {',
    '    try {',
    '      $dir = Split-Path -Path $logPath -Parent',
    '      if ($dir -and -not (Test-Path -LiteralPath $dir)) { New-Item -ItemType Directory -Path $dir -Force | Out-Null }',
    '      Add-Content -LiteralPath $logPath -Value ("[" + [DateTime]::UtcNow.ToString("o") + "] Server-triggered NSIS exitCode=" + $exitCode) -Encoding UTF8',
    '    } catch {}',
    '  }',
    '  if ($exitCode -ne 0) {',
    '    if (-not $userCancelled) {',
    '      try { Start-Process -FilePath $installerPath } catch {}',
    '    }',
    '    exit 0',
    '  }',
    '  $appExePath = ""',
    '  for ($attempt = 0; $attempt -lt 20; $attempt++) {',
    '    if ($installDir) {',
    "      $cand = Join-Path $installDir 'TRGVC Studio.exe'",
    '      if (Test-Path -LiteralPath $cand) { $appExePath = $cand; break }',
    '    }',
    '    if ($env:LOCALAPPDATA) {',
    "      $cand2 = Join-Path (Join-Path $env:LOCALAPPDATA 'Programs\\TRGVC Studio') 'TRGVC Studio.exe'",
    '      if (Test-Path -LiteralPath $cand2) { $appExePath = $cand2; break }',
    '    }',
    '    Start-Sleep -Milliseconds 500',
    '  }',
    '  Start-Sleep -Milliseconds 2500',
    "  $freshRunning = $false",
    "  $procs = Get-Process -Name 'TRGVC Studio' -ErrorAction SilentlyContinue",
    '  foreach ($pr in $procs) {',
    '    try { if ($pr.StartTime.ToUniversalTime() -ge $installStartUtc.AddSeconds(-2)) { $freshRunning = $true } } catch { $freshRunning = $true }',
    '  }',
    '  if (-not $freshRunning -and $appExePath) {',
    '    $workDir = Split-Path -Path $appExePath -Parent',
    '    try { Start-Process -FilePath $appExePath -WorkingDirectory $workDir -ArgumentList "--updated" } catch {}',
    '  }',
    '} finally {',
    '  try {',
    '    $self = $MyInvocation.MyCommand.Path',
    '    if ($self -and (Test-Path -LiteralPath $self)) { Remove-Item -LiteralPath $self -Force -ErrorAction SilentlyContinue }',
    '  } catch {}',
    '}',
    '',
  ].join('\r\n');
}

