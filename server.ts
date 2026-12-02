import crypto from 'crypto';
import dotenv from 'dotenv';
import express from 'express';
import multer from 'multer';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import {
  isLocalLoopbackRequest,
  resolveGeminiApiKey,
  resolveGeminiApiKeyCandidates,
  resolveWritableUserConfigDir,
  type HostGeminiEnvSnapshot,
} from './src/utils/geminiKeyResolver';
import { EXPORT_MAX_UPLOAD_BYTES, EXPORT_MAX_UPLOAD_GB } from './src/utils/hevcExport';
import { APP_VERSION } from './src/utils/appVersion';
import { createFfmpegRuntime } from './src/server/ffmpegRuntime';
import { registerSettingsRoutes } from './src/server/settingsRoutes';
import { registerUpdateRoutes } from './src/server/updateRoutes';
import { registerSystemRoutes } from './src/server/systemRoutes';
import { registerMediaAiRoutes } from './src/server/mediaAiRoutes';
import { registerExportRoutes } from './src/server/exportRoutes';
import {
  attachLiveVoiceWebSocketBridge,
  registerAiStudioRoutes,
} from './src/server/aiStudioRoutes';
import { registerVideoEditorRoutes } from './src/server/videoEditorRoutes';
import { registerAlbumBatchRoutes } from './src/server/albumBatchRoutes';
import { registerDesktopAuthRoutes } from './src/server/desktopAuthRoutes';

const RESOLVED_SCRIPT_DIR =
  typeof __dirname !== 'undefined'
    ? __dirname
    : path.dirname(fileURLToPath(import.meta.url));
const APP_ROOT_DIR = process.env.TRGVC_APP_ROOT
  ? path.resolve(process.env.TRGVC_APP_ROOT)
  : RESOLVED_SCRIPT_DIR;
const ENV_ROOT_DIR = process.env.TRGVC_ENV_DIR
  ? path.resolve(process.env.TRGVC_ENV_DIR)
  : APP_ROOT_DIR;
const USER_CONFIG_DIR = resolveWritableUserConfigDir({
  env: process.env,
  platform: process.platform,
  fallbackDir: ENV_ROOT_DIR,
});

// Snapshot host-provided Gemini secrets BEFORE loading .env files so runtime edits/removals
// in local .env files work immediately without stale startup cache interference.
const INITIAL_HOST_GEMINI_ENV: HostGeminiEnvSnapshot = {
  GEMINI_API_KEY: process.env.GEMINI_API_KEY,
  GOOGLE_API_KEY: process.env.GOOGLE_API_KEY,
  API_KEY: process.env.API_KEY,
};

dotenv.config({ path: path.join(USER_CONFIG_DIR, '.env.local') });
dotenv.config({ path: path.join(USER_CONFIG_DIR, '.env') });
dotenv.config({ path: path.join(ENV_ROOT_DIR, '.env.local') });
dotenv.config({ path: path.join(ENV_ROOT_DIR, '.env') });
dotenv.config();

// Never let startup dotenv.config() cache a static .env key into process.env —
// resolveActiveGeminiKeyCandidates() reads .env.local and .env live on every request
// while keeping host-injected secrets (AI Studio Secrets / Windows env) intact.
if (!INITIAL_HOST_GEMINI_ENV.GEMINI_API_KEY) delete process.env.GEMINI_API_KEY;
if (!INITIAL_HOST_GEMINI_ENV.GOOGLE_API_KEY) delete process.env.GOOGLE_API_KEY;
if (!INITIAL_HOST_GEMINI_ENV.API_KEY) delete process.env.API_KEY;

const app = express();
const PORT =
  process.env.PORT !== undefined && process.env.PORT !== '' ? Number(process.env.PORT) : 3000;
const LISTEN_HOST = (process.env.HOST || '').trim() || '0.0.0.0';

app.use(express.json({ limit: '100mb' }));
app.use(express.urlencoded({ limit: '100mb', extended: true }));

const TRANSCRIBE_INLINE_MAX_BYTES = 14 * 1024 * 1024; // Use Gemini Files API above 14 MB
const TRANSCRIBE_MAX_UPLOAD_MB = 500;
const TRANSCRIBE_MAX_UPLOAD_BYTES = TRANSCRIBE_MAX_UPLOAD_MB * 1024 * 1024; // 500 MB max audio upload

const upload = multer({
  storage: multer.diskStorage({
    destination: os.tmpdir(),
    filename: (_req, file, cb) => {
      const ext =
        path
          .extname(file.originalname || '')
          .replace(/[^a-zA-Z0-9.]/g, '')
          .slice(0, 8) || '.audio';
      cb(null, `trgvc-lyrics-${crypto.randomUUID()}${ext}`);
    },
  }),
  limits: {
    fileSize: TRANSCRIBE_MAX_UPLOAD_BYTES,
    fieldSize: 50 * 1024 * 1024,
  },
});

const exportUpload = multer({
  storage: multer.diskStorage({
    destination: os.tmpdir(),
    filename: (_req, file, cb) => {
      const ext =
        path
          .extname(file.originalname || '')
          .replace(/[^a-zA-Z0-9.]/g, '')
          .slice(0, 8) ||
        (file.fieldname === 'frames'
          ? '.mjpeg'
          : file.fieldname === 'audio'
            ? '.audio'
            : '.bin');
      cb(null, `trgvc-src-${crypto.randomUUID()}${ext}`);
    },
  }),
  limits: {
    fileSize: EXPORT_MAX_UPLOAD_BYTES,
    fieldSize: 50 * 1024 * 1024,
  },
});

const ffmpegRuntime = createFfmpegRuntime({
  appRootDir: APP_ROOT_DIR,
  envRootDir: ENV_ROOT_DIR,
  maxTranscribeMb: TRANSCRIBE_MAX_UPLOAD_MB,
});

const SERVER_INSTANCE_TAG = crypto
  .createHash('sha256')
  .update(`${path.resolve(ENV_ROOT_DIR).toLowerCase()}|${APP_VERSION}`)
  .digest('hex')
  .slice(0, 12);

function resolveActiveGeminiKey() {
  return resolveGeminiApiKey({
    appDir: ENV_ROOT_DIR,
    userConfigDir: USER_CONFIG_DIR,
    cwd: process.cwd(),
    processEnv: process.env,
    initialHostEnv: INITIAL_HOST_GEMINI_ENV,
  });
}

function resolveActiveGeminiKeyCandidates() {
  return resolveGeminiApiKeyCandidates({
    appDir: ENV_ROOT_DIR,
    userConfigDir: USER_CONFIG_DIR,
    cwd: process.cwd(),
    processEnv: process.env,
    initialHostEnv: INITIAL_HOST_GEMINI_ENV,
  });
}

function canEditLocalGeminiKey(req: express.Request): boolean {
  return isLocalLoopbackRequest({
    remoteAddress: req.socket.remoteAddress,
    forwardedFor: req.headers['x-forwarded-for'],
    origin: req.headers.origin,
    host: req.headers.host,
    method: req.method,
    isElectronDesktop: process.env.TRGVC_DESKTOP_RUNTIME === 'electron',
  });
}

function createGeminiClientForKey(apiKey: string): GoogleGenAI {
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

// Register modular API route groups
registerSettingsRoutes(app, {
  userConfigDir: USER_CONFIG_DIR,
  resolveActiveGeminiKey,
  resolveActiveGeminiKeyCandidates,
  canEditLocalGeminiKey,
});

registerUpdateRoutes(app, {
  appRootDir: APP_ROOT_DIR,
  envRootDir: ENV_ROOT_DIR,
  userConfigDir: USER_CONFIG_DIR,
  port: PORT,
  canEditLocalGeminiKey,
});

registerSystemRoutes(app, {
  appRootDir: APP_ROOT_DIR,
  serverInstanceTag: SERVER_INSTANCE_TAG,
  resolveActiveGeminiKey,
  getExportCapabilities: ffmpegRuntime.getExportCapabilities,
});

registerDesktopAuthRoutes(app, {
  port: PORT,
  isLoopbackRequest: canEditLocalGeminiKey,
});

registerMediaAiRoutes(app, {
  upload,
  transcribeInlineMaxBytes: TRANSCRIBE_INLINE_MAX_BYTES,
  resolveActiveGeminiKeyCandidates,
  createGeminiClientForKey,
  ffmpegBin: ffmpegRuntime.ffmpegBin,
  ffprobeBin: ffmpegRuntime.ffprobeBin,
});

registerExportRoutes(app, {
  exportUpload,
  ffmpegRuntime,
});

// Register TRGVC Studio AI endpoints (Transcribe Mic, Lyria Music, Nano Banana 2.1 Image, Omni Flash Video)
registerAiStudioRoutes(app, {
  resolveKeyCandidates: resolveActiveGeminiKeyCandidates,
  createGeminiClient: createGeminiClientForKey,
});

// Register TRGVC Studio Video Editor multi-format endpoints
registerVideoEditorRoutes(app, {
  ffmpegBin: ffmpegRuntime.ffmpegBin,
  ffprobeBin: ffmpegRuntime.ffprobeBin,
  upload: exportUpload,
  canUseLocalPath: canEditLocalGeminiKey,
  getGpuBackend: async () => {
    const caps = await ffmpegRuntime.getExportCapabilities();
    return caps.activeBackend;
  },
});

// Register TRGVC Studio Album & Multi-File Batch endpoints
registerAlbumBatchRoutes(app, {
  ffmpegBin: ffmpegRuntime.ffmpegBin,
  ffprobeBin: ffmpegRuntime.ffprobeBin,
  upload: exportUpload,
});

// Multer & payload upload size error handler
app.use(
  (
    err: unknown,
    req: express.Request,
    res: express.Response,
    next: express.NextFunction
  ) => {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        const isTranscribe = req.path.includes('/lyrics/transcribe');
        res.status(413).json({
          error: isTranscribe
            ? `Uploaded audio exceeds the ${TRANSCRIBE_MAX_UPLOAD_MB} MB server transcription limit.`
            : `Uploaded export media exceeds the ${EXPORT_MAX_UPLOAD_GB} GB server export limit.`,
        });
        return;
      }
      res.status(400).json({ error: `Upload error: ${err.message}` });
      return;
    }
    next(err);
  }
);

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    // Serve a zero-WebSocket Vite client shim so CSS injection and import.meta.hot
    // stay functional while HMR/WebSockets are disabled in middleware mode.
    app.get('/@vite/client', (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache');
      res.send(
        [
          'const sheetsMap = new Map();',
          'let lastInsertedStyle;',
          'export function updateStyle(id, content) {',
          '  let style = sheetsMap.get(id);',
          '  if (!style) {',
          '    style = document.createElement("style");',
          '    style.setAttribute("type", "text/css");',
          '    style.setAttribute("data-vite-dev-id", id);',
          '    style.textContent = content;',
          '    if (!lastInsertedStyle) {',
          '      document.head.appendChild(style);',
          '      setTimeout(() => { lastInsertedStyle = undefined; }, 0);',
          '    } else {',
          '      lastInsertedStyle.insertAdjacentElement("afterend", style);',
          '    }',
          '    lastInsertedStyle = style;',
          '  } else if (style.textContent !== content) {',
          '    style.textContent = content;',
          '  }',
          '  sheetsMap.set(id, style);',
          '}',
          'export function removeStyle(id) {',
          '  const style = sheetsMap.get(id);',
          '  if (style) {',
          '    document.head.removeChild(style);',
          '    sheetsMap.delete(id);',
          '  }',
          '}',
          'export function createHotContext() {',
          '  return {',
          '    data: {},',
          '    accept() {},',
          '    acceptExports() {},',
          '    dispose() {},',
          '    prune() {},',
          '    invalidate() {},',
          '    on() {},',
          '    off() {},',
          '    send() {},',
          '  };',
          '}',
          'export function injectQuery(url, queryToInject) {',
          '  if (!url.startsWith(".") && !url.startsWith("/")) return url;',
          '  const pathname = url.replace(/[?#].*$/s, "");',
          '  const parsed = new URL(url, "http://vite.dev");',
          '  const search = parsed.search ? "&" + parsed.search.slice(1) : "";',
          '  return pathname + "?" + queryToInject + search + (parsed.hash || "");',
          '}',
          'export class ErrorOverlay extends HTMLElement {}',
        ].join('\n')
      );
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(APP_ROOT_DIR, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  // Warm hardware GPU encoder capability check
  void ffmpegRuntime.getExportCapabilities();

  const httpServer = app.listen(PORT, LISTEN_HOST, () => {
    const address = httpServer.address();
    const activePort = typeof address === 'object' && address ? address.port : PORT;
    console.log(
      `TRGVC Studio server running at http://localhost:${activePort} (listening on ${LISTEN_HOST}:${activePort})`
    );
  });

  // Attach real-time Gemini Live Voice WebSocket bridge (/api/ai/live-voice)
  attachLiveVoiceWebSocketBridge(httpServer, {
    resolveKeyCandidates: resolveActiveGeminiKeyCandidates,
    createGeminiClient: createGeminiClientForKey,
  });

  // Disable request & socket timeout so multi-gigabyte uploads (up to 100 GB) and long 4K/60fps renders never abort mid-transfer
  httpServer.requestTimeout = 0;
  httpServer.headersTimeout = 65 * 1000;
  httpServer.keepAliveTimeout = 65 * 1000;
  httpServer.setTimeout(0);
}

startServer();
