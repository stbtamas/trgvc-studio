'use strict';

const { app, BrowserWindow, Menu, dialog, ipcMain, session, shell } = require('electron');
const { spawn, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const net = require('node:net');
const path = require('node:path');
const {
  isAllowedAppOrigin,
  isAllowedAuthPopupUrl,
  isAllowedAuthPopupInitialUrl,
  sanitizeElectronUserAgentForGoogleAuth,
  sanitizeSecChUaForGoogleAuth,
  isAllowedTitleBarTheme,
  isAllowedGithubUpdateUrl,
  shouldSendGithubAuthHeader,
  isAllowedWindowAction,
  isSafeExternalUrl,
  isAllowedLocalDesktopAuthUrl,
  resolveAllowedAppFolder,
  sanitizeSaveFilename,
  buildSilentInPlaceNsisArgs,
  buildWindowsInPlaceUpdaterScript,
  getPreservedDesktopQuitStorages,
  getPostUpdateCacheClearStorages,
} = require('./desktopSecurity.cjs');
const https = require('node:https');
const os = require('node:os');

const APP_DISPLAY_NAME = 'TRGVC Studio';
const APP_USER_MODEL_ID = 'com.trgvc.studio';
const MAX_IPC_SAVE_BYTES = 250 * 1024 * 1024; // 250 MB safety bound for direct IPC save dialogs

// Safe hardware GPU & HEVC acceleration flags for native desktop rendering.
// Force the dedicated discrete GPU on dual-GPU laptops and disable Chromium timer/background
// throttling so multi-worker 4K exports saturate the GPU even when minimized.
app.commandLine.appendSwitch('ignore-gpu-blocklist');
app.commandLine.appendSwitch('force_high_performance_gpu');
app.commandLine.appendSwitch('enable-gpu-rasterization');
app.commandLine.appendSwitch('enable-accelerated-2d-canvas');
app.commandLine.appendSwitch('enable-zero-copy');
app.commandLine.appendSwitch('enable-accelerated-video-encode');
app.commandLine.appendSwitch('enable-gpu-memory-buffer-video-frames');
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-background-timer-throttling');
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
app.commandLine.appendSwitch('js-flags', '--max-old-space-size=4096 --expose-gc');
const platformGpuFeatures =
  process.platform === 'win32'
    ? 'PlatformHEVCEncoderSupport,MediaFoundationHardwareVideoEncoder,CanvasOopRasterization'
    : process.platform === 'darwin'
      ? 'PlatformHEVCEncoderSupport,VideoToolboxHardwareVideoEncoder,CanvasOopRasterization'
      : 'PlatformHEVCEncoderSupport,VaapiVideoDecoder,VaapiVideoEncoder,CanvasOopRasterization';
app.commandLine.appendSwitch('enable-features', platformGpuFeatures);
// Prevent Windows Hello / Passkey / FedCM native dialog crashes inside Electron child OAuth popups
// right after entering an email address on accounts.google.com.
app.commandLine.appendSwitch(
  'disable-features',
  'WebAuthentication,FedCm,AutofillServerCommunication'
);

if (process.platform === 'win32') {
  app.setAppUserModelId(APP_USER_MODEL_ID);
}

// Single-instance lock so clicking the desktop icon focuses the active native window.
// Right after a silent in-place update (--updated), retry briefly in case the exiting
// previous instance is still releasing Chromium's singleton lockfile on Windows.
const IS_POST_UPDATE_LAUNCH = process.argv.some((arg) => arg === '--updated' || arg === '--force-run');
function acquireSingleInstanceLockWithRetry() {
  if (app.requestSingleInstanceLock()) return true;
  if (!IS_POST_UPDATE_LAUNCH) return false;
  const sleepBuf = new Int32Array(new SharedArrayBuffer(4));
  for (let attempt = 0; attempt < 8; attempt += 1) {
    try {
      Atomics.wait(sleepBuf, 0, 0, 350);
    } catch {
      // Ignore Atomics fallback
    }
    if (app.requestSingleInstanceLock()) return true;
  }
  return false;
}

const gotSingleInstanceLock = acquireSingleInstanceLockWithRetry();
if (!gotSingleInstanceLock) {
  app.quit();
  process.exit(0);
}

const APP_ROOT_DIR = path.resolve(__dirname, '..');

function resolveUnpackedAppRoot() {
  const unpacked = APP_ROOT_DIR.replace(/app\.asar([\\/]?)$/i, 'app.asar.unpacked$1');
  if (unpacked !== APP_ROOT_DIR && fs.existsSync(unpacked)) {
    return unpacked;
  }
  return APP_ROOT_DIR;
}

function resolveInstallRootDir() {
  // Packaged layout: <InstallDir>/resources/app(.asar)/electron/main.cjs
  const parentName = path.basename(path.dirname(APP_ROOT_DIR)).toLowerCase();
  if (parentName === 'resources') {
    return path.resolve(APP_ROOT_DIR, '..', '..');
  }
  return APP_ROOT_DIR;
}

const UNPACKED_APP_ROOT_DIR = resolveUnpackedAppRoot();
const INSTALL_ROOT_DIR = resolveInstallRootDir();
const LOGS_DIR = path.join(INSTALL_ROOT_DIR, 'logs');
const SERVER_BUNDLE_PATH = path.join(UNPACKED_APP_ROOT_DIR, 'dist-desktop', 'server.cjs');
const WINDOW_ICON_PATH = resolveAppIconPath();

let mainWindow = null;
let splashWindow = null;
let serverProcess = null;
let activeServerPort = null;
let isShuttingDown = false;
let isUpdatingInPlace = false;
let rendererCrashTimestamps = [];
let gpuCrashTimestamps = [];

function logDesktopCrashEvent(category, details) {
  try {
    const dir = resolveLogsDir();
    const crashLogPath = path.join(dir, 'desktop-crash.log');
    const line = `[${new Date().toISOString()}] [${category}] ${JSON.stringify(details)}\n`;
    fs.appendFileSync(crashLogPath, line, 'utf8');
  } catch {
    // Ignore log write failure
  }
}

function buildCrashRecoveryDataUrl(port, reason) {
  const safeReason = String(reason || 'renderer-crash').replace(/[<>&"']/g, '');
  const safeUrl = `http://localhost:${port}/?recovered=1&safeExport=1&reason=${encodeURIComponent(safeReason)}`;
  const html = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>${APP_DISPLAY_NAME} — Recovery</title>
<style>
  html, body {
    margin: 0; padding: 0; width: 100%; height: 100%;
    background: #14161b; color: #eceef2;
    font-family: 'Segoe UI Variable Display', 'Segoe UI', system-ui, sans-serif;
    display: flex; align-items: center; justify-content: center;
  }
  .card {
    max-width: 480px; width: 92%; background: #1d2027;
    border: 1px solid rgba(255,255,255,0.12); border-radius: 8px;
    padding: 24px; box-shadow: 0 24px 60px rgba(0,0,0,0.55);
  }
  h1 { margin: 0 0 8px 0; font-size: 16px; color: #f5f7fa; }
  p { margin: 0 0 16px 0; font-size: 13px; color: #a7b0c0; line-height: 1.5; }
  .meta { font-family: Consolas, monospace; font-size: 11px; color: #f59e0b; margin-bottom: 16px; }
  .btn {
    display: inline-block; padding: 9px 16px; border-radius: 4px; border: none;
    background: #2680eb; color: #ffffff; font-size: 13px; font-weight: 600;
    text-decoration: none; cursor: pointer;
  }
  .btn:hover { background: #3b91f5; }
</style>
</head>
<body>
  <div class="card">
    <h1>TRGVC Studio Recovered From Graphics Crash</h1>
    <p>Chromium's graphics or renderer process restarted during a heavy export. Your project, audio track, and lyrics were auto-saved and will be restored immediately in Safe Low-VRAM mode.</p>
    <div class="meta">Reason: ${safeReason}</div>
    <a class="btn" href="${safeUrl}">Restore Project &amp; Reopen Studio</a>
  </div>
</body>
</html>`;
  return `data:text/html;charset=utf-8,${encodeURIComponent(html)}`;
}

function getPlatformDisplayLabel() {
  if (process.platform === 'darwin') return 'macOS Native Desktop';
  if (process.platform === 'linux') return 'Linux Native Desktop';
  return 'Windows Native Desktop';
}

function resolveAppIconPath() {
  const pngCandidates = [
    path.join(UNPACKED_APP_ROOT_DIR, 'build-resources', '512x512.png'),
    path.join(UNPACKED_APP_ROOT_DIR, 'public', 'pwa-512x512.png'),
    path.join(UNPACKED_APP_ROOT_DIR, 'public', 'pwa-192x192.png'),
    path.join(UNPACKED_APP_ROOT_DIR, 'public', 'assets', 'aistudio', 'logoback_18eb1053.png'),
  ];
  const icoCandidates = [
    path.join(INSTALL_ROOT_DIR, 'resources', 'windows', 'trgvc-studio.ico'),
    path.join(INSTALL_ROOT_DIR, 'windows', 'trgvc-studio.ico'),
    path.join(UNPACKED_APP_ROOT_DIR, 'build-resources', 'icon.ico'),
    path.join(UNPACKED_APP_ROOT_DIR, 'windows', 'trgvc-studio.ico'),
  ];
  const candidates =
    process.platform === 'win32'
      ? [...icoCandidates, ...pngCandidates]
      : [...pngCandidates, ...icoCandidates];
  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate)) return candidate;
    } catch {
      // ignore
    }
  }
  return undefined;
}

function readAppVersion() {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(APP_ROOT_DIR, 'package.json'), 'utf8'));
    return String(pkg.version || '2.1.0');
  } catch {
    return '2.1.0';
  }
}

const APP_VERSION = readAppVersion();

function resolveLogsDir() {
  // Always prefer userData/logs over $INSTDIR/logs so open log handles never lock
  // the install directory during NSIS in-place upgrades on Windows.
  try {
    const userLogsDir = path.join(app.getPath('userData'), 'logs');
    fs.mkdirSync(userLogsDir, { recursive: true });
    fs.accessSync(userLogsDir, fs.constants.W_OK);
    return userLogsDir;
  } catch {
    try {
      fs.mkdirSync(LOGS_DIR, { recursive: true });
      return LOGS_DIR;
    } catch {
      return os.tmpdir();
    }
  }
}

function ensureLogsDir() {
  resolveLogsDir();
}

function checkPortFree(port) {
  return new Promise((resolve) => {
    const tester = net.createServer();
    tester.unref();
    tester.once('error', () => resolve(false));
    tester.once('listening', () => {
      tester.close(() => resolve(true));
    });
    tester.listen(port, '127.0.0.1');
  });
}

function allocateFreeLoopbackPort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.once('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 3000;
      srv.close(() => resolve(port));
    });
  });
}

async function selectDesktopPort() {
  const preferred = Number(process.env.PORT) || 3000;
  if (preferred > 0 && preferred < 65536) {
    // Retry briefly for the preferred stable port so app restarts right after an in-place
    // update keep the exact same http://localhost:3000 origin (preserving Firebase Auth login)
    for (let attempt = 0; attempt < 20; attempt += 1) {
      if (await checkPortFree(preferred)) {
        return preferred;
      }
      await new Promise((r) => setTimeout(r, 125));
    }
  }
  return allocateFreeLoopbackPort();
}

function probeHealth(port) {
  return new Promise((resolve) => {
    const req = http.get(
      {
        hostname: '127.0.0.1',
        port,
        path: '/api/health',
        timeout: 1200,
      },
      (res) => {
        res.resume();
        resolve(res.statusCode === 200);
      }
    );
    req.on('error', () => resolve(false));
    req.on('timeout', () => {
      req.destroy();
      resolve(false);
    });
  });
}

async function waitForServerReady(port, timeoutMs = 20000, getRecentStderr = null) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (serverProcess && serverProcess.exitCode !== null) {
      const tail = typeof getRecentStderr === 'function' ? getRecentStderr() : '';
      const suffix = tail ? `\n\nEngine log:\n${tail}` : '';
      throw new Error(
        `Embedded studio engine exited unexpectedly (code ${serverProcess.exitCode}).${suffix}`
      );
    }
    if (await probeHealth(port)) {
      return;
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error('Timed out waiting for the embedded TRGVC Studio engine to start.');
}

async function startEmbeddedBackend() {
  ensureLogsDir();
  if (!fs.existsSync(SERVER_BUNDLE_PATH)) {
    throw new Error(
      `Desktop server bundle missing (${SERVER_BUNDLE_PATH}). Run "npm run build" before launching the native desktop app.`
    );
  }

  const port = await selectDesktopPort();
  activeServerPort = port;

  const activeLogsDir = resolveLogsDir();
  const outLogPath = path.join(activeLogsDir, 'desktop-server-out.log');
  const errLogPath = path.join(activeLogsDir, 'desktop-server-err.log');
  const outStream = fs.createWriteStream(outLogPath, { flags: 'a' });
  const errStream = fs.createWriteStream(errLogPath, { flags: 'a' });
  outStream.on('error', () => {});
  errStream.on('error', () => {});

  const recentStderrLines = [];

  const userConfigDir = app.getPath('userData');
  try {
    fs.mkdirSync(userConfigDir, { recursive: true });
  } catch {
    // ignore
  }

  const env = {
    ...process.env,
    ELECTRON_RUN_AS_NODE: '1',
    NODE_ENV: 'production',
    HOST: '127.0.0.1',
    PORT: String(port),
    TRGVC_APP_ROOT: UNPACKED_APP_ROOT_DIR,
    TRGVC_ENV_DIR: INSTALL_ROOT_DIR,
    TRGVC_USER_CONFIG_DIR: userConfigDir,
    TRGVC_DESKTOP_RUNTIME: 'electron',
  };

  // Prepend bundled portable FFmpeg binary folder & standard macOS/Linux package manager paths
  // (Finder-launched macOS .app bundles do not inherit ~/.zshrc Homebrew PATH by default)
  const extraBinDirs = [path.join(INSTALL_ROOT_DIR, 'runtime', 'ffmpeg', 'bin')];
  if (process.platform === 'darwin') {
    extraBinDirs.push('/opt/homebrew/bin', '/usr/local/bin', '/opt/local/bin');
  } else if (process.platform === 'linux') {
    extraBinDirs.push('/usr/local/bin', '/usr/bin', '/snap/bin');
  }
  const existingExtraBins = extraBinDirs.filter((dir) => {
    try {
      return fs.existsSync(dir);
    } catch {
      return false;
    }
  });
  if (existingExtraBins.length > 0) {
    env.PATH = `${existingExtraBins.join(path.delimiter)}${path.delimiter}${env.PATH || ''}`;
  }

  // Launch the bundled server inside Electron's built-in Node 22 runtime (zero external Node.js needed!)
  serverProcess = spawn(process.execPath, [SERVER_BUNDLE_PATH], {
    cwd: INSTALL_ROOT_DIR,
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });

  if (serverProcess.stdout) {
    serverProcess.stdout.pipe(outStream);
  }
  if (serverProcess.stderr) {
    serverProcess.stderr.on('data', (chunk) => {
      const text = chunk.toString('utf8');
      for (const line of text.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        recentStderrLines.push(trimmed);
        if (recentStderrLines.length > 25) recentStderrLines.shift();
      }
    });
    serverProcess.stderr.pipe(errStream);
  }

  serverProcess.on('exit', (code, signal) => {
    outStream.end();
    errStream.end();
    serverProcess = null;
    if (!isShuttingDown) {
      logDesktopCrashEvent('embedded-server-exit', { code, signal, port });
      // Automatically restart embedded backend after a brief delay if it exited unexpectedly
      setTimeout(() => {
        if (!isShuttingDown && !serverProcess) {
          void startEmbeddedBackend().catch((err) => {
            logDesktopCrashEvent('embedded-server-restart-failed', {
              message: err instanceof Error ? err.message : String(err),
            });
          });
        }
      }, 1000);
    }
  });

  await waitForServerReady(port, 25000, () => recentStderrLines.join('\n'));
  return port;
}

function stopEmbeddedBackend(options = {}) {
  if (!serverProcess) return;
  const proc = serverProcess;
  serverProcess = null;
  const sync = Boolean(options && options.sync);
  try {
    if (process.platform === 'win32' && proc.pid) {
      if (sync) {
        spawnSync('taskkill', ['/PID', String(proc.pid), '/T', '/F'], {
          stdio: 'ignore',
          windowsHide: true,
          timeout: 4000,
        });
      } else {
        spawn('taskkill', ['/PID', String(proc.pid), '/T', '/F'], {
          stdio: 'ignore',
          windowsHide: true,
        });
      }
    } else {
      proc.kill('SIGTERM');
    }
  } catch {
    try {
      proc.kill();
    } catch {
      // ignore
    }
  }
}

function createSplashWindow() {
  const splash = new BrowserWindow({
    width: 460,
    height: 240,
    frame: false,
    resizable: false,
    movable: true,
    center: true,
    show: true,
    backgroundColor: '#090b0f',
    icon: WINDOW_ICON_PATH,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
    },
  });

  const html = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
  html, body {
    margin: 0; padding: 0; width: 100%; height: 100%;
    background: #0f1116; color: #f3f5f8;
    font-family: 'Segoe UI Variable Display', 'Segoe UI', system-ui, sans-serif;
    display: flex; flex-direction: column; justify-content: center; align-items: center;
    border: 1px solid rgba(255, 255, 255, 0.1); box-sizing: border-box;
    user-select: none; overflow: hidden;
  }
  .brand-row {
    display: flex; align-items: center; gap: 12px; margin-bottom: 12px;
  }
  .vx-tile {
    width: 38px; height: 38px; border-radius: 8px;
    background: #161920; border: 1px solid rgba(59, 130, 246, 0.5); color: #60a5fa;
    display: flex; align-items: center; justify-content: center;
    font-size: 16px; font-weight: 800; letter-spacing: -0.02em;
  }
  .badge {
    font-size: 10px; letter-spacing: 0.14em; text-transform: uppercase;
    color: #7c8598; margin-bottom: 4px; font-weight: 600;
  }
  h1 {
    margin: 0; font-size: 19px; font-weight: 700; letter-spacing: 0.01em;
  }
  p {
    margin: 0 0 20px 0; font-size: 12px; color: #94a3b8;
  }
  .bar {
    width: 260px; height: 3px; background: rgba(255,255,255,0.08);
    border-radius: 2px; overflow: hidden;
  }
  .bar > div {
    width: 42%; height: 100%; background: #3b82f6;
    animation: slide 1.1s ease-in-out infinite;
  }
  @keyframes slide {
    0% { transform: translateX(-100%); }
    100% { transform: translateX(340%); }
  }
</style>
</head>
<body>
  <div class="brand-row">
    <div class="vx-tile">TG</div>
    <div>
      <div class="badge">${getPlatformDisplayLabel()} · v${APP_VERSION}</div>
      <h1>TRGVC Studio</h1>
    </div>
  </div>
  <p>Initializing GPU media &amp; studio workspace engine...</p>
  <div class="bar"><div></div></div>
</body>
</html>`;

  splash.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
  return splash;
}

function buildDesktopMenu() {
  const isMac = process.platform === 'darwin';
  const openAboutDialog = () => {
    if (!mainWindow) return;
    void dialog.showMessageBox(mainWindow, {
      type: 'info',
      title: `About ${APP_DISPLAY_NAME}`,
      message: APP_DISPLAY_NAME,
      detail: [
        `Version: v${APP_VERSION}`,
        `Runtime: ${getPlatformDisplayLabel()} (Electron ${process.versions.electron})`,
        `Engine: Node ${process.versions.node} · Chromium ${process.versions.chrome}`,
        `Install Folder: ${INSTALL_ROOT_DIR}`,
      ].join('\n'),
    });
  };
  const openApiKeyAction = () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('trgvc:open-api-key-modal');
    } else {
      launchApiKeyManager();
    }
  };
  const openUpdateAction = () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('trgvc:open-update-modal');
    }
  };

  const template = [
    ...(isMac
      ? [
          {
            label: APP_DISPLAY_NAME,
            submenu: [
              { label: `About ${APP_DISPLAY_NAME}`, click: openAboutDialog },
              { label: 'Check for GitHub Updates...', click: openUpdateAction },
              { type: 'separator' },
              { label: 'Configure Gemini API Key...', accelerator: 'Cmd+,', click: openApiKeyAction },
              { type: 'separator' },
              { role: 'services' },
              { type: 'separator' },
              { role: 'hide' },
              { role: 'hideOthers' },
              { role: 'unhide' },
              { type: 'separator' },
              { role: 'quit', label: `Quit ${APP_DISPLAY_NAME}` },
            ],
          },
        ]
      : []),
    {
      label: 'File',
      submenu: [
        {
          label: 'Reload Studio',
          accelerator: 'CmdOrCtrl+R',
          click: () => mainWindow?.webContents.reload(),
        },
        { type: 'separator' },
        {
          label: 'Configure Gemini API Key...',
          click: openApiKeyAction,
        },
        {
          label: 'Open Install Folder',
          click: () => {
            const folder = resolveAllowedAppFolder('install', INSTALL_ROOT_DIR);
            if (folder) void shell.openPath(folder);
          },
        },
        {
          label: 'Open Logs Folder',
          click: () => {
            const folder = resolveLogsDir();
            if (folder) void shell.openPath(folder);
          },
        },
        { type: 'separator' },
        isMac ? { role: 'close' } : { role: 'quit', label: 'Exit TRGVC Studio' },
      ],
    },
    {
      label: 'Edit',
      submenu: [
        { role: 'undo' },
        { role: 'redo' },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { role: 'selectAll' },
      ],
    },
    {
      label: 'View',
      submenu: [
        { role: 'togglefullscreen', label: 'Toggle Fullscreen' },
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'toggleDevTools', label: 'Developer Tools' },
      ],
    },
    ...(isMac
      ? [
          {
            label: 'Window',
            submenu: [{ role: 'minimize' }, { role: 'zoom' }, { type: 'separator' }, { role: 'front' }],
          },
        ]
      : []),
    {
      label: 'Help',
      submenu: [
        {
          label: 'Check for GitHub Updates...',
          click: openUpdateAction,
        },
        { type: 'separator' },
        {
          label: `About ${APP_DISPLAY_NAME}`,
          click: openAboutDialog,
        },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function launchApiKeyManager() {
  if (process.platform !== 'win32') return false;
  const installBase = path.resolve(INSTALL_ROOT_DIR);
  const candidates = [
    path.resolve(INSTALL_ROOT_DIR, 'resources', 'windows', 'configure-api-key.ps1'),
    path.resolve(INSTALL_ROOT_DIR, 'windows', 'configure-api-key.ps1'),
  ];
  const scriptPath = candidates.find(
    (candidate) => candidate.startsWith(installBase + path.sep) && fs.existsSync(candidate)
  );
  if (!scriptPath) return false;
  spawn(
    'powershell.exe',
    [
      '-NoProfile',
      '-WindowStyle',
      'Hidden',
      '-ExecutionPolicy',
      'Bypass',
      '-File',
      scriptPath,
      '-InstallDir',
      INSTALL_ROOT_DIR,
    ],
    {
      cwd: INSTALL_ROOT_DIR,
      detached: true,
      stdio: 'ignore',
      windowsHide: true,
    }
  ).unref();
  return true;
}

function broadcastWindowState(win) {
  if (!win || win.isDestroyed()) return;
  win.webContents.send('trgvc:window-state', {
    isMaximized: win.isMaximized(),
    isFullScreen: win.isFullScreen(),
  });
}

function createMainWindow(port) {
  const appUrl = `http://localhost:${port}`;
  const isWin = process.platform === 'win32';
  const isMac = process.platform === 'darwin';

  const win = new BrowserWindow({
    width: 1480,
    height: 920,
    minWidth: 1024,
    minHeight: 680,
    show: false,
    title: APP_DISPLAY_NAME,
    icon: WINDOW_ICON_PATH,
    backgroundColor: '#090b0f',
    autoHideMenuBar: !isMac,
    ...(isWin
      ? {
          titleBarStyle: 'hidden',
          titleBarOverlay: {
            color: '#00000000',
            symbolColor: '#d4dce8',
            height: 44,
          },
        }
      : isMac
        ? {
            titleBarStyle: 'hiddenInset',
            trafficLightPosition: { x: 14, y: 14 },
          }
        : {}),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      spellcheck: false,
      backgroundThrottling: false, // Keep audio visualizer / 60fps canvas renders smooth
    },
  });

  // Strict origin confinement: permit local embedded server + HTTPS Firebase/Google OAuth redirect flows
  win.webContents.on('will-navigate', (event, targetUrl) => {
    if (isAllowedAppOrigin(targetUrl, port) || isAllowedAuthPopupUrl(targetUrl)) {
      return;
    }
    event.preventDefault();
    if (isSafeExternalUrl(targetUrl)) {
      void shell.openExternal(targetUrl);
    }
  });

  // Allow Firebase / Google Auth OAuth popups (including initial about:blank handoff) in isolated child windows
  // Omit `parent: win` on Windows so 2FA dialogs, focus, and window.opener polling work cleanly.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isAllowedAuthPopupInitialUrl(url)) {
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          modal: false,
          width: 520,
          height: 680,
          autoHideMenuBar: true,
          backgroundColor: '#1f1f1f',
          icon: WINDOW_ICON_PATH,
          webPreferences: {
            nodeIntegration: false,
            contextIsolation: true,
            sandbox: true,
            spellcheck: false,
            backgroundThrottling: false,
            disableBlinkFeatures: 'AutomationControlled',
          },
        },
      };
    }
    if (isSafeExternalUrl(url)) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  // Harden every child auth popup: strip Electron token from User-Agent (avoids Google 403 disallowed_useragent),
  // isolate popup renderer crashes so the main studio never crashes, and restrict navigations to auth/local origins
  win.webContents.on('did-create-window', (childWin) => {
    try {
      const cleanUa = sanitizeElectronUserAgentForGoogleAuth(childWin.webContents.getUserAgent());
      if (cleanUa) {
        childWin.webContents.setUserAgent(cleanUa);
      }
    } catch {
      // Ignore UA override errors
    }

    childWin.webContents.on('render-process-gone', (_event, details) => {
      logDesktopCrashEvent('auth-popup-render-process-gone', details);
      try {
        if (!childWin.isDestroyed()) {
          childWin.close();
        }
      } catch {
        // Ignore close error
      }
    });

    const guardAuthNavigation = (event, targetUrl) => {
      if (
        !isAllowedAuthPopupInitialUrl(targetUrl) &&
        !isAllowedAppOrigin(targetUrl, port)
      ) {
        event.preventDefault();
      }
    };

    childWin.webContents.on('will-navigate', guardAuthNavigation);
    childWin.webContents.on('will-redirect', guardAuthNavigation);

    childWin.webContents.setWindowOpenHandler(({ url: nestedUrl }) => {
      if (isAllowedAuthPopupUrl(nestedUrl)) {
        return {
          action: 'allow',
          overrideBrowserWindowOptions: {
            autoHideMenuBar: true,
            webPreferences: {
              nodeIntegration: false,
              contextIsolation: true,
              sandbox: true,
              spellcheck: false,
              disableBlinkFeatures: 'AutomationControlled',
            },
          },
        };
      }
      return { action: 'deny' };
    });
  });

  win.on('maximize', () => broadcastWindowState(win));
  win.on('unmaximize', () => broadcastWindowState(win));
  win.on('enter-full-screen', () => broadcastWindowState(win));
  win.on('leave-full-screen', () => broadcastWindowState(win));

  let windowRevealed = false;
  const revealMainWindow = () => {
    if (windowRevealed || win.isDestroyed()) return;
    windowRevealed = true;
    if (splashWindow && !splashWindow.isDestroyed()) {
      splashWindow.close();
      splashWindow = null;
    }
    win.show();
    win.focus();
    broadcastWindowState(win);
  };

  win.once('ready-to-show', revealMainWindow);

  // Safety fallback so a slow initial paint never leaves the app hidden behind the splash screen
  const revealFallbackTimer = setTimeout(() => {
    revealMainWindow();
  }, 8500);

  let initialLoadRetries = 0;
  win.webContents.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL, isMainFrame) => {
    if (!isMainFrame || isShuttingDown || win.isDestroyed() || errorCode === -3) return;
    logDesktopCrashEvent('did-fail-load', { errorCode, errorDescription, validatedURL, initialLoadRetries });
    if (initialLoadRetries < 6) {
      initialLoadRetries += 1;
      setTimeout(() => {
        if (!isShuttingDown && !win.isDestroyed()) {
          void win.loadURL(appUrl);
        }
      }, 750);
    } else {
      revealMainWindow();
    }
  });

  win.on('closed', () => {
    clearTimeout(revealFallbackTimer);
    mainWindow = null;
  });

  // Auto-recover from Chromium renderer OOM / GPU crashes instead of showing a permanent black window
  win.webContents.on('render-process-gone', (_event, details) => {
    if (isShuttingDown || win.isDestroyed()) return;
    logDesktopCrashEvent('render-process-gone', details);

    const now = Date.now();
    rendererCrashTimestamps = rendererCrashTimestamps.filter((ts) => now - ts < 30_000);
    rendererCrashTimestamps.push(now);

    const reason = details?.reason || 'crashed';
    if (rendererCrashTimestamps.length <= 3) {
      const recoveryUrl = `${appUrl}/?recovered=1&safeExport=1&reason=${encodeURIComponent(reason)}`;
      setTimeout(() => {
        if (!win.isDestroyed()) {
          void win.loadURL(recoveryUrl);
        }
      }, 350);
    } else {
      void win.loadURL(buildCrashRecoveryDataUrl(port, reason));
    }
  });

  win.on('unresponsive', () => {
    if (isShuttingDown || win.isDestroyed()) return;
    logDesktopCrashEvent('window-unresponsive', { port });
    void dialog
      .showMessageBox(win, {
        type: 'warning',
        title: `${APP_DISPLAY_NAME} — Busy Renderer`,
        message: 'TRGVC Studio is temporarily unresponsive.',
        detail:
          'A heavy render or GPU operation paused the interface. You can keep waiting or reload safely — your auto-saved project will be restored automatically.',
        buttons: ['Keep Waiting', 'Reload & Restore Project'],
        defaultId: 0,
        cancelId: 0,
      })
      .then(({ response }) => {
        if (response === 1 && !win.isDestroyed()) {
          void win.loadURL(`${appUrl}/?recovered=1&safeExport=1&reason=unresponsive`);
        }
      })
      .catch(() => undefined);
  });

  void win.loadURL(appUrl);
  return win;
}

function registerIpcHandlers() {
  const assertTrustedSender = (event) => {
    const senderUrl = event?.senderFrame?.url || '';
    if (!activeServerPort || !isAllowedAppOrigin(senderUrl, activeServerPort)) {
      throw new Error('Blocked IPC call from untrusted origin.');
    }
  };

  ipcMain.handle('trgvc:get-desktop-info', (event) => {
    assertTrustedSender(event);
    const ffmpegName = process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg';
    const ffmpegCandidates = [
      path.join(INSTALL_ROOT_DIR, 'runtime', 'ffmpeg', 'bin', ffmpegName),
      ...(process.platform === 'darwin'
        ? ['/opt/homebrew/bin/ffmpeg', '/usr/local/bin/ffmpeg']
        : process.platform === 'linux'
          ? ['/usr/bin/ffmpeg', '/usr/local/bin/ffmpeg']
          : []),
    ];
    return {
      isNativeDesktop: true,
      appName: APP_DISPLAY_NAME,
      appVersion: APP_VERSION,
      platform: process.platform,
      arch: process.arch,
      electronVersion: process.versions.electron || '',
      nodeVersion: process.versions.node || '',
      backendPort: activeServerPort,
      installDir: INSTALL_ROOT_DIR,
      hasBundledFfmpeg: ffmpegCandidates.some((cand) => {
        try {
          return fs.existsSync(cand);
        } catch {
          return false;
        }
      }),
    };
  });

  ipcMain.handle('trgvc:save-file', async (event, payload) => {
    assertTrustedSender(event);
    if (!payload || typeof payload !== 'object') {
      throw new Error('Invalid save payload.');
    }
    const safeFilename = sanitizeSaveFilename(payload.defaultFilename, 'trgvc-export.bin');
    const dataBase64 = typeof payload.dataBase64 === 'string' ? payload.dataBase64 : '';
    const estimatedBytes = Math.ceil((dataBase64.length * 3) / 4);
    if (!dataBase64 || estimatedBytes > MAX_IPC_SAVE_BYTES) {
      throw new Error('File payload is empty or exceeds the desktop save dialog limit.');
    }

    const filters = Array.isArray(payload.filters)
      ? payload.filters
          .filter(
            (f) =>
              f &&
              typeof f.name === 'string' &&
              Array.isArray(f.extensions) &&
              f.extensions.every((ext) => typeof ext === 'string' && /^[a-z0-9]{1,8}$/i.test(ext))
          )
          .slice(0, 8)
      : [{ name: 'All Files', extensions: ['*'] }];

    const result = await dialog.showSaveDialog(mainWindow || undefined, {
      title: `Save ${safeFilename}`,
      defaultPath: path.join(app.getPath('downloads'), safeFilename),
      filters,
    });

    if (result.canceled || !result.filePath) {
      return { canceled: true };
    }

    const buffer = Buffer.from(dataBase64, 'base64');
    await fs.promises.writeFile(result.filePath, buffer);
    return { canceled: false, filePath: result.filePath, bytesWritten: buffer.length };
  });

  ipcMain.handle('trgvc:open-media-files', async (event) => {
    assertTrustedSender(event);
    const result = await dialog.showOpenDialog(mainWindow || undefined, {
      title: 'Import Production Video / RAW Media Files (Zero-Copy)',
      properties: ['openFile', 'multiSelections'],
      filters: [
        {
          name: 'All Supported Video & RAW Formats',
          extensions: [
            'mp4', 'mov', 'mkv', 'webm', 'm4v', 'avi', 'ts', 'mts', 'm2ts',
            'mxf', 'braw', 'r3d', 'dng', 'raw', 'y4m', 'hevc', 'h265', 'h264',
            'av1', 'prores', 'dnxhr', 'dnxhd', 'mpg', 'mpeg', 'vob', '3gp',
            'flv', 'ogv', 'wmv', 'gif',
          ],
        },
        { name: 'All Files', extensions: ['*'] },
      ],
    });

    if (result.canceled || !Array.isArray(result.filePaths) || result.filePaths.length === 0) {
      return { canceled: true, files: [] };
    }

    const picked = [];
    for (const fp of result.filePaths.slice(0, 200)) {
      try {
        const stat = await fs.promises.stat(fp);
        if (!stat.isFile()) continue;
        picked.push({
          name: path.basename(fp),
          path: fp,
          sizeBytes: stat.size,
        });
      } catch {
        // Skip unreadable entries
      }
    }
    return { canceled: false, files: picked };
  });

  ipcMain.handle('trgvc:open-external', async (event, url) => {
    assertTrustedSender(event);
    const allowedLocalAuth =
      typeof activeServerPort === 'number' &&
      isAllowedLocalDesktopAuthUrl(url, activeServerPort);
    if (!isSafeExternalUrl(url) && !allowedLocalAuth) {
      throw new Error('Blocked unsafe external URL.');
    }
    await shell.openExternal(url);
    return { ok: true };
  });

  ipcMain.handle('trgvc:open-app-folder', async (event, folderKey) => {
    assertTrustedSender(event);
    const target =
      folderKey === 'logs'
        ? resolveLogsDir()
        : resolveAllowedAppFolder(folderKey, INSTALL_ROOT_DIR);
    if (!target) {
      throw new Error('Requested folder is not permitted.');
    }
    const err = await shell.openPath(target);
    return { ok: !err, path: target };
  });

  ipcMain.handle('trgvc:configure-api-key', (event) => {
    assertTrustedSender(event);
    return { launched: launchApiKeyManager() };
  });

  ipcMain.handle('trgvc:window-control', (event, action) => {
    assertTrustedSender(event);
    if (!isAllowedWindowAction(action) || !mainWindow || mainWindow.isDestroyed()) {
      return { ok: false };
    }
    switch (action) {
      case 'minimize':
        mainWindow.minimize();
        break;
      case 'maximize':
        if (mainWindow.isMaximized()) mainWindow.unmaximize();
        else mainWindow.maximize();
        break;
      case 'toggle-fullscreen':
        mainWindow.setFullScreen(!mainWindow.isFullScreen());
        break;
      case 'reload':
        mainWindow.webContents.reload();
        break;
      case 'focus':
        if (mainWindow.isMinimized()) mainWindow.restore();
        mainWindow.show();
        mainWindow.focus();
        break;
      case 'close':
        mainWindow.close();
        break;
    }
    return { ok: true };
  });

  ipcMain.handle('trgvc:set-titlebar-theme', (event, theme) => {
    assertTrustedSender(event);
    if (!isAllowedTitleBarTheme(theme)) {
      return { ok: false };
    }
    if (
      process.platform === 'win32' &&
      mainWindow &&
      !mainWindow.isDestroyed() &&
      typeof mainWindow.setTitleBarOverlay === 'function'
    ) {
      try {
        mainWindow.setTitleBarOverlay(
          theme === 'light'
            ? { color: '#00000000', symbolColor: '#0f172a', height: 44 }
            : { color: '#00000000', symbolColor: '#d4dce8', height: 44 }
        );
      } catch {
        // Ignore on unsupported OS builds
      }
    }
    return { ok: true };
  });

  ipcMain.handle('trgvc:install-github-update', async (event, payload) => {
    assertTrustedSender(event);
    const sendProgress = (state) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        const normalizedStatus = state.status || state.phase || 'downloading';
        mainWindow.webContents.send('trgvc:update-progress', {
          ...state,
          status: normalizedStatus,
          phase: normalizedStatus,
        });
      }
    };

    try {
      if (!payload || typeof payload !== 'object') {
        throw new Error('Invalid update payload.');
      }
      const downloadUrl = typeof payload.downloadUrl === 'string' ? payload.downloadUrl.trim() : '';
      const version =
        typeof payload.version === 'string'
          ? payload.version.replace(/[^0-9a-zA-Z._-]/g, '')
          : 'latest';
      if (!isAllowedGithubUpdateUrl(downloadUrl)) {
        throw new Error('Blocked update download URL outside GitHub.');
      }

      const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'trgvc-gh-update-'));
      let urlPathname = '';
      try {
        urlPathname = new URL(downloadUrl).pathname.toLowerCase();
      } catch {
        urlPathname = downloadUrl.split('?')[0].toLowerCase();
      }
      const assetNameRaw = String(payload.assetName || '').trim();
      const lowerAsset = assetNameRaw.toLowerCase();
      const isExe = lowerAsset.endsWith('.exe') || urlPathname.endsWith('.exe');
      const isDmg = !isExe && (lowerAsset.endsWith('.dmg') || urlPathname.endsWith('.dmg'));
      const isAppImage =
        !isExe && !isDmg && (lowerAsset.endsWith('.appimage') || urlPathname.endsWith('.appimage'));
      const isDeb =
        !isExe && !isDmg && !isAppImage && (lowerAsset.endsWith('.deb') || urlPathname.endsWith('.deb'));
      const isZip =
        !isExe &&
        !isDmg &&
        !isAppImage &&
        !isDeb &&
        (lowerAsset.endsWith('.zip') ||
          urlPathname.endsWith('.zip') ||
          urlPathname.includes('/zipball/'));
      const defaultFallbackName = isExe
        ? `TRGVC-Studio-Setup-${version}.exe`
        : isDmg
          ? `TRGVC-Studio-${version}-mac-${process.arch}.dmg`
          : isAppImage
            ? `TRGVC-Studio-${version}-linux-${process.arch}.AppImage`
            : isDeb
              ? `TRGVC-Studio-${version}-linux-${process.arch}.deb`
              : `TRGVC-Studio-Update-${version}.zip`;
      const filename = sanitizeSaveFilename(
        assetNameRaw || defaultFallbackName,
        isExe ? 'setup.exe' : isDmg ? 'update.dmg' : isAppImage ? 'update.AppImage' : isDeb ? 'update.deb' : 'update.zip'
      );
      const destPath = path.resolve(tempRoot, filename);
      if (!destPath.startsWith(tempRoot + path.sep)) {
        throw new Error('Unsafe update file path.');
      }

      const downloadWithRedirects = (targetUrl, redirectDepth = 0) =>
        new Promise((resolve, reject) => {
          if (redirectDepth > 8) {
            reject(new Error('Too many redirects while downloading update.'));
            return;
          }
          if (!isAllowedGithubUpdateUrl(targetUrl)) {
            reject(new Error('Redirected to an unapproved host outside GitHub.'));
            return;
          }

          const reqHeaders = {
            'User-Agent': 'TRGVC-Studio-Updater',
            Accept: 'application/octet-stream',
          };
          const resolveDesktopGithubToken = () => {
            const direct = (process.env.GITHUB_TOKEN || '').trim();
            if (direct) return direct;
            const envCandidates = [
              path.join(app.getPath('userData'), '.env'),
              path.join(INSTALL_ROOT_DIR, '.env'),
            ];
            for (const envPath of envCandidates) {
              try {
                if (!fs.existsSync(envPath)) continue;
                const raw = fs.readFileSync(envPath, 'utf8');
                const match = raw.match(/^\s*GITHUB_TOKEN\s*=\s*(.+)\s*$/m);
                if (match && match[1]) {
                  const cleaned = match[1].trim().replace(/^["']|["']$/g, '').trim();
                  if (cleaned) return cleaned;
                }
              } catch {
                // Ignore unreadable .env
              }
            }
            return '';
          };
          const ghToken = resolveDesktopGithubToken();
          if (ghToken && shouldSendGithubAuthHeader(targetUrl)) {
            reqHeaders.Authorization = `Bearer ${ghToken}`;
          }

          const req = https.get(targetUrl, { headers: reqHeaders }, (res) => {
            if (
              res.statusCode &&
              res.statusCode >= 300 &&
              res.statusCode < 400 &&
              res.headers.location
            ) {
              res.resume();
              let nextUrl = '';
              try {
                nextUrl = new URL(res.headers.location, targetUrl).toString();
              } catch {
                reject(new Error('Invalid redirect location received from GitHub.'));
                return;
              }
              resolve(downloadWithRedirects(nextUrl, redirectDepth + 1));
              return;
            }
            if (res.statusCode !== 200) {
              res.resume();
              reject(new Error(`GitHub download returned HTTP ${res.statusCode}.`));
              return;
            }
            const totalBytes = Number(res.headers['content-length'] || 0);
            let receivedBytes = 0;
            let lastEmitTs = 0;
            const out = fs.createWriteStream(destPath);
            res.on('data', (chunk) => {
              receivedBytes += chunk.length;
              // Reset inactivity timer as chunks arrive
              req.setTimeout(300000);
              const now = Date.now();
              if (now - lastEmitTs >= 180 || (totalBytes > 0 && receivedBytes >= totalBytes)) {
                lastEmitTs = now;
                const percent =
                  totalBytes > 0
                    ? Math.min(96, Math.max(6, Math.round((receivedBytes / totalBytes) * 96)))
                    : 50;
                sendProgress({
                  status: 'downloading',
                  percent,
                  receivedBytes,
                  totalBytes,
                  message: `Downloading v${version} (${(receivedBytes / (1024 * 1024)).toFixed(1)} MB${
                    totalBytes > 0 ? ` / ${(totalBytes / (1024 * 1024)).toFixed(1)} MB` : ''
                  })...`,
                });
              }
            });
            res.pipe(out);
            res.on('error', (err) => {
              out.destroy();
              reject(err);
            });
            out.on('finish', () => {
              out.close(() => resolve({ bytes: receivedBytes }));
            });
            out.on('error', reject);
          });
          req.on('error', reject);
          req.setTimeout(300000, () => {
            req.destroy(new Error('Timed out downloading GitHub update.'));
          });
        });

      sendProgress({
        status: 'downloading',
        percent: 5,
        receivedBytes: 0,
        totalBytes: 0,
        message: `Connecting to GitHub release v${version}...`,
      });

      const { bytes } = await downloadWithRedirects(downloadUrl);
      if (!bytes || bytes < 64) {
        throw new Error('Downloaded update file was empty or incomplete.');
      }

      // Verify executable or ZIP magic bytes before launching
      const fd = fs.openSync(destPath, 'r');
      const header = Buffer.alloc(4);
      try {
        fs.readSync(fd, header, 0, 4, 0);
      } finally {
        fs.closeSync(fd);
      }

      if (isExe) {
        if (header[0] !== 0x4d || header[1] !== 0x5a) {
          try {
            fs.unlinkSync(destPath);
          } catch {
            // ignore
          }
          throw new Error('Downloaded update file is not a valid Windows executable.');
        }

        if (process.platform === 'win32') {
          const requestedMode = payload.mode === 'interactive' ? 'interactive' : 'in-place';
          // Preserve silent arg metadata for diagnostics while passing verbatim unquoted /D= via watchdog
          void buildSilentInPlaceNsisArgs(INSTALL_ROOT_DIR);

          sendProgress({
            status: 'installing',
            percent: 98,
            message:
              requestedMode === 'in-place'
                ? `Applying silent in-place update to v${version} (keeping your login, profile & icon)...`
                : `Preparing TRGVC Studio v${version} setup installer...`,
          });

          // Brief pause so Windows Defender finishes scanning the newly downloaded .exe
          await new Promise((r) => setTimeout(r, 350));

          // Capture embedded server PID before stopping synchronously so files unlock cleanly
          const embeddedServerPid = serverProcess && serverProcess.pid ? serverProcess.pid : 0;
          stopEmbeddedBackend({ sync: true });
          await new Promise((r) => setTimeout(r, 200));

          const spawnDetachedExe = (exePath, args) =>
            new Promise((resolve, reject) => {
              const child = spawn(exePath, args, {
                cwd: tempRoot,
                detached: true,
                stdio: 'ignore',
                windowsHide: true,
                shell: false,
              });
              let settled = false;
              child.once('error', (err) => {
                if (!settled) {
                  settled = true;
                  reject(err);
                }
              });
              child.once('spawn', () => {
                if (!settled) {
                  settled = true;
                  child.unref();
                  resolve();
                }
              });
            });

          let usedInPlaceSilent = false;
          if (requestedMode === 'in-place') {
            // Authoritative Windows write probe (fs.accessSync alone can miss Program Files UAC ACLs)
            let installDirWritable = false;
            try {
              const probePath = path.join(INSTALL_ROOT_DIR, `.trgvc-update-probe-${process.pid}.tmp`);
              fs.writeFileSync(probePath, 'ok', 'utf8');
              fs.unlinkSync(probePath);
              installDirWritable = true;
            } catch {
              installDirWritable = false;
            }

            try {
              const updaterLogPath = path.join(resolveLogsDir(), 'updater.log');
              const watchdogScript = buildWindowsInPlaceUpdaterScript({
                installerPath: destPath,
                installDir: INSTALL_ROOT_DIR,
                parentPid: process.pid,
                serverPid: embeddedServerPid,
                requireElevation: !installDirWritable,
                logPath: updaterLogPath,
                appExeName: 'TRGVC Studio.exe',
              });
              const scriptPath = path.resolve(tempRoot, 'trgvc-apply-update.ps1');
              if (!scriptPath.startsWith(tempRoot + path.sep)) {
                throw new Error('Unsafe updater watchdog script path.');
              }
              fs.writeFileSync(scriptPath, watchdogScript, 'utf8');

              await spawnDetachedExe('powershell.exe', [
                '-NoProfile',
                '-NonInteractive',
                '-WindowStyle',
                'Hidden',
                '-ExecutionPolicy',
                'Bypass',
                '-File',
                scriptPath,
              ]);
              usedInPlaceSilent = true;
            } catch {
              usedInPlaceSilent = false;
            }
          }

          if (!usedInPlaceSilent) {
            // Interactive fallback if explicitly requested or if silent watchdog launch was blocked
            const openErr = await shell.openPath(destPath);
            if (openErr) {
              await spawnDetachedExe(destPath, []).catch((err) => {
                throw new Error(`Unable to start installer: ${err.message}`);
              });
            }
          }

          const launchMessage = usedInPlaceSilent
            ? `Updating TRGVC Studio to v${version} in place — studio will restart automatically with your profile & icon intact.`
            : `TRGVC Studio v${version} installer launched — studio will close so the upgrade can complete.`;
          sendProgress({
            status: 'ready',
            percent: 100,
            filePath: destPath,
            message: launchMessage,
          });
          isUpdatingInPlace = true;
          setTimeout(() => {
            isShuttingDown = true;
            stopEmbeddedBackend();
            app.exit(0);
          }, 300);
          return {
            ok: true,
            launched: true,
            mode: usedInPlaceSilent ? 'in-place' : 'installer',
            filePath: destPath,
            message: launchMessage,
          };
        }
      } else if (isDmg && process.platform === 'darwin') {
        sendProgress({
          status: 'installing',
          percent: 98,
          message: `Opening TRGVC Studio v${version} macOS disk image...`,
        });
        const openErr = await shell.openPath(destPath);
        if (openErr) {
          void shell.showItemInFolder(destPath);
        }
        const dmgMessage = `Opened TRGVC Studio v${version} macOS installer (.dmg). Drag TRGVC Studio into Applications to complete the update.`;
        sendProgress({
          status: 'ready',
          percent: 100,
          filePath: destPath,
          message: dmgMessage,
        });
        return {
          ok: true,
          launched: !openErr,
          mode: 'installer',
          filePath: destPath,
          message: dmgMessage,
        };
      } else if (isAppImage && process.platform === 'linux') {
        // ELF binary magic: 0x7F 'E' 'L' 'F'
        if (header[0] !== 0x7f || header[1] !== 0x45 || header[2] !== 0x4c || header[3] !== 0x46) {
          try {
            fs.unlinkSync(destPath);
          } catch {
            // ignore
          }
          throw new Error('Downloaded Linux AppImage is not a valid ELF executable.');
        }
        try {
          fs.chmodSync(destPath, 0o755);
        } catch {
          // ignore chmod errors
        }
        void shell.showItemInFolder(destPath);
        const appImageMsg = `Downloaded executable TRGVC Studio v${version} AppImage to ${destPath}. Run it or replace your existing AppImage to finish upgrading.`;
        sendProgress({
          status: 'ready',
          percent: 100,
          filePath: destPath,
          message: appImageMsg,
        });
        return {
          ok: true,
          launched: false,
          mode: 'downloaded',
          filePath: destPath,
          message: appImageMsg,
        };
      } else if (isDeb && process.platform === 'linux') {
        // Debian ar archive magic: '!<ar'
        if (header[0] !== 0x21 || header[1] !== 0x3c || header[2] !== 0x61 || header[3] !== 0x72) {
          try {
            fs.unlinkSync(destPath);
          } catch {
            // ignore
          }
          throw new Error('Downloaded Linux package is not a valid .deb archive.');
        }
        const openErr = await shell.openPath(destPath);
        if (openErr) {
          void shell.showItemInFolder(destPath);
        }
        const debMsg = `Downloaded TRGVC Studio v${version} Debian package (.deb). Complete installation in your Software Installer or run sudo apt install "${destPath}".`;
        sendProgress({
          status: 'ready',
          percent: 100,
          filePath: destPath,
          message: debMsg,
        });
        return {
          ok: true,
          launched: !openErr,
          mode: 'installer',
          filePath: destPath,
          message: debMsg,
        };
      } else if (isZip && (header[0] !== 0x50 || header[1] !== 0x4b)) {
        try {
          fs.unlinkSync(destPath);
        } catch {
          // ignore
        }
        throw new Error('Downloaded update package is not a valid ZIP archive.');
      }

      const readyMessage = `Downloaded v${version} (${(bytes / (1024 * 1024)).toFixed(1)} MB) to ${destPath}.`;
      sendProgress({
        status: 'ready',
        percent: 100,
        filePath: destPath,
        message: readyMessage,
      });
      void shell.showItemInFolder(destPath);
      return {
        ok: true,
        launched: false,
        mode: 'downloaded',
        filePath: destPath,
        message: readyMessage,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'GitHub update installation failed.';
      sendProgress({
        status: 'error',
        percent: 0,
        message: msg,
      });
      return { ok: false, error: msg };
    }
  });
}

app.on('second-instance', () => {
  if (!mainWindow) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
});

app.on('child-process-gone', (_event, details) => {
  if (isShuttingDown) return;
  logDesktopCrashEvent('child-process-gone', details);
  if (details?.type === 'GPU' && mainWindow && !mainWindow.isDestroyed() && activeServerPort) {
    const now = Date.now();
    gpuCrashTimestamps = gpuCrashTimestamps.filter((ts) => now - ts < 60_000);
    gpuCrashTimestamps.push(now);
    // Let Chromium auto-recover a single transient GPU hiccup without aborting an active export;
    // force-reload into Crash-Safe Low-RAM mode only on repeated GPU crashes within 60 seconds.
    if (gpuCrashTimestamps.length >= 2 && gpuCrashTimestamps.length <= 5) {
      setTimeout(() => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          void mainWindow.loadURL(
            `http://localhost:${activeServerPort}/?recovered=1&safeExport=1&reason=gpu-process-gone`
          );
        }
      }, 500);
    }
  }
});

let hasClearedDesktopStorageOnQuit = false;

async function clearDesktopSessionDataOnClose() {
  try {
    const defaultSess = session.defaultSession;
    if (!defaultSess) return;
    // Clear ONLY volatile shader/HTTP caches on exit.
    // NEVER wipe localstorage, indexdb (Firebase Auth login tokens), or cookies so the user
    // stays signed in and keeps their profile & studio preferences across restarts and updates.
    await Promise.race([
      Promise.allSettled([
        defaultSess.clearStorageData({
          storages: getPreservedDesktopQuitStorages(),
        }),
        defaultSess.clearCache(),
      ]),
      new Promise((resolve) => setTimeout(resolve, 1500)),
    ]);
  } catch {
    // Best-effort cleanup; never block app exit
  }
}

app.on('before-quit', (event) => {
  isShuttingDown = true;
  stopEmbeddedBackend();
  // During an in-place update, exit immediately so TRGVC Studio.exe & app.asar unlock right away
  if (isUpdatingInPlace) {
    return;
  }
  if (!hasClearedDesktopStorageOnQuit) {
    event.preventDefault();
    hasClearedDesktopStorageOnQuit = true;
    void clearDesktopSessionDataOnClose().finally(() => {
      app.exit(0);
    });
  }
});

app.on('activate', () => {
  if (
    process.platform === 'darwin' &&
    BrowserWindow.getAllWindows().length === 0 &&
    activeServerPort &&
    !isShuttingDown
  ) {
    mainWindow = createMainWindow(activeServerPort);
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    stopEmbeddedBackend();
    app.quit();
  }
});

app.whenReady().then(async () => {
  buildDesktopMenu();
  registerIpcHandlers();
  splashWindow = createSplashWindow();

  try {
    const port = await startEmbeddedBackend();

    // Auto-grant microphone, audio capture, clipboard & fullscreen ONLY for our local desktop origin
    const allowedPermissions = new Set([
      'media',
      'audioCapture',
      'microphone',
      'clipboard-read',
      'clipboard-sanitized-write',
      'fullscreen',
    ]);
    session.defaultSession.setPermissionRequestHandler((webContents, permission, callback) => {
      const originUrl = webContents?.getURL() || '';
      callback(isAllowedAppOrigin(originUrl, port) && allowedPermissions.has(permission));
    });

    // Ensure Google OAuth requests never carry Electron User-Agent or Sec-CH-UA client hint tokens
    const sanitizedFallbackUa = sanitizeElectronUserAgentForGoogleAuth(app.userAgentFallback || '');
    if (sanitizedFallbackUa) {
      app.userAgentFallback = sanitizedFallbackUa;
      session.defaultSession.setUserAgent(sanitizedFallbackUa);
    }

    session.defaultSession.webRequest.onBeforeSendHeaders(
      {
        urls: [
          'https://google.com/*',
          'https://*.google.com/*',
          'https://*.youtube.com/*',
          'https://*.googleapis.com/*',
          'https://*.gstatic.com/*',
          'https://*.firebaseapp.com/*',
          'https://*.web.app/*',
          'https://*.recaptcha.net/*',
        ],
      },
      (details, callback) => {
        const headers = { ...details.requestHeaders };
        const chromeVer = process.versions.chrome || '136';
        for (const key of Object.keys(headers)) {
          const lower = key.toLowerCase();
          if (lower === 'user-agent' && typeof headers[key] === 'string') {
            headers[key] = sanitizeElectronUserAgentForGoogleAuth(headers[key]);
          } else if (
            (lower === 'sec-ch-ua' || lower === 'sec-ch-ua-full-version-list') &&
            typeof headers[key] === 'string'
          ) {
            headers[key] = sanitizeSecChUaForGoogleAuth(headers[key], chromeVer);
          }
        }
        callback({ requestHeaders: headers });
      }
    );

    // Flush stale Workbox Service Worker & HTTP caches ONCE after an upgrade so new
    // dist/ assets load cleanly while preserving user login tokens and saved projects.
    try {
      const versionMarkerPath = path.join(app.getPath('userData'), 'last-booted-version.txt');
      let previousVersion = '';
      try {
        previousVersion = fs.readFileSync(versionMarkerPath, 'utf8').trim();
      } catch {
        previousVersion = '';
      }
      if (IS_POST_UPDATE_LAUNCH || previousVersion !== APP_VERSION) {
        await Promise.race([
          Promise.allSettled([
            session.defaultSession.clearStorageData({
              storages: getPostUpdateCacheClearStorages(),
            }),
            session.defaultSession.clearCache(),
          ]),
          new Promise((resolve) => setTimeout(resolve, 2500)),
        ]);
        try {
          fs.mkdirSync(path.dirname(versionMarkerPath), { recursive: true });
          fs.writeFileSync(versionMarkerPath, APP_VERSION, 'utf8');
        } catch {
          // ignore marker write failure
        }
      }
    } catch {
      // Never block app boot on cache cleanup
    }

    mainWindow = createMainWindow(port);
  } catch (err) {
    if (splashWindow && !splashWindow.isDestroyed()) {
      splashWindow.close();
      splashWindow = null;
    }
    if (!isShuttingDown) {
      dialog.showErrorBox(
        `${APP_DISPLAY_NAME} — Startup Error`,
        err instanceof Error ? err.message : String(err)
      );
    }
    stopEmbeddedBackend();
    app.quit();
  }
});
