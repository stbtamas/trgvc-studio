'use strict';

const path = require('node:path');

const ALLOWED_AUTH_HOSTS = new Set([
  'google.com',
  'accounts.google.com',
  'accounts.youtube.com',
  'apis.google.com',
  'consent.google.com',
  'myaccount.google.com',
  'gds.google.com',
  'ogs.google.com',
  'www.google.com',
  'ssl.gstatic.com',
  'www.gstatic.com',
  'securetoken.googleapis.com',
  'identitytoolkit.googleapis.com',
]);

const ALLOWED_AUTH_SUFFIXES = [
  '.google.com',
  '.youtube.com',
  '.gstatic.com',
  '.googleapis.com',
  '.firebaseapp.com',
  '.web.app',
  '.googleusercontent.com',
  '.recaptcha.net',
];

// Matches legitimate regional Google sign-in domains (e.g. accounts.google.hu, accounts.google.co.uk, google.de)
const REGIONAL_GOOGLE_HOST_RE = /^(?:[a-z0-9-]+\.)*google\.(?:[a-z]{2,3}|co\.[a-z]{2}|com\.[a-z]{2})$/i;

const ALLOWED_GITHUB_UPDATE_HOSTS = new Set([
  'github.com',
  'api.github.com',
  'objects.githubusercontent.com',
  'release-assets.githubusercontent.com',
  'github-releases.githubusercontent.com',
  'codeload.github.com',
  'uploads.github.com',
  'raw.githubusercontent.com',
]);

const GITHUB_API_AUTH_HOSTS = new Set(['github.com', 'api.github.com']);

const ALLOWED_WINDOW_ACTIONS = new Set([
  'minimize',
  'maximize',
  'close',
  'toggle-fullscreen',
  'reload',
  'focus',
]);

const ALLOWED_APP_FOLDERS = new Set(['install', 'logs']);

/**
 * Validates that a frame URL belongs strictly to the local embedded studio server origin.
 */
function isAllowedAppOrigin(rawUrl, expectedPort) {
  if (typeof rawUrl !== 'string' || !rawUrl) return false;
  if (!Number.isInteger(expectedPort) || expectedPort <= 0 || expectedPort > 65535) {
    return false;
  }
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:') return false;
    const host = parsed.hostname.toLowerCase();
    if (host !== 'localhost' && host !== '127.0.0.1') return false;
    const port = parsed.port ? Number(parsed.port) : 80;
    return port === expectedPort;
  } catch {
    return false;
  }
}

/**
 * Validates whether a popup URL is an allowed Firebase / Google OAuth sign-in popup.
 */
function isAllowedAuthPopupUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl) return false;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    if (parsed.username || parsed.password) return false;
    const host = parsed.hostname.toLowerCase();
    if (ALLOWED_AUTH_HOSTS.has(host)) return true;
    if (REGIONAL_GOOGLE_HOST_RE.test(host)) return true;
    return ALLOWED_AUTH_SUFFIXES.some(
      (suffix) => host.endsWith(suffix) && host.length > suffix.length
    );
  } catch {
    return false;
  }
}

/**
 * Firebase signInWithPopup opens an initial `about:blank` (or empty) window synchronously
 * before navigating it to `https://<project>.firebaseapp.com/__/auth/handler`.
 * Pair this check with a `will-navigate` guard on the child window restricting subsequent
 * navigations strictly to `isAllowedAuthPopupUrl` or `isAllowedAppOrigin`.
 */
function isAllowedAuthPopupInitialUrl(rawUrl) {
  if (rawUrl === '' || rawUrl === 'about:blank') return true;
  return isAllowedAuthPopupUrl(rawUrl);
}

/**
 * Strips the Electron token from Chromium's User-Agent so Google OAuth popups
 * do not reject sign-in with HTTP 403 `disallowed_useragent`.
 */
function sanitizeElectronUserAgentForGoogleAuth(rawUa) {
  const ua = typeof rawUa === 'string' ? rawUa : '';
  return ua
    .replace(/\sElectron\/[^\s]+/gi, '')
    .replace(/\strgvc-studio\/[^\s]+/gi, '')
    .replace(/\svexora-studio\/[^\s]+/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/**
 * Removes Electron / custom app tokens from Chromium Client Hints headers
 * (`Sec-CH-UA`, `Sec-CH-UA-Full-Version-List`) so Google OAuth does not reject
 * desktop sign-in with HTTP 403 `disallowed_useragent`.
 */
function sanitizeSecChUaForGoogleAuth(rawHeader, chromeVersion = '136') {
  const versionMatch = String(chromeVersion || '136').match(/^\d+/);
  const major = versionMatch ? versionMatch[0] : '136';
  const fallback = `"Chromium";v="${major}", "Google Chrome";v="${major}", "Not.A/Brand";v="99"`;
  if (typeof rawHeader !== 'string' || !rawHeader.trim()) {
    return fallback;
  }
  const filtered = rawHeader
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part && !/electron|trgvc|vexora/i.test(part));
  if (filtered.length === 0) {
    return fallback;
  }
  const hasChrome = filtered.some((part) => /"Google Chrome"/i.test(part));
  if (!hasChrome) {
    filtered.push(`"Google Chrome";v="${major}"`);
  }
  return filtered.join(', ');
}

function isAllowedTitleBarTheme(theme) {
  return theme === 'dark' || theme === 'light';
}

/**
 * Validates whether an update download or API URL belongs strictly to HTTPS GitHub hosts
 * (including GitHub Release CDN redirects under *.githubusercontent.com).
 */
function isAllowedGithubUpdateUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl) return false;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    if (parsed.username || parsed.password) return false;
    if (parsed.port && parsed.port !== '443') return false;
    const host = parsed.hostname.toLowerCase();
    if (ALLOWED_GITHUB_UPDATE_HOSTS.has(host)) return true;
    return host.endsWith('.githubusercontent.com') && host.length > '.githubusercontent.com'.length;
  } catch {
    return false;
  }
}

/**
 * Returns true only when an Authorization header (GITHUB_TOKEN) should be attached.
 * Never send GitHub Bearer tokens to redirected CDN/object-storage hosts (*.githubusercontent.com),
 * which causes both credential exposure and Azure/S3 HTTP 400/403 rejections.
 */
function shouldSendGithubAuthHeader(rawUrl) {
  if (!isAllowedGithubUpdateUrl(rawUrl)) return false;
  try {
    const parsed = new URL(rawUrl);
    return GITHUB_API_AUTH_HOSTS.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

/**
 * Validates external URLs opened via shell.openExternal (strictly HTTPS only).
 */
function isSafeExternalUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl) return false;
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Allows shell.openExternal to open ONLY the local loopback desktop Google OAuth
 * handoff URL in the user's real system browser (Chrome / Edge / Firefox).
 */
function isAllowedLocalDesktopAuthUrl(rawUrl, expectedPort) {
  if (typeof rawUrl !== 'string' || !rawUrl) return false;
  if (!Number.isInteger(expectedPort) || expectedPort <= 0 || expectedPort > 65535) {
    return false;
  }
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:') return false;
    if (parsed.username || parsed.password) return false;
    const host = parsed.hostname.toLowerCase();
    if (host !== 'localhost' && host !== '127.0.0.1') return false;
    const port = parsed.port ? Number(parsed.port) : 80;
    if (port !== expectedPort) return false;
    if (parsed.pathname !== '/') return false;
    if (parsed.searchParams.get('desktopGoogleAuth') !== '1') return false;
    const state = parsed.searchParams.get('state') || '';
    return /^[a-f0-9]{32,128}$/i.test(state);
  } catch {
    return false;
  }
}

/**
 * Strips directory components, control chars, and invalid Windows filename chars.
 */
function sanitizeSaveFilename(rawName, fallbackName = 'trgvc-export.bin') {
  const fallback = String(fallbackName || 'trgvc-export.bin');
  if (typeof rawName !== 'string' || !rawName.trim()) return fallback;
  const base = path.basename(rawName.replace(/\\/g, '/'));
  const cleaned = base
    .replace(/[\x00-\x1f\x7f<>:"/\\|?*]/g, '_')
    .replace(/^\.+/, '')
    .trim()
    .slice(0, 180);
  if (!cleaned || cleaned === '.' || cleaned === '..') return fallback;
  return cleaned;
}

/**
 * Resolves an allowlisted desktop app folder and enforces path confinement within installDir.
 */
function resolveAllowedAppFolder(folderKey, installDir) {
  if (!ALLOWED_APP_FOLDERS.has(folderKey)) return null;
  if (typeof installDir !== 'string' || !installDir.trim()) return null;
  const base = path.resolve(installDir);
  if (folderKey === 'install') return base;
  const target = path.resolve(base, 'logs');
  if (target !== base && !target.startsWith(base + path.sep)) {
    return null;
  }
  return target;
}

function isAllowedWindowAction(action) {
  return typeof action === 'string' && ALLOWED_WINDOW_ACTIONS.has(action);
}

/**
 * Validates and normalizes a Windows installation directory path for NSIS `/D=`
 * and PowerShell updater script handoff. Rejects control characters, quotes,
 * backticks, and `$` expansion triggers to prevent command or argument injection.
 */
function sanitizeWindowsInstallDir(installDir) {
  if (typeof installDir !== 'string') return '';
  const cleaned = installDir.trim().replace(/[\\/]+$/, '');
  if (!cleaned) return '';
  if (/[\x00-\x1f\x7f"`$]/.test(cleaned)) return '';
  if (!/^[a-zA-Z]:[\\/]/.test(cleaned)) return '';
  return cleaned;
}

/**
 * Escapes a string for safe embedding inside a PowerShell single-quoted literal (`'...'`).
 * Single-quoted literals in PowerShell never expand `$variables` or backticks.
 */
function escapePowerShellSingleQuoted(raw) {
  return String(raw || '')
    .replace(/[\r\n\x00]/g, '')
    .replace(/'/g, "''");
}

/**
 * Builds NSIS command-line arguments for a silent in-place Windows update that:
 * - Skips the full reinstall wizard (`/S`)
 * - Signals an in-place upgrade (`--updated`) so shortcuts, pinned icons, and AppData stay intact
 * - Automatically relaunches TRGVC Studio when finished (`--force-run`)
 * - Targets the existing installation folder (`/D=<installDir>`, must be last & unquoted per NSIS)
 */
function buildSilentInPlaceNsisArgs(installDir) {
  const args = ['/S', '--updated', '--force-run'];
  const cleaned = sanitizeWindowsInstallDir(installDir);
  if (cleaned) {
    args.push(`/D=${cleaned}`);
  }
  return args;
}

/**
 * Builds the exact single-string command line passed verbatim to NSIS via Windows `CreateProcess`.
 * Per the NSIS specification, `/D=<path with spaces>` MUST be the final argument and MUST NOT
 * be wrapped in double quotes (Node `spawn` and PowerShell array `-ArgumentList @(...)` quote
 * arguments containing spaces, causing NSIS to ignore or reject `/D=`).
 */
function buildWindowsNsisVerbatimArgString(installDir) {
  const cleaned = sanitizeWindowsInstallDir(installDir);
  if (!cleaned) {
    return '/S --updated --force-run';
  }
  return `/S --updated --force-run /D=${cleaned}`;
}

/**
 * Generates a detached Windows PowerShell 5.1-compatible in-place updater watchdog script that:
 * 1. Waits cleanly for the running Electron app & embedded server PIDs to exit so zero files
 *    in the installation directory remain locked before NSIS starts overwriting `app.asar`.
 * 2. Launches `setup.exe` with a verbatim, unquoted `/S --updated --force-run /D=<installDir>`
 *    argument string (and `-Verb RunAs` when the install folder requires UAC elevation).
 * 3. Falls back to launching `setup.exe` interactively if silent mode returns a non-zero exit code
 *    (unless the user explicitly cancelled the UAC prompt).
 * 4. Guarantees `TRGVC Studio.exe` relaunches into the upgraded version if NSIS did not already
 *    relaunch it, preserving the user's profile, login, and taskbar/desktop icon.
 * 5. Self-deletes the temporary script on completion and logs diagnostics to `updater.log`.
 */
function buildWindowsInPlaceUpdaterScript(options) {
  const opts = options && typeof options === 'object' ? options : {};
  const installerPath = typeof opts.installerPath === 'string' ? opts.installerPath.trim() : '';
  if (!installerPath || /[\x00-\x1f\x7f]/.test(installerPath) || !/^[a-zA-Z]:[\\/]/.test(installerPath)) {
    throw new Error('Invalid Windows installer path for updater watchdog script.');
  }

  const installDir = sanitizeWindowsInstallDir(opts.installDir || '');
  const logPath =
    typeof opts.logPath === 'string' && !/[\x00-\x1f\x7f]/.test(opts.logPath)
      ? opts.logPath.trim()
      : '';
  const appExeName = sanitizeSaveFilename(opts.appExeName || 'TRGVC Studio.exe', 'TRGVC Studio.exe');
  const appProcName = appExeName.replace(/\.exe$/i, '');
  const parentPid =
    Number.isInteger(opts.parentPid) && opts.parentPid > 0 && opts.parentPid < 2147483647
      ? opts.parentPid
      : 0;
  const serverPid =
    Number.isInteger(opts.serverPid) && opts.serverPid > 0 && opts.serverPid < 2147483647
      ? opts.serverPid
      : 0;
  const requireElevation = Boolean(opts.requireElevation);

  const psInstaller = escapePowerShellSingleQuoted(installerPath);
  const psInstallDir = escapePowerShellSingleQuoted(installDir);
  const psLogPath = escapePowerShellSingleQuoted(logPath);
  const psAppExeName = escapePowerShellSingleQuoted(appExeName);
  const psAppProcName = escapePowerShellSingleQuoted(appProcName);

  const lines = [
    "$ErrorActionPreference = 'Continue'",
    `$installerPath = '${psInstaller}'`,
    `$installDir = '${psInstallDir}'`,
    `$logPath = '${psLogPath}'`,
    `$appExeName = '${psAppExeName}'`,
    `$appProcName = '${psAppProcName}'`,
    `$parentPid = ${parentPid}`,
    `$serverPid = ${serverPid}`,
    `$requireElevation = $${requireElevation ? 'true' : 'false'}`,
    '',
    'function Write-UpdaterLog([string]$msg) {',
    '  if (-not $logPath) { return }',
    '  try {',
    '    $dir = Split-Path -Path $logPath -Parent',
    '    if ($dir -and -not (Test-Path -LiteralPath $dir)) {',
    '      New-Item -ItemType Directory -Path $dir -Force | Out-Null',
    '    }',
    '    $ts = [DateTime]::UtcNow.ToString("o")',
    '    Add-Content -LiteralPath $logPath -Value "[$ts] $msg" -Encoding UTF8',
    '  } catch {}',
    '}',
    '',
    'function Wait-ForPidExit([int]$targetPid, [string]$label) {',
    '  if ($targetPid -le 0) { return }',
    '  $elapsedMs = 0',
    '  while ($elapsedMs -lt 8000) {',
    '    $proc = Get-Process -Id $targetPid -ErrorAction SilentlyContinue',
    '    if ($null -eq $proc) { return }',
    '    if ($elapsedMs -eq 4000) {',
    '      Write-UpdaterLog "Forcing straggler $label (PID $targetPid) to close so files unlock."',
    '      try { Stop-Process -Id $targetPid -Force -ErrorAction SilentlyContinue } catch {}',
    '    }',
    '    Start-Sleep -Milliseconds 250',
    '    $elapsedMs += 250',
    '  }',
    '}',
    '',
    'function Wait-ForAllAppProcessesExit() {',
    '  $elapsedMs = 0',
    '  while ($elapsedMs -lt 10000) {',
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
    '    try {',
    '      $named = Get-Process -Name $appProcName -ErrorAction SilentlyContinue',
    '      if ($named) { $remaining += @($named | ForEach-Object { [int]$_.Id }) }',
    '    } catch {}',
    '    $uniquePids = @($remaining | Where-Object { $_ -gt 0 -and $_ -ne $PID } | Select-Object -Unique)',
    '    if ($uniquePids.Count -eq 0) { return }',
    '    if ($elapsedMs -ge 3000) {',
    '      Write-UpdaterLog ("Stopping remaining app processes blocking install dir: " + ($uniquePids -join ","))',
    '      foreach ($rp in $uniquePids) {',
    '        try { Stop-Process -Id $rp -Force -ErrorAction SilentlyContinue } catch {}',
    '      }',
    '    }',
    '    Start-Sleep -Milliseconds 300',
    '    $elapsedMs += 300',
    '  }',
    '}',
    '',
    'function Wait-ForInstallerTreeComplete([string]$exeFullPath) {',
    '  $installerName = [System.IO.Path]::GetFileName($exeFullPath)',
    '  $waitMs = 0',
    '  while ($waitMs -lt 90000) {',
    '    $activeInstaller = $null',
    '    try {',
    '      $activeInstaller = Get-CimInstance -ClassName Win32_Process -ErrorAction SilentlyContinue | Where-Object {',
    '        $_.ProcessId -ne $PID -and (',
    '          ($_.ExecutablePath -and $_.ExecutablePath.Equals($exeFullPath, [System.StringComparison]::OrdinalIgnoreCase)) -or',
    '          ($_.Name -and $_.Name.Equals("old-uninstaller.exe", [System.StringComparison]::OrdinalIgnoreCase)) -or',
    '          ($installerName -and $_.Name -and $_.Name.Equals($installerName, [System.StringComparison]::OrdinalIgnoreCase) -and $_.CommandLine -match "--updated")',
    '        )',
    '      }',
    '    } catch {}',
    '    if (-not $activeInstaller) { return }',
    '    Start-Sleep -Milliseconds 500',
    '    $waitMs += 500',
    '  }',
    '}',
    '',
    'function Resolve-InstalledAppExePath() {',
    '  $candidates = @()',
    '  if ($installDir) { $candidates += (Join-Path $installDir $appExeName) }',
    '  foreach ($regRoot in @("HKCU:", "HKLM:")) {',
    '    try {',
    '      $regKey = Get-ChildItem -Path "$regRoot\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall" -ErrorAction SilentlyContinue | Where-Object {',
    '        $_.PSChildName -match "trgvc" -or (Get-ItemProperty -LiteralPath $_.PSPath -ErrorAction SilentlyContinue).DisplayName -match "TRGVC Studio"',
    '      } | Select-Object -First 1',
    '      if ($regKey) {',
    '        $loc = (Get-ItemProperty -LiteralPath $regKey.PSPath -ErrorAction SilentlyContinue).InstallLocation',
    '        if ($loc) { $candidates += (Join-Path $loc.TrimEnd("\\") $appExeName) }',
    '      }',
    '    } catch {}',
    '  }',
    '  if ($env:LOCALAPPDATA) {',
    '    $candidates += (Join-Path (Join-Path $env:LOCALAPPDATA "Programs\\TRGVC Studio") $appExeName)',
    '  }',
    '  foreach ($cand in ($candidates | Select-Object -Unique)) {',
    '    if ($cand -and (Test-Path -LiteralPath $cand)) { return $cand }',
    '  }',
    '  return ""',
    '}',
    '',
    'function Test-FreshAppRunning([DateTime]$sinceUtc) {',
    '  try {',
    '    $procs = Get-Process -Name $appProcName -ErrorAction SilentlyContinue',
    '    foreach ($pr in $procs) {',
    '      try {',
    '        if ($pr.StartTime.ToUniversalTime() -ge $sinceUtc.AddSeconds(-2)) {',
    '          return $true',
    '        }',
    '      } catch { return $true }',
    '    }',
    '  } catch {}',
    '  return $false',
    '}',
    '',
    'try {',
    '  Write-UpdaterLog "Starting TRGVC Studio in-place update handoff."',
    '  Wait-ForPidExit -targetPid $parentPid -label "desktop-shell"',
    '  Wait-ForPidExit -targetPid $serverPid -label "embedded-server"',
    '  Wait-ForAllAppProcessesExit',
    '  Start-Sleep -Milliseconds 500',
    '',
    '  if (-not (Test-Path -LiteralPath $installerPath)) {',
    '    Write-UpdaterLog "Installer file missing at $installerPath"',
    '    exit 1',
    '  }',
    '',
    "  $nsisArgs = '/S --updated --force-run'",
    '  if ($installDir) {',
    "    $nsisArgs = '/S --updated --force-run /D=' + $installDir",
    '  }',
    '  Write-UpdaterLog "Running NSIS silent upgrade: $nsisArgs (elevated=$requireElevation)"',
    '  $installStartUtc = [DateTime]::UtcNow',
    '',
    '  $exitCode = -1',
    '  $userCancelledUac = $false',
    '  try {',
    '    if ($requireElevation) {',
    '      $p = Start-Process -FilePath $installerPath -ArgumentList $nsisArgs -Verb RunAs -Wait -PassThru',
    '    } else {',
    '      $p = Start-Process -FilePath $installerPath -ArgumentList $nsisArgs -Wait -PassThru',
    '    }',
    '    if ($null -ne $p) { $exitCode = [int]$p.ExitCode }',
    '  } catch {',
    '    $errMsg = $_.Exception.Message',
    '    Write-UpdaterLog "Silent installer launch threw: $errMsg"',
    "    if ($errMsg -match 'cancel|1223') { $userCancelledUac = $true }",
    '    $exitCode = -1',
    '  }',
    '',
    '  Wait-ForInstallerTreeComplete -exeFullPath $installerPath',
    '  Write-UpdaterLog "Silent installer finished with exitCode=$exitCode"',
    '',
    '  if ($exitCode -ne 0) {',
    '    if (-not $userCancelledUac) {',
    '      Write-UpdaterLog "Falling back to interactive installer window."',
    '      try { Start-Process -FilePath $installerPath } catch {}',
    '    }',
    '    exit 0',
    '  }',
    '',
    '  # Give NSIS StartApp a brief window to launch, then verify & actively relaunch if needed',
    '  $readyExe = ""',
    '  for ($attempt = 0; $attempt -lt 20; $attempt++) {',
    '    $readyExe = Resolve-InstalledAppExePath',
    '    if ($readyExe) { break }',
    '    Start-Sleep -Milliseconds 500',
    '  }',
    '',
    '  Start-Sleep -Milliseconds 2500',
    '  if (-not (Test-FreshAppRunning -sinceUtc $installStartUtc) -and $readyExe) {',
    '    $workDir = Split-Path -Path $readyExe -Parent',
    '    Write-UpdaterLog "Relaunching upgraded desktop app: $readyExe"',
    '    try { Start-Process -FilePath $readyExe -WorkingDirectory $workDir -ArgumentList "--updated" } catch {}',
    '    Start-Sleep -Milliseconds 2000',
    '    if (-not (Test-FreshAppRunning -sinceUtc $installStartUtc)) {',
    '      Write-UpdaterLog "Retrying desktop app relaunch after brief settle delay."',
    '      try { Start-Process -FilePath $readyExe -WorkingDirectory $workDir } catch {}',
    '    }',
    '  }',
    '} finally {',
    '  try {',
    '    $scriptSelf = $MyInvocation.MyCommand.Path',
    '    if ($scriptSelf -and (Test-Path -LiteralPath $scriptSelf)) {',
    '      Remove-Item -LiteralPath $scriptSelf -Force -ErrorAction SilentlyContinue',
    '    }',
    '  } catch {}',
    '}',
  ];

  return lines.join('\r\n') + '\r\n';
}

/**
 * Returns ONLY volatile Chromium cache storages safe to clear on app exit.
 * Intentionally excludes `localstorage`, `indexdb` (Firebase Auth login tokens),
 * `cookies`, and `serviceworkers` so users never get signed out across restarts or updates.
 */
function getPreservedDesktopQuitStorages() {
  return ['cachestorage', 'shadercache'];
}

/**
 * Returns volatile cache + service-worker storages to flush ONCE right after an app version
 * upgrade so newly installed `dist/` assets are never shadowed by an older Workbox Service Worker.
 * Still strictly excludes `localstorage`, `indexdb`, and `cookies` so Firebase Auth login persists.
 */
function getPostUpdateCacheClearStorages() {
  return ['serviceworkers', 'cachestorage', 'shadercache'];
}

module.exports = {
  isAllowedAppOrigin,
  isAllowedAuthPopupUrl,
  isAllowedAuthPopupInitialUrl,
  sanitizeElectronUserAgentForGoogleAuth,
  sanitizeSecChUaForGoogleAuth,
  isAllowedTitleBarTheme,
  isAllowedGithubUpdateUrl,
  shouldSendGithubAuthHeader,
  isSafeExternalUrl,
  isAllowedLocalDesktopAuthUrl,
  sanitizeSaveFilename,
  resolveAllowedAppFolder,
  isAllowedWindowAction,
  sanitizeWindowsInstallDir,
  escapePowerShellSingleQuoted,
  buildSilentInPlaceNsisArgs,
  buildWindowsNsisVerbatimArgString,
  buildWindowsInPlaceUpdaterScript,
  getPreservedDesktopQuitStorages,
  getPostUpdateCacheClearStorages,
};
