'use strict';

const { app, BrowserWindow, Menu, dialog, ipcMain, session, shell } = require('electron');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const net = require('node:net');
const path = require('node:path');
const {
  isAllowedAppOrigin,
  isAllowedAuthPopupUrl,
  isAllowedWindowAction,
  isSafeExternalUrl,
  resolveAllowedAppFolder,
  sanitizeSaveFilename,
} = require('./desktopSecurity.cjs');

const APP_DISPLAY_NAME = 'VEXORA Studio by TRGVC';
const APP_USER_MODEL_ID = 'com.trgvc.vexora.studio';
const MAX_IPC_SAVE_BYTES = 250 * 1024 * 1024; // 250 MB safety bound for direct IPC save dialogs

// Hardware GPU, WebGL2, WebCodecs, and HEVC acceleration flags for native desktop rendering
app.commandLine.appendSwitch('enable-gpu-rasterization');
app.commandLine.appendSwitch('enable-zero-copy');
app.commandLine.appendSwitch('ignore-gpu-blocklist');
app.commandLine.appendSwitch('enable-accelerated-2d-canvas');
app.commandLine.appendSwitch('enable-features', 'PlatformHEVCEncoderSupport,MediaFoundationD3D11VideoCapture');

if (process.platform === 'win32') {
  app.setAppUserModelId(APP_USER_MODEL_ID);
}

// Single-instance lock so clicking the desktop icon focuses the active native window
const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
  process.exit(0);
}

const APP_ROOT_DIR = path.resolve(__dirname, '..');

function resolveInstallRootDir() {
  // Packaged layout: <InstallDir>/resources/app/electron/main.cjs
  const parentName = path.basename(path.dirname(APP_ROOT_DIR)).toLowerCase();
  if (parentName === 'resources') {
    return path.resolve(APP_ROOT_DIR, '..', '..');
  }
  return APP_ROOT_DIR;
}

const INSTALL_ROOT_DIR = resolveInstallRootDir();
const LOGS_DIR = path.join(INSTALL_ROOT_DIR, 'logs');
const SERVER_BUNDLE_PATH = path.join(APP_ROOT_DIR, 'dist-desktop', 'server.cjs');
const WINDOW_ICON_PATH = resolveAppIconPath();

let mainWindow = null;
let splashWindow = null;
let serverProcess = null;
let activeServerPort = null;
let isShuttingDown = false;

function resolveAppIconPath() {
  const candidates = [
    path.join(INSTALL_ROOT_DIR, 'resources', 'windows', 'vexora-studio-by-trgvc.ico'),
    path.join(INSTALL_ROOT_DIR, 'windows', 'vexora-studio-by-trgvc.ico'),
    path.join(APP_ROOT_DIR, 'build-resources', 'icon.ico'),
    path.join(APP_ROOT_DIR, 'windows', 'vexora-studio-by-trgvc.ico'),
    path.join(APP_ROOT_DIR, 'public', 'pwa-512x512.png'),
    path.join(APP_ROOT_DIR, 'public', 'assets', 'aistudio', 'logoback_18eb1053.png'),
  ];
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
    return String(pkg.version || '2.0.0');
  } catch {
    return '2.0.0';
  }
}

const APP_VERSION = readAppVersion();

function resolveLogsDir() {
  try {
    fs.mkdirSync(LOGS_DIR, { recursive: true });
    fs.accessSync(LOGS_DIR, fs.constants.W_OK);
    return LOGS_DIR;
  } catch {
    const fallbackDir = path.join(app.getPath('userData'), 'logs');
    try {
      fs.mkdirSync(fallbackDir, { recursive: true });
    } catch {
      // ignore
    }
    return fallbackDir;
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
  if (preferred > 0 && preferred < 65536 && (await checkPortFree(preferred))) {
    return preferred;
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

async function waitForServerReady(port, timeoutMs = 20000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (serverProcess && serverProcess.exitCode !== null) {
      throw new Error(`Embedded studio engine exited unexpectedly (code ${serverProcess.exitCode}).`);
    }
    if (await probeHealth(port)) {
      return;
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error('Timed out waiting for the embedded VEXORA Studio engine to start.');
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
    VEXORA_APP_ROOT: APP_ROOT_DIR,
    VEXORA_ENV_DIR: INSTALL_ROOT_DIR,
    VEXORA_USER_CONFIG_DIR: userConfigDir,
    VEXORA_DESKTOP_RUNTIME: 'electron',
  };

  // Prepend bundled portable FFmpeg binary folder on Windows
  const portableFfmpegBin = path.join(INSTALL_ROOT_DIR, 'runtime', 'ffmpeg', 'bin');
  if (fs.existsSync(portableFfmpegBin)) {
    env.PATH = `${portableFfmpegBin}${path.delimiter}${env.PATH || ''}`;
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
    serverProcess.stderr.pipe(errStream);
  }

  serverProcess.on('exit', () => {
    outStream.end();
    errStream.end();
    serverProcess = null;
  });

  await waitForServerReady(port, 25000);
  return port;
}

function stopEmbeddedBackend() {
  if (!serverProcess) return;
  const proc = serverProcess;
  serverProcess = null;
  try {
    if (process.platform === 'win32' && proc.pid) {
      spawn('taskkill', ['/PID', String(proc.pid), '/T', '/F'], {
        stdio: 'ignore',
        windowsHide: true,
      });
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
    backgroundColor: '#181818',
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
    background: #1f1f1f; color: #ebebeb;
    font-family: 'Segoe UI Variable Display', 'Segoe UI', system-ui, sans-serif;
    display: flex; flex-direction: column; justify-content: center; align-items: center;
    border: 1px solid rgba(255, 255, 255, 0.14); box-sizing: border-box;
    user-select: none; overflow: hidden;
  }
  .brand-row {
    display: flex; align-items: center; gap: 12px; margin-bottom: 12px;
  }
  .vx-tile {
    width: 38px; height: 38px; border-radius: 6px;
    background: #001e36; border: 1.5px solid #31a8ff; color: #31a8ff;
    display: flex; align-items: center; justify-content: center;
    font-size: 18px; font-weight: 800; letter-spacing: -0.02em;
  }
  .badge {
    font-size: 10px; letter-spacing: 0.14em; text-transform: uppercase;
    color: #8a8a8a; margin-bottom: 4px; font-weight: 600;
  }
  h1 {
    margin: 0; font-size: 19px; font-weight: 700; letter-spacing: 0.01em;
  }
  p {
    margin: 0 0 20px 0; font-size: 12px; color: #a6a6a6;
  }
  .bar {
    width: 260px; height: 3px; background: rgba(255,255,255,0.1);
    border-radius: 1px; overflow: hidden;
  }
  .bar > div {
    width: 42%; height: 100%; background: #2680eb;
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
    <div class="vx-tile">Vx</div>
    <div>
      <div class="badge">Windows Native Desktop · v${APP_VERSION}</div>
      <h1>VEXORA Studio by TRGVC</h1>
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
  const template = [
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
          click: () => {
            if (mainWindow && !mainWindow.isDestroyed()) {
              mainWindow.webContents.send('vexora:open-api-key-modal');
            } else {
              launchApiKeyManager();
            }
          },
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
            ensureLogsDir();
            const folder = resolveAllowedAppFolder('logs', INSTALL_ROOT_DIR);
            if (folder) void shell.openPath(folder);
          },
        },
        { type: 'separator' },
        { role: 'quit', label: 'Exit VEXORA Studio' },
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
    {
      label: 'Help',
      submenu: [
        {
          label: `About ${APP_DISPLAY_NAME}`,
          click: () => {
            if (!mainWindow) return;
            void dialog.showMessageBox(mainWindow, {
              type: 'info',
              title: `About ${APP_DISPLAY_NAME}`,
              message: APP_DISPLAY_NAME,
              detail: [
                `Version: v${APP_VERSION}`,
                `Runtime: Native Windows Desktop (Electron ${process.versions.electron})`,
                `Engine: Node ${process.versions.node} · Chromium ${process.versions.chrome}`,
                `Install Folder: ${INSTALL_ROOT_DIR}`,
              ].join('\n'),
            });
          },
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
  win.webContents.send('vexora:window-state', {
    isMaximized: win.isMaximized(),
    isFullScreen: win.isFullScreen(),
  });
}

function createMainWindow(port) {
  const appUrl = `http://localhost:${port}`;
  const isWin = process.platform === 'win32';

  const win = new BrowserWindow({
    width: 1480,
    height: 920,
    minWidth: 1024,
    minHeight: 680,
    show: false,
    title: APP_DISPLAY_NAME,
    icon: WINDOW_ICON_PATH,
    backgroundColor: '#181818',
    autoHideMenuBar: true,
    ...(isWin
      ? {
          titleBarStyle: 'hidden',
          titleBarOverlay: {
            color: '#252525',
            symbolColor: '#ebebeb',
            height: 32,
          },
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

  // Strict origin confinement: never allow top-level navigation outside our local desktop server
  win.webContents.on('will-navigate', (event, targetUrl) => {
    if (!isAllowedAppOrigin(targetUrl, port)) {
      event.preventDefault();
      if (isSafeExternalUrl(targetUrl)) {
        void shell.openExternal(targetUrl);
      }
    }
  });

  // Allow Firebase / Google Auth OAuth popups in isolated child windows; open other HTTPS links externally
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isAllowedAuthPopupUrl(url)) {
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          parent: win,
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
          },
        },
      };
    }
    if (isSafeExternalUrl(url)) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  win.on('maximize', () => broadcastWindowState(win));
  win.on('unmaximize', () => broadcastWindowState(win));
  win.on('enter-full-screen', () => broadcastWindowState(win));
  win.on('leave-full-screen', () => broadcastWindowState(win));

  win.once('ready-to-show', () => {
    if (splashWindow && !splashWindow.isDestroyed()) {
      splashWindow.close();
      splashWindow = null;
    }
    win.show();
    win.focus();
    broadcastWindowState(win);
  });

  win.on('closed', () => {
    mainWindow = null;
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

  ipcMain.handle('vexora:get-desktop-info', (event) => {
    assertTrustedSender(event);
    const ffmpegBin = path.join(INSTALL_ROOT_DIR, 'runtime', 'ffmpeg', 'bin', 'ffmpeg.exe');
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
      hasBundledFfmpeg: fs.existsSync(ffmpegBin),
    };
  });

  ipcMain.handle('vexora:save-file', async (event, payload) => {
    assertTrustedSender(event);
    if (!payload || typeof payload !== 'object') {
      throw new Error('Invalid save payload.');
    }
    const safeFilename = sanitizeSaveFilename(payload.defaultFilename, 'vexora-export.bin');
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

  ipcMain.handle('vexora:open-external', async (event, url) => {
    assertTrustedSender(event);
    if (!isSafeExternalUrl(url)) {
      throw new Error('Blocked unsafe external URL.');
    }
    await shell.openExternal(url);
    return { ok: true };
  });

  ipcMain.handle('vexora:open-app-folder', async (event, folderKey) => {
    assertTrustedSender(event);
    if (folderKey === 'logs') ensureLogsDir();
    const target = resolveAllowedAppFolder(folderKey, INSTALL_ROOT_DIR);
    if (!target) {
      throw new Error('Requested folder is not permitted.');
    }
    const err = await shell.openPath(target);
    return { ok: !err, path: target };
  });

  ipcMain.handle('vexora:configure-api-key', (event) => {
    assertTrustedSender(event);
    return { launched: launchApiKeyManager() };
  });

  ipcMain.handle('vexora:window-control', (event, action) => {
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
      case 'close':
        mainWindow.close();
        break;
    }
    return { ok: true };
  });
}

app.on('second-instance', () => {
  if (!mainWindow) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
});

app.on('before-quit', () => {
  isShuttingDown = true;
  stopEmbeddedBackend();
});

app.on('window-all-closed', () => {
  stopEmbeddedBackend();
  app.quit();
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
