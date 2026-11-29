import crypto from 'crypto';
import dotenv from 'dotenv';
import express from 'express';
import fs from 'fs';
import multer from 'multer';
import os from 'os';
import path from 'path';
import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type, ThinkingLevel, createPartFromUri } from '@google/genai';
import {
  buildGeminiKeyDiagnosticInfo,
  classifyGeminiApiError,
  describeGeminiKeySource,
  getLyricsTranscriptionModelCandidates,
  isLocalLoopbackRequest,
  parseTranscribedLyricsOutput,
  resolveGeminiApiKey,
  resolveGeminiApiKeyCandidates,
  resolveWritableUserConfigDir,
  sanitizeGeminiApiKey,
  upsertDotEnvGeminiKeyContent,
  type GeminiKeyCandidate,
  type GeminiKeyDiagnosticInfo,
  type HostGeminiEnvSnapshot,
} from './src/utils/geminiKeyResolver';
import {
  buildBitstreamRemuxFfmpegArgs,
  buildBitstreamVideoWrapArgs,
  buildContainerAudioMuxArgs,
  buildHevcFfmpegArgs,
  buildHevcMjpegFfmpegArgs,
  evaluateExportedMediaHealth,
  EXPORT_MAX_UPLOAD_BYTES,
  EXPORT_MAX_UPLOAD_GB,
  EXPORT_MAX_UPLOAD_MB,
  getEncoderNameForBackend,
  normalizeEvenDimension,
  normalizeExportAudioQuality,
  normalizeExportFps,
  resolveMp4AudioEncodeArgs,
  type BitstreamVideoCodec,
  type ExportCapabilities,
  type ExportedMediaProbe,
  type GpuEncoderBackend,
  type NvencPreset,
} from './src/utils/hevcExport';
import {
  buildFfmpegAudioMasterFilter,
  DEFAULT_AUDIO_MASTER,
  hasActiveAudioMasterProcessing,
  normalizeAudioMaster,
} from './src/utils/audioMaster';
import {
  buildAudioOnlyFfmpegArgs,
  buildMediaExportFilename,
  getAudioFormatSpec,
  getVideoFormatSpec,
  normalizeExportStreamMode,
} from './src/utils/exportFormats';
import { resolveCbrTargetBitrateBps } from './src/utils/exportResolution';
import type { AudioMasterConfig } from './src/types';
import { createZipBuffer, type ZipEntryInput } from './src/utils/zipBuilder';
import {
  shouldIncludeInWindowsInstallerKit,
  WINDOWS_INSTALLER_ARCHIVE_NAME,
  WINDOWS_INSTALLER_DOWNLOAD_PATH,
  WINDOWS_INSTALLER_EXE_NAME,
  WINDOWS_INSTALLER_ROOT_DIR,
} from './src/utils/windowsInstallerKit';
import { buildWindowsSelfExtractingExe } from './src/utils/windowsExeBuilder';
import {
  APP_VERSION,
  detectAssetKind,
  isAllowedGithubDownloadUrl,
  isNewerVersion,
  normalizeUpdateManifest,
  parseGithubRepoInput,
  parseGithubTagFromRedirectUrl,
  selectBestGithubRelease,
  shouldSendGithubAuthHeader,
  type AppUpdateManifest,
  type ParsedGithubRepo,
} from './src/utils/appVersion';
import {
  buildStreamConcatMuxFfmpegArgs,
  buildStreamSegmentFfmpegArgs,
  escapeFfmpegConcatPath,
  getMaxConcurrentLiveServerEncoders,
  isValidStreamSessionId,
  MAX_ACTIVE_STREAM_SESSIONS,
  STREAM_MAX_CHUNK_BYTES,
  STREAM_SESSION_TTL_MS,
} from './src/utils/streamingExport';
import {
  attachLiveVoiceWebSocketBridge,
  registerAiStudioRoutes,
} from './src/server/aiStudioRoutes';
import { registerVideoEditorRoutes } from './src/server/videoEditorRoutes';
import { registerAlbumBatchRoutes } from './src/server/albumBatchRoutes';

const RESOLVED_SCRIPT_DIR =
  typeof __dirname !== 'undefined'
    ? __dirname
    : path.dirname(fileURLToPath(import.meta.url));
const APP_ROOT_DIR = process.env.VEXORA_APP_ROOT
  ? path.resolve(process.env.VEXORA_APP_ROOT)
  : RESOLVED_SCRIPT_DIR;
const ENV_ROOT_DIR = process.env.VEXORA_ENV_DIR
  ? path.resolve(process.env.VEXORA_ENV_DIR)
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
const PORT = process.env.PORT !== undefined && process.env.PORT !== '' ? Number(process.env.PORT) : 3000;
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

function findWindowsBinary(exeName: 'ffmpeg.exe' | 'ffprobe.exe'): string | null {
  if (process.platform !== 'win32') return null;
  const candidates: string[] = [
    path.join(ENV_ROOT_DIR, 'runtime', 'ffmpeg', 'bin', exeName),
    path.join(APP_ROOT_DIR, 'runtime', 'ffmpeg', 'bin', exeName),
  ];
  const localAppData = process.env.LOCALAPPDATA;
  if (localAppData) {
    candidates.push(path.join(localAppData, 'Microsoft', 'WinGet', 'Links', exeName));
    const pkgDir = path.join(localAppData, 'Microsoft', 'WinGet', 'Packages');
    try {
      for (const entry of fs.readdirSync(pkgDir)) {
        if (!entry.toLowerCase().includes('ffmpeg')) continue;
        const root = path.join(pkgDir, entry);
        for (const sub of fs.readdirSync(root)) {
          candidates.push(path.join(root, sub, 'bin', exeName));
        }
      }
    } catch {
      // Directory may not exist
    }
  }
  candidates.push(path.join('C:\\ffmpeg\\bin', exeName));
  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate)) return candidate;
    } catch {
      // Ignore permission errors
    }
  }
  return null;
}

const FFMPEG_BIN =
  process.env.FFMPEG_PATH ||
  (process.platform === 'win32' ? findWindowsBinary('ffmpeg.exe') : null) ||
  'ffmpeg';

const FFPROBE_BIN =
  process.env.FFPROBE_PATH ||
  (process.platform === 'win32' ? findWindowsBinary('ffprobe.exe') : null) ||
  'ffprobe';

function runProcessCapture(
  cmd: string,
  args: string[],
  timeoutMs = 5000
): Promise<{ code: number | null; stdout: string; stderr: string }> {
  return new Promise((resolve) => {
    let stdout = '';
    let stderr = '';
    let settled = false;
    const proc = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'] });

    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        proc.kill('SIGKILL');
        resolve({ code: null, stdout, stderr: stderr + '\nTimed out' });
      }
    }, timeoutMs);

    proc.stdout?.on('data', (chunk: Buffer) => {
      stdout = (stdout + chunk.toString('utf8')).slice(-16000);
    });
    proc.stderr?.on('data', (chunk: Buffer) => {
      stderr = (stderr + chunk.toString('utf8')).slice(-8000);
    });
    proc.on('error', (err) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        resolve({ code: -1, stdout, stderr: err.message });
      }
    });
    proc.on('close', (code) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        resolve({ code, stdout, stderr });
      }
    });
  });
}

function getBackendLabel(backend: GpuEncoderBackend): string {
  switch (backend) {
    case 'nvenc':
      return 'NVIDIA NVENC GPU (HEVC)';
    case 'amf':
      return 'AMD Radeon AMF GPU (HEVC)';
    case 'qsv':
      return 'Intel Quick Sync GPU (HEVC)';
    case 'videotoolbox':
      return 'Apple VideoToolbox GPU (HEVC)';
    case 'vaapi':
      return 'VA-API Hardware GPU (HEVC)';
    case 'cpu':
    default:
      return 'Multi-Core CPU (libx265)';
  }
}

let cachedCapabilitiesPromise: Promise<ExportCapabilities> | null = null;
let detectedNvencPreset: NvencPreset = 'p4';

async function probeGpuCapabilities(): Promise<ExportCapabilities> {
  const encodersRes = await runProcessCapture(FFMPEG_BIN, ['-hide_banner', '-encoders'], 5000);
  const encoderText = encodersRes.stdout;

  // Use 256x256 yuv420p for probes: RTX 40-series NVENC & several HW encoders reject <144px inputs.
  const candidates: Array<{
    backend: GpuEncoderBackend;
    encoder: string;
    probeArgs: string[];
    nvencPreset?: NvencPreset;
  }> = [
    {
      backend: 'nvenc',
      encoder: 'hevc_nvenc',
      nvencPreset: 'p4-hq',
      probeArgs: [
        '-f',
        'lavfi',
        '-i',
        'color=c=black:s=256x256:d=0.2',
        '-pix_fmt',
        'yuv420p',
        '-frames:v',
        '4',
        '-c:v',
        'hevc_nvenc',
        '-preset',
        'p4',
        '-tune',
        'hq',
        '-surfaces',
        '32',
        '-rc-lookahead',
        '16',
        '-spatial-aq',
        '1',
        '-temporal-aq',
        '1',
        '-f',
        'null',
        '-',
      ],
    },
    {
      backend: 'nvenc',
      encoder: 'hevc_nvenc',
      nvencPreset: 'p4',
      probeArgs: ['-f', 'lavfi', '-i', 'color=c=black:s=256x256:d=0.1', '-pix_fmt', 'yuv420p', '-frames:v', '1', '-c:v', 'hevc_nvenc', '-preset', 'p4', '-f', 'null', '-'],
    },
    {
      backend: 'nvenc',
      encoder: 'hevc_nvenc',
      nvencPreset: 'fast',
      probeArgs: ['-f', 'lavfi', '-i', 'color=c=black:s=256x256:d=0.1', '-pix_fmt', 'yuv420p', '-frames:v', '1', '-c:v', 'hevc_nvenc', '-preset', 'fast', '-f', 'null', '-'],
    },
    {
      backend: 'amf',
      encoder: 'hevc_amf',
      probeArgs: ['-f', 'lavfi', '-i', 'color=c=black:s=256x256:d=0.1', '-pix_fmt', 'yuv420p', '-frames:v', '1', '-c:v', 'hevc_amf', '-f', 'null', '-'],
    },
    {
      backend: 'qsv',
      encoder: 'hevc_qsv',
      probeArgs: ['-f', 'lavfi', '-i', 'color=c=black:s=256x256:d=0.1', '-pix_fmt', 'yuv420p', '-frames:v', '1', '-c:v', 'hevc_qsv', '-f', 'null', '-'],
    },
    {
      backend: 'videotoolbox',
      encoder: 'hevc_videotoolbox',
      probeArgs: ['-f', 'lavfi', '-i', 'color=c=black:s=256x256:d=0.1', '-pix_fmt', 'yuv420p', '-frames:v', '1', '-c:v', 'hevc_videotoolbox', '-f', 'null', '-'],
    },
    {
      backend: 'vaapi',
      encoder: 'hevc_vaapi',
      probeArgs: [
        '-vaapi_device',
        '/dev/dri/renderD128',
        '-f',
        'lavfi',
        '-i',
        'color=c=black:s=256x256:d=0.1',
        '-vf',
        'format=nv12,hwupload',
        '-frames:v',
        '1',
        '-c:v',
        'hevc_vaapi',
        '-f',
        'null',
        '-',
      ],
    },
  ];

  const compiledCandidates = candidates.filter((c) => encoderText.includes(c.encoder));
  const detectedEncoders: string[] = [];

  let activeBackend: GpuEncoderBackend = 'cpu';
  for (const candidate of compiledCandidates) {
    if (detectedEncoders.includes(candidate.encoder)) continue;
    const probe = await runProcessCapture(FFMPEG_BIN, ['-hide_banner', '-loglevel', 'error', ...candidate.probeArgs], 5000);
    if (probe.code === 0) {
      detectedEncoders.push(candidate.encoder);
      if (activeBackend === 'cpu') {
        activeBackend = candidate.backend;
        if (candidate.nvencPreset) {
          detectedNvencPreset = candidate.nvencPreset;
        }
      }
    }
  }

  return {
    gpuAvailable: activeBackend !== 'cpu',
    activeBackend,
    encoder: getEncoderNameForBackend(activeBackend),
    label: getBackendLabel(activeBackend),
    detectedEncoders,
    maxUploadMb: EXPORT_MAX_UPLOAD_MB,
    maxTranscribeMb: TRANSCRIBE_MAX_UPLOAD_MB,
  };
}

function getExportCapabilities(forceRefresh = false): Promise<ExportCapabilities> {
  if (forceRefresh || !cachedCapabilitiesPromise) {
    cachedCapabilitiesPromise = probeGpuCapabilities().catch(() => ({
      gpuAvailable: false,
      activeBackend: 'cpu',
      encoder: 'libx265',
      label: getBackendLabel('cpu'),
      detectedEncoders: [],
      maxUploadMb: EXPORT_MAX_UPLOAD_MB,
      maxTranscribeMb: TRANSCRIBE_MAX_UPLOAD_MB,
    }));
  }
  return cachedCapabilitiesPromise;
}

async function probeSourceAudioCodec(audioPath: string): Promise<string | null> {
  const res = await runProcessCapture(
    FFPROBE_BIN,
    [
      '-v',
      'error',
      '-select_streams',
      'a:0',
      '-show_entries',
      'stream=codec_name',
      '-of',
      'csv=p=0',
      audioPath,
    ],
    4000
  );
  if (res.code !== 0) return null;
  const line = res.stdout.trim().split(/\r?\n/)[0]?.trim().toLowerCase();
  return line || null;
}

async function probeExportedMediaStreams(mediaPath: string): Promise<ExportedMediaProbe> {
  const res = await runProcessCapture(
    FFPROBE_BIN,
    [
      '-v',
      'error',
      '-show_entries',
      'stream=codec_type,codec_name,duration,nb_frames',
      '-show_entries',
      'format=duration',
      '-of',
      'json',
      mediaPath,
    ],
    6000
  );
  if (res.code !== 0 || !res.stdout.trim()) {
    return {
      probeAvailable: false,
      hasVideo: false,
      videoDurationSec: 0,
      videoFrames: 0,
      hasAudio: false,
      audioCodec: null,
      audioDurationSec: 0,
      audioFrames: 0,
    };
  }

  try {
    const parsed = JSON.parse(res.stdout) as {
      streams?: Array<{
        codec_type?: string;
        codec_name?: string;
        duration?: string | number;
        nb_frames?: string | number;
      }>;
      format?: { duration?: string | number };
    };
    const streams = Array.isArray(parsed.streams) ? parsed.streams : [];
    const fmtDur = Number(parsed.format?.duration);
    const fallbackDur = Number.isFinite(fmtDur) && fmtDur > 0 ? fmtDur : 0;

    const videoStream = streams.find((s) => s.codec_type === 'video');
    const audioStream = streams.find((s) => s.codec_type === 'audio');

    const vDurRaw = Number(videoStream?.duration);
    const vFramesRaw = Number(videoStream?.nb_frames);
    const aDurRaw = Number(audioStream?.duration);
    const aFramesRaw = Number(audioStream?.nb_frames);

    return {
      probeAvailable: true,
      hasVideo: Boolean(videoStream),
      videoDurationSec: Number.isFinite(vDurRaw) && vDurRaw > 0 ? vDurRaw : videoStream ? fallbackDur : 0,
      videoFrames: Number.isFinite(vFramesRaw) && vFramesRaw > 0 ? vFramesRaw : 0,
      hasAudio: Boolean(audioStream),
      audioCodec: typeof audioStream?.codec_name === 'string' ? audioStream.codec_name : null,
      audioDurationSec: Number.isFinite(aDurRaw) && aDurRaw > 0 ? aDurRaw : audioStream ? fallbackDur : 0,
      audioFrames: Number.isFinite(aFramesRaw) && aFramesRaw > 0 ? aFramesRaw : 0,
    };
  } catch {
    return {
      probeAvailable: false,
      hasVideo: false,
      videoDurationSec: 0,
      videoFrames: 0,
      hasAudio: false,
      audioCodec: null,
      audioDurationSec: 0,
      audioFrames: 0,
    };
  }
}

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
    isElectronDesktop: process.env.VEXORA_DESKTOP_RUNTIME === 'electron',
  });
}

function buildGeminiKeyStatusPayload(req: express.Request) {
  const { candidates } = resolveActiveGeminiKeyCandidates();
  const primary = candidates[0] ?? null;
  const diag = primary ? buildGeminiKeyDiagnosticInfo(primary) : null;
  const canEdit = canEditLocalGeminiKey(req);
  const envFilePath = path.resolve(USER_CONFIG_DIR, '.env');
  const storagePathDisplay = canEdit
    ? process.platform === 'win32'
      ? envFilePath
      : path.join(path.basename(USER_CONFIG_DIR), '.env')
    : 'Environment Secrets';

  return {
    configured: Boolean(primary),
    maskedKey: diag ? diag.maskedKey : null,
    keyLength: diag ? diag.keyLength : 0,
    source: primary ? primary.source : 'none',
    sourceLabel: primary
      ? describeGeminiKeySource(primary.source, primary.resolvedFilePath)
      : 'not configured',
    formatHint: diag ? diag.formatHint ?? null : null,
    canEdit,
    storagePathDisplay,
  };
}

async function testGeminiApiKeyAgainstGoogle(candidateKey: string): Promise<{
  status: 'valid' | 'invalid' | 'offline' | 'unknown';
  message: string;
}> {
  const clean = sanitizeGeminiApiKey(candidateKey);
  if (!clean) {
    return { status: 'invalid', message: 'API key is empty or contains invalid/masked characters.' };
  }
  if (
    clean.length >= 60 &&
    clean.length % 2 === 0 &&
    clean.slice(0, clean.length / 2) === clean.slice(clean.length / 2)
  ) {
    return {
      status: 'invalid',
      message: `Key appears pasted twice (${clean.length} chars). Clear the input and paste once.`,
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);
  try {
    const resp = await fetch(
      'https://generativelanguage.googleapis.com/v1beta/models?pageSize=1',
      {
        method: 'GET',
        headers: {
          'x-goog-api-key': clean,
          'User-Agent': 'VEXORA-Studio-by-TRGVC',
        },
        signal: controller.signal,
      }
    );
    if (resp.ok) {
      return {
        status: 'valid',
        message: `Verified OK with Google Gemini API (${clean.length} chars).`,
      };
    }
    const bodyText = await resp.text().catch(() => '');
    if (
      resp.status === 400 ||
      resp.status === 401 ||
      /API_KEY_INVALID|API key not valid/i.test(bodyText)
    ) {
      const prefixHint = !clean.startsWith('AIza')
        ? ` Keys from aistudio.google.com/apikey normally start with "AIza" (yours starts with "${clean.slice(0, 4)}").`
        : '';
      return {
        status: 'invalid',
        message: `Google rejected this key (API_KEY_INVALID, ${clean.length} chars).${prefixHint} Check aistudio.google.com/apikey for a valid unrestricted key.`,
      };
    }
    if (resp.status === 403 || /PERMISSION_DENIED/i.test(bodyText)) {
      return {
        status: 'invalid',
        message:
          'Google denied access (PERMISSION_DENIED). Ensure the Generative Language API is enabled and remove HTTP-referrer restrictions.',
      };
    }
    return {
      status: 'unknown',
      message: `Unexpected status ${resp.status} while testing key.`,
    };
  } catch {
    return {
      status: 'offline',
      message: 'Could not reach Google to test right now (offline/firewall); key can still be saved.',
    };
  } finally {
    clearTimeout(timer);
  }
}

async function writeUserConfigDotEnvKey(rawKey: string): Promise<string> {
  const baseDir = path.resolve(USER_CONFIG_DIR);
  await fs.promises.mkdir(baseDir, { recursive: true });
  const envTarget = path.resolve(baseDir, '.env');
  if (!envTarget.startsWith(baseDir + path.sep)) {
    throw new Error('Resolved .env path escaped user configuration directory.');
  }

  let existing = '';
  if (fs.existsSync(envTarget)) {
    existing = await fs.promises.readFile(envTarget, 'utf8');
  }

  const { content, sanitizedKey } = upsertDotEnvGeminiKeyContent(existing, rawKey);
  await fs.promises.writeFile(envTarget, content, { encoding: 'utf8', mode: 0o600 });

  // Keep .env.local in USER_CONFIG_DIR synchronized if it exists so it cannot shadow .env
  const envLocalTarget = path.resolve(baseDir, '.env.local');
  if (envLocalTarget.startsWith(baseDir + path.sep) && fs.existsSync(envLocalTarget)) {
    const existingLocal = await fs.promises.readFile(envLocalTarget, 'utf8');
    const updatedLocal = upsertDotEnvGeminiKeyContent(existingLocal, rawKey);
    await fs.promises.writeFile(envLocalTarget, updatedLocal.content, {
      encoding: 'utf8',
      mode: 0o600,
    });
  }

  return sanitizedKey;
}

app.get('/api/settings/gemini-key', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json(buildGeminiKeyStatusPayload(req));
});

app.post('/api/settings/gemini-key/test', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (!canEditLocalGeminiKey(req)) {
    res.status(403).json({
      error: 'Testing local API keys is restricted to the native desktop / localhost app.',
    });
    return;
  }
  const rawInput = typeof req.body?.apiKey === 'string' ? req.body.apiKey : '';
  const candidate = rawInput.trim()
    ? sanitizeGeminiApiKey(rawInput)
    : resolveActiveGeminiKey().apiKey || '';
  if (!candidate) {
    res.status(400).json({
      status: 'invalid',
      message: 'Paste a valid Gemini API key above (or save one first) to test it.',
    });
    return;
  }
  const result = await testGeminiApiKeyAgainstGoogle(candidate);
  res.json(result);
});

app.post('/api/settings/gemini-key', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (!canEditLocalGeminiKey(req)) {
    res.status(403).json({
      error: 'Saving API keys from the UI is only allowed in the local/native desktop app.',
    });
    return;
  }
  const rawInput = typeof req.body?.apiKey === 'string' ? req.body.apiKey : '';
  const verify = req.body?.verify !== false;
  const sanitized = sanitizeGeminiApiKey(rawInput);
  if (!sanitized) {
    res.status(400).json({
      ok: false,
      error: 'Please paste a valid Gemini API key (placeholder or masked values are rejected).',
    });
    return;
  }

  let verifyMessage = 'Saved to your user AppData folder and active immediately.';
  if (verify) {
    const check = await testGeminiApiKeyAgainstGoogle(sanitized);
    if (check.status === 'invalid') {
      res.status(400).json({ ok: false, error: check.message });
      return;
    }
    verifyMessage = `${check.message} Saved and active immediately (no restart needed).`;
  }

  try {
    await writeUserConfigDotEnvKey(sanitized);
    res.json({
      ok: true,
      message: verifyMessage,
      status: buildGeminiKeyStatusPayload(req),
    });
  } catch (err) {
    res.status(500).json({
      ok: false,
      error: err instanceof Error ? `Failed to write user .env: ${err.message}` : 'Failed to save API key.',
    });
  }
});

app.delete('/api/settings/gemini-key', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (!canEditLocalGeminiKey(req)) {
    res.status(403).json({
      error: 'Removing API keys from the UI is only allowed in the local/native desktop app.',
    });
    return;
  }
  try {
    await writeUserConfigDotEnvKey('');
    res.json({
      ok: true,
      message: 'Saved Gemini API key removed from your local user config.',
      status: buildGeminiKeyStatusPayload(req),
    });
  } catch (err) {
    res.status(500).json({
      ok: false,
      error: err instanceof Error ? `Failed to clear user .env: ${err.message}` : 'Failed to clear API key.',
    });
  }
});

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

function normalizeAudioMimeType(mimeType: string, originalName: string): string {
  const lower = originalName.toLowerCase();
  if (mimeType && mimeType.startsWith('audio/')) {
    if (mimeType === 'audio/x-wav') return 'audio/wav';
    if (mimeType === 'audio/x-m4a') return 'audio/mp4';
    return mimeType;
  }
  if (lower.endsWith('.mp3')) return 'audio/mpeg';
  if (lower.endsWith('.wav')) return 'audio/wav';
  if (lower.endsWith('.ogg')) return 'audio/ogg';
  if (lower.endsWith('.m4a') || lower.endsWith('.aac')) return 'audio/mp4';
  if (lower.endsWith('.flac')) return 'audio/flac';
  if (lower.endsWith('.webm')) return 'audio/webm';
  return 'audio/mpeg';
}

app.get('/api/health', (_req, res) => {
  const keyStatus = resolveActiveGeminiKey();
  const keyDiag = keyStatus.apiKey
    ? buildGeminiKeyDiagnosticInfo({
        apiKey: keyStatus.apiKey,
        source: keyStatus.source as Exclude<typeof keyStatus.source, 'none'>,
        resolvedFilePath: keyStatus.resolvedFilePath,
      })
    : null;
  res.json({
    ok: true,
    version: APP_VERSION,
    runtime: process.env.VEXORA_DESKTOP_RUNTIME || 'web',
    instanceTag: SERVER_INSTANCE_TAG,
    geminiConfigured: Boolean(keyStatus.apiKey),
    geminiKeySource: keyStatus.source,
    geminiKeyMasked: keyDiag?.maskedKey ?? null,
    geminiKeyLength: keyDiag?.keyLength ?? 0,
  });
});

app.get('/api/app/version', (_req, res) => {
  res.json({
    version: APP_VERSION,
    autoUpdateEnabled: process.env.SIGNAL_AUTO_UPDATE !== 'false',
  });
});

app.get('/api/app/update-manifest', (req, res) => {
  const host = req.get('host');
  const proto = req.get('x-forwarded-proto') || req.protocol || 'https';
  const baseUrl =
    process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL'
      ? process.env.APP_URL.replace(/\/+$/, '')
      : host
        ? `${proto}://${host}`
        : `http://localhost:${PORT}`;

  res.json({
    version: APP_VERSION,
    releasedAt: new Date().toISOString(),
    downloadUrl: `${baseUrl}${WINDOWS_INSTALLER_DOWNLOAD_PATH}`,
    notes: 'VEXORA Studio by TRGVC update package.',
  });
});

interface SavedUpdateConfig {
  githubRepo: string;
  autoCheck: boolean;
  updatedAt?: string;
}

const UPDATE_CONFIG_FILE = path.join(USER_CONFIG_DIR, 'update-config.json');

interface ServerUpdateInstallJob {
  status: 'idle' | 'downloading' | 'installing' | 'ready' | 'error';
  percent: number;
  version: string;
  message: string;
  filePath?: string;
  assetName?: string;
  launched?: boolean;
  downloadReadyPath?: string;
  error?: string;
  updatedAt: string;
}

let activeUpdateInstallJob: ServerUpdateInstallJob = {
  status: 'idle',
  percent: 0,
  version: APP_VERSION,
  message: 'Idle',
  updatedAt: new Date().toISOString(),
};

function readPackageJsonGithubRepo(): string {
  try {
    const pkgPath = path.join(APP_ROOT_DIR, 'package.json');
    if (!fs.existsSync(pkgPath)) return '';
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8')) as {
      repository?: string | { url?: string };
    };
    const rawRepo =
      typeof pkg.repository === 'string'
        ? pkg.repository
        : typeof pkg.repository?.url === 'string'
          ? pkg.repository.url
          : '';
    return rawRepo ? parseGithubRepoInput(rawRepo.replace(/^git\+/i, ''))?.slug || '' : '';
  } catch {
    return '';
  }
}

function readSavedUpdateConfig(): SavedUpdateConfig {
  let fileRepo = '';
  let autoCheck = process.env.SIGNAL_AUTO_UPDATE !== 'false';
  try {
    const resolved = path.resolve(UPDATE_CONFIG_FILE);
    if (resolved.startsWith(path.resolve(USER_CONFIG_DIR) + path.sep) && fs.existsSync(resolved)) {
      const parsed = JSON.parse(fs.readFileSync(resolved, 'utf8')) as Partial<SavedUpdateConfig>;
      if (typeof parsed.githubRepo === 'string') fileRepo = parsed.githubRepo.trim();
      if (typeof parsed.autoCheck === 'boolean') autoCheck = parsed.autoCheck;
    }
  } catch {
    // Ignore corrupt config
  }

  const envRepo = (process.env.GITHUB_UPDATE_REPO || '').trim();
  const envManifest = (process.env.SIGNAL_UPDATE_MANIFEST_URL || '').trim();
  const inferredFromManifest = envManifest ? parseGithubRepoInput(envManifest)?.slug || '' : '';
  const pkgRepo = readPackageJsonGithubRepo();
  const githubRepo = fileRepo || envRepo || inferredFromManifest || pkgRepo;

  return { githubRepo, autoCheck };
}

async function writeSavedUpdateConfig(next: SavedUpdateConfig): Promise<SavedUpdateConfig> {
  const baseDir = path.resolve(USER_CONFIG_DIR);
  const resolved = path.resolve(UPDATE_CONFIG_FILE);
  if (!resolved.startsWith(baseDir + path.sep)) {
    throw new Error('Blocked update config write outside user config directory.');
  }
  await fs.promises.mkdir(baseDir, { recursive: true });
  const payload: SavedUpdateConfig = {
    githubRepo: next.githubRepo,
    autoCheck: next.autoCheck,
    updatedAt: new Date().toISOString(),
  };
  await fs.promises.writeFile(resolved, JSON.stringify(payload, null, 2), 'utf8');
  return payload;
}

function buildGithubApiHeaders(targetUrl?: string): Record<string, string> {
  const headers: Record<string, string> = {
    'User-Agent': 'VEXORA-Studio-by-TRGVC',
    Accept: 'application/vnd.github+json',
  };
  const ghToken = (process.env.GITHUB_TOKEN || '').trim();
  if (ghToken && (!targetUrl || shouldSendGithubAuthHeader(targetUrl))) {
    headers.Authorization = `Bearer ${ghToken}`;
  }
  return headers;
}

/**
 * Fetches the latest GitHub release for a repository with automatic fallbacks:
 * 1) `/releases/latest` (official stable release)
 * 2) `/releases?per_page=10` (if only pre-releases exist and `/latest` returns 404)
 * 3) `https://github.com/owner/repo/releases/latest` redirect header (if anonymous API rate-limit 403/429 hits)
 */
async function fetchGithubReleaseWithFallback(
  repo: ParsedGithubRepo
): Promise<{ manifest: AppUpdateManifest | null; noReleasesYet?: boolean }> {
  const latestRes = await fetch(repo.apiLatestReleaseUrl, {
    headers: buildGithubApiHeaders(repo.apiLatestReleaseUrl),
    signal: AbortSignal.timeout(10000),
  });

  if (latestRes.ok) {
    const raw: unknown = await latestRes.json();
    const manifest = normalizeUpdateManifest(raw);
    if (!manifest) {
      throw new Error('Latest release did not include a valid semantic version tag (e.g., v2.1.0).');
    }
    return { manifest };
  }

  // Fallback 1: Repo may only have pre-releases (so /releases/latest returns 404)
  if (latestRes.status === 404) {
    const listUrl = `https://api.github.com/repos/${repo.owner}/${repo.repo}/releases?per_page=10`;
    const listRes = await fetch(listUrl, {
      headers: buildGithubApiHeaders(listUrl),
      signal: AbortSignal.timeout(10000),
    });
    if (listRes.ok) {
      const listData: unknown = await listRes.json();
      if (Array.isArray(listData) && listData.length > 0) {
        const picked = selectBestGithubRelease(listData);
        if (picked) return { manifest: picked };
      }
      return { manifest: null, noReleasesYet: true };
    }
    if (listRes.status === 404) {
      return { manifest: null, noReleasesYet: true };
    }
  }

  // Fallback 2: GitHub unauthenticated API rate limit (403/429) — use non-API HTML redirect
  if (latestRes.status === 403 || latestRes.status === 429) {
    const htmlLatestUrl = `https://github.com/${repo.owner}/${repo.repo}/releases/latest`;
    const redirRes = await fetch(htmlLatestUrl, {
      method: 'GET',
      redirect: 'manual',
      headers: { 'User-Agent': 'VEXORA-Studio-by-TRGVC' },
      signal: AbortSignal.timeout(10000),
    });
    const loc = redirRes.headers.get('location') || '';
    const tag = loc ? parseGithubTagFromRedirectUrl(new URL(loc, htmlLatestUrl).toString()) : null;
    if (tag) {
      const exeCandidate = `https://github.com/${repo.owner}/${repo.repo}/releases/download/${encodeURIComponent(tag)}/setup.exe`;
      let hasSetupExe = false;
      try {
        const headRes = await fetch(exeCandidate, {
          method: 'HEAD',
          redirect: 'manual',
          headers: { 'User-Agent': 'VEXORA-Studio-by-TRGVC' },
          signal: AbortSignal.timeout(6000),
        });
        hasSetupExe = headRes.status === 200 || (headRes.status >= 300 && headRes.status < 400);
      } catch {
        hasSetupExe = false;
      }
      const zipFallback = `https://github.com/${repo.owner}/${repo.repo}/archive/refs/tags/${encodeURIComponent(tag)}.zip`;
      const downloadUrl = hasSetupExe ? exeCandidate : zipFallback;
      const manifest = normalizeUpdateManifest({
        version: tag,
        downloadUrl,
        installerUrl: hasSetupExe ? exeCandidate : undefined,
        zipDownloadUrl: zipFallback,
        assetName: hasSetupExe ? 'setup.exe' : `${repo.repo}-${tag}.zip`,
        releaseName: `Release ${tag}`,
        changelogUrl: `https://github.com/${repo.owner}/${repo.repo}/releases/tag/${encodeURIComponent(tag)}`,
        notes: 'Detected via GitHub Releases fallback (API rate-limit bypass).',
      });
      if (manifest) return { manifest };
    }
    throw new Error(
      'GitHub API rate limit reached (HTTP 403). Try again shortly or set GITHUB_TOKEN in your environment.'
    );
  }

  throw new Error(`GitHub API returned HTTP ${latestRes.status}.`);
}

/**
 * Downloads a GitHub Release asset following up to 8 HTTPS redirects while validating
 * every redirect target against the GitHub host allowlist and stripping Authorization
 * headers on CDN redirects (*.githubusercontent.com).
 */
async function fetchGithubAssetFollowingSafeRedirects(
  initialUrl: string,
  timeoutMs = 300000
): Promise<{ response: globalThis.Response; finalUrl: string }> {
  let currentUrl = initialUrl;
  for (let hop = 0; hop <= 8; hop += 1) {
    if (!isAllowedGithubDownloadUrl(currentUrl)) {
      throw new Error('Blocked redirect to an unapproved host outside GitHub.');
    }
    const headers: Record<string, string> = {
      'User-Agent': 'VEXORA-Studio-by-TRGVC-Updater',
      Accept: 'application/octet-stream',
    };
    const ghToken = (process.env.GITHUB_TOKEN || '').trim();
    if (ghToken && shouldSendGithubAuthHeader(currentUrl)) {
      headers.Authorization = `Bearer ${ghToken}`;
    }

    const response = await fetch(currentUrl, {
      method: 'GET',
      redirect: 'manual',
      headers,
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (response.status >= 300 && response.status < 400) {
      const loc = response.headers.get('location');
      if (!loc) {
        throw new Error(`GitHub redirect (${response.status}) missing Location header.`);
      }
      try {
        currentUrl = new URL(loc, currentUrl).toString();
      } catch {
        throw new Error('GitHub returned an invalid redirect URL.');
      }
      continue;
    }

    if (!response.ok || !response.body) {
      throw new Error(`GitHub download failed (HTTP ${response.status}).`);
    }
    return { response, finalUrl: currentUrl };
  }
  throw new Error('Too many redirects while downloading update from GitHub.');
}

app.get('/api/app/update-config', (_req, res) => {
  const cfg = readSavedUpdateConfig();
  res.json({
    ...cfg,
    currentVersion: APP_VERSION,
    runtimeMode: process.env.VEXORA_DESKTOP_RUNTIME === 'electron' ? 'desktop' : 'web',
    platform: process.platform,
  });
});

app.post('/api/app/update-config', async (req, res) => {
  try {
    const rawRepo = typeof req.body?.githubRepo === 'string' ? req.body.githubRepo.trim() : '';
    const autoCheck =
      typeof req.body?.autoCheck === 'boolean'
        ? req.body.autoCheck
        : readSavedUpdateConfig().autoCheck;

    let normalizedSlug = '';
    if (rawRepo) {
      const parsed = parseGithubRepoInput(rawRepo);
      if (!parsed) {
        res.status(400).json({
          error: 'Enter a valid GitHub repository such as "owner/repo" or "https://github.com/owner/repo".',
        });
        return;
      }
      normalizedSlug = parsed.slug;
    }

    const saved = await writeSavedUpdateConfig({
      githubRepo: normalizedSlug,
      autoCheck,
    });
    res.json({ ok: true, ...saved });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Unable to save GitHub update configuration.',
    });
  }
});

app.get('/api/app/update-check', async (req, res) => {
  const savedCfg = readSavedUpdateConfig();
  const autoUpdateEnabled = savedCfg.autoCheck;
  const queryRepoRaw = typeof req.query?.repo === 'string' ? req.query.repo.trim() : '';
  const parsedQueryRepo = queryRepoRaw ? parseGithubRepoInput(queryRepoRaw) : null;
  if (queryRepoRaw && !parsedQueryRepo) {
    res.status(400).json({
      error: 'Invalid GitHub repository format. Expected "owner/repo".',
    });
    return;
  }

  const parsedSavedRepo = savedCfg.githubRepo ? parseGithubRepoInput(savedCfg.githubRepo) : null;
  const activeRepo = parsedQueryRepo || parsedSavedRepo;
  const envManifestUrl = (process.env.SIGNAL_UPDATE_MANIFEST_URL || '').trim();
  const manifestUrl = activeRepo ? activeRepo.apiLatestReleaseUrl : envManifestUrl;
  const runtimeMode = process.env.VEXORA_DESKTOP_RUNTIME === 'electron' ? 'desktop' : 'web';

  if (!manifestUrl) {
    if (savedCfg.githubRepo && !parsedSavedRepo) {
      res.json({
        currentVersion: APP_VERSION,
        latestVersion: APP_VERSION,
        updateAvailable: false,
        autoUpdateEnabled,
        manifestConfigured: false,
        githubRepo: savedCfg.githubRepo,
        runtimeMode,
        canInstallInApp: runtimeMode === 'desktop' || process.platform === 'win32',
        checkedAt: new Date().toISOString(),
        message: `GitHub repository "${savedCfg.githubRepo}" is incomplete — enter the full "owner/repo" (e.g. "${savedCfg.githubRepo}/vexora-studio") below and click Save & Check.`,
      });
      return;
    }
    // Check local update-state.json written by windows/update.ps1 if present
    const statePath = path.join(ENV_ROOT_DIR, 'logs', 'update-state.json');
    try {
      const raw = await fs.promises.readFile(statePath, 'utf8');
      const localState = JSON.parse(raw) as Record<string, unknown>;
      const latestVersion =
        typeof localState.latestVersion === 'string' ? localState.latestVersion : APP_VERSION;
      res.json({
        currentVersion: APP_VERSION,
        latestVersion,
        updateAvailable: isNewerVersion(latestVersion, APP_VERSION),
        autoUpdateEnabled,
        manifestConfigured: false,
        githubRepo: '',
        runtimeMode,
        canInstallInApp: runtimeMode === 'desktop' || process.platform === 'win32',
        checkedAt: typeof localState.checkedAt === 'string' ? localState.checkedAt : undefined,
        downloadUrl:
          typeof localState.downloadUrl === 'string' ? localState.downloadUrl : undefined,
        message: 'Connect your GitHub repository (owner/repo) to receive instant release notifications and 1-click in-app updates.',
      });
      return;
    } catch {
      res.json({
        currentVersion: APP_VERSION,
        latestVersion: APP_VERSION,
        updateAvailable: false,
        autoUpdateEnabled,
        manifestConfigured: false,
        githubRepo: '',
        runtimeMode,
        canInstallInApp: runtimeMode === 'desktop' || process.platform === 'win32',
        checkedAt: new Date().toISOString(),
        message: 'Up to date — connect your GitHub repo in Update Center to enable automatic GitHub release checks.',
      });
      return;
    }
  }

  try {
    let manifest: AppUpdateManifest | null = null;
    if (activeRepo) {
      const result = await fetchGithubReleaseWithFallback(activeRepo);
      if (result.noReleasesYet || !result.manifest) {
        res.json({
          currentVersion: APP_VERSION,
          latestVersion: APP_VERSION,
          updateAvailable: false,
          autoUpdateEnabled,
          manifestConfigured: true,
          githubRepo: activeRepo.slug,
          changelogUrl: activeRepo.releasesPageUrl,
          runtimeMode,
          canInstallInApp: runtimeMode === 'desktop' || process.platform === 'win32',
          checkedAt: new Date().toISOString(),
          message: `Connected to ${activeRepo.slug} — no published GitHub releases found yet (push a v* tag to publish).`,
        });
        return;
      }
      manifest = result.manifest;
    } else {
      const response = await fetch(manifestUrl, {
        headers: buildGithubApiHeaders(manifestUrl),
        signal: AbortSignal.timeout(10000),
      });
      if (!response.ok) {
        throw new Error(`Update manifest endpoint returned HTTP ${response.status}.`);
      }
      const rawManifest: unknown = await response.json();
      manifest = normalizeUpdateManifest(rawManifest);
      if (!manifest) {
        throw new Error('Update manifest did not include a valid semantic version tag (e.g., v2.1.0).');
      }
    }

    const updateAvailable = isNewerVersion(manifest.version, APP_VERSION);
    res.json({
      currentVersion: APP_VERSION,
      latestVersion: manifest.version,
      updateAvailable,
      autoUpdateEnabled,
      manifestConfigured: true,
      githubRepo: activeRepo?.slug || '',
      downloadUrl: manifest.downloadUrl,
      installerUrl: manifest.installerUrl,
      zipDownloadUrl: manifest.zipDownloadUrl,
      assetName: manifest.assetName,
      assetSizeBytes: manifest.assetSizeBytes,
      releaseName: manifest.releaseName,
      tagName: manifest.tagName,
      publishedAt: manifest.releasedAt,
      changelogUrl: manifest.changelogUrl || activeRepo?.releasesPageUrl,
      notes: manifest.notes,
      runtimeMode,
      canInstallInApp: Boolean(manifest.installerUrl || manifest.zipDownloadUrl || manifest.downloadUrl),
      checkedAt: new Date().toISOString(),
      message: updateAvailable
        ? `New GitHub release v${manifest.version} is available.`
        : `VEXORA Studio by TRGVC v${APP_VERSION} is up to date.`,
    });
  } catch (err) {
    res.json({
      currentVersion: APP_VERSION,
      latestVersion: APP_VERSION,
      updateAvailable: false,
      autoUpdateEnabled,
      manifestConfigured: true,
      githubRepo: activeRepo?.slug || '',
      changelogUrl: activeRepo?.releasesPageUrl,
      runtimeMode,
      canInstallInApp: runtimeMode === 'desktop' || process.platform === 'win32',
      checkedAt: new Date().toISOString(),
      message:
        err instanceof Error
          ? `Update check deferred: ${err.message}`
          : 'Could not reach GitHub Releases.',
    });
  }
});

app.get('/api/app/update-install/status', (_req, res) => {
  res.json(activeUpdateInstallJob);
});

app.get('/api/app/update-install/download', (req, res) => {
  if (!canEditLocalGeminiKey(req)) {
    res.status(403).json({ error: 'Local update package download is restricted to local sessions.' });
    return;
  }
  const filePath = activeUpdateInstallJob.filePath;
  const tmpBase = path.resolve(os.tmpdir());
  if (
    activeUpdateInstallJob.status !== 'ready' ||
    !filePath ||
    !path.resolve(filePath).startsWith(tmpBase + path.sep) ||
    !fs.existsSync(filePath)
  ) {
    res.status(404).json({ error: 'No verified update file is currently ready for download.' });
    return;
  }
  const safeDownloadName =
    activeUpdateInstallJob.assetName || path.basename(filePath) || 'VEXORA-Update.bin';
  res.download(filePath, safeDownloadName);
});

app.post('/api/app/update-install', async (req, res) => {
  if (!canEditLocalGeminiKey(req)) {
    res.status(403).json({
      error: 'Direct in-app binary installation is restricted to local desktop sessions. Use the download link for remote browser sessions.',
    });
    return;
  }

  const downloadUrl = typeof req.body?.downloadUrl === 'string' ? req.body.downloadUrl.trim() : '';
  const version = typeof req.body?.version === 'string' ? req.body.version.replace(/[^0-9a-zA-Z._-]/g, '') : 'latest';
  const assetName = typeof req.body?.assetName === 'string' ? req.body.assetName.trim() : '';

  if (!isAllowedGithubDownloadUrl(downloadUrl)) {
    res.status(400).json({
      error: 'Update download URL must be a valid HTTPS GitHub Releases URL.',
    });
    return;
  }

  if (activeUpdateInstallJob.status === 'downloading' || activeUpdateInstallJob.status === 'installing') {
    res.json({ ok: true, job: activeUpdateInstallJob });
    return;
  }

  activeUpdateInstallJob = {
    status: 'downloading',
    percent: 5,
    version,
    message: `Downloading VEXORA v${version} from GitHub...`,
    updatedAt: new Date().toISOString(),
  };

  void (async () => {
    try {
      const tempDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'vexora-update-'));
      const assetKind = detectAssetKind(downloadUrl, assetName);
      const isExe = assetKind === 'exe';
      const isZip = assetKind === 'zip';
      const safeName = path
        .basename(assetName || (isExe ? `VEXORA-Setup-${version}.exe` : `VEXORA-Update-${version}.zip`))
        .replace(/[^a-zA-Z0-9._-]/g, '_');
      const destPath = path.resolve(tempDir, safeName);
      if (!destPath.startsWith(tempDir + path.sep)) {
        throw new Error('Blocked unsafe update path.');
      }

      const { response } = await fetchGithubAssetFollowingSafeRedirects(downloadUrl, 300000);

      const totalBytes = Number(response.headers.get('content-length') || 0);
      let receivedBytes = 0;
      const writer = fs.createWriteStream(destPath);
      const reader = response.body!.getReader();

      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value) {
            const canContinue = writer.write(Buffer.from(value));
            if (!canContinue) {
              await new Promise<void>((resolve) => writer.once('drain', resolve));
            }
            receivedBytes += value.byteLength;
            const percent = totalBytes > 0 ? Math.min(95, Math.round((receivedBytes / totalBytes) * 100)) : 50;
            activeUpdateInstallJob = {
              status: 'downloading',
              percent,
              version,
              assetName: safeName,
              message: `Downloading v${version} (${(receivedBytes / (1024 * 1024)).toFixed(1)} MB${
                totalBytes > 0 ? ` / ${(totalBytes / (1024 * 1024)).toFixed(1)} MB` : ''
              })...`,
              updatedAt: new Date().toISOString(),
            };
          }
        }
      } finally {
        writer.end();
      }

      await new Promise<void>((resolve, reject) => {
        writer.on('finish', resolve);
        writer.on('error', reject);
      });

      if (receivedBytes < 64) {
        throw new Error('Downloaded update file was empty or incomplete.');
      }

      const header = Buffer.alloc(4);
      const fd = await fs.promises.open(destPath, 'r');
      try {
        await fd.read(header, 0, 4, 0);
      } finally {
        await fd.close();
      }

      if (isExe && (header[0] !== 0x4d || header[1] !== 0x5a)) {
        await fs.promises.unlink(destPath).catch(() => undefined);
        throw new Error('Downloaded installer failed Windows PE signature validation.');
      }
      if (isZip && (header[0] !== 0x50 || header[1] !== 0x4b)) {
        await fs.promises.unlink(destPath).catch(() => undefined);
        throw new Error('Downloaded update archive failed ZIP signature validation.');
      }

      if (process.platform === 'win32' && isExe) {
        activeUpdateInstallJob = {
          status: 'installing',
          percent: 98,
          version,
          assetName: safeName,
          filePath: destPath,
          message: `Launching VEXORA v${version} setup installer...`,
          updatedAt: new Date().toISOString(),
        };

        await new Promise((r) => setTimeout(r, 300));
        await new Promise<void>((resolve, reject) => {
          const child = spawn(destPath, [], {
            cwd: tempDir,
            detached: true,
            stdio: 'ignore',
            shell: false,
          });
          let settled = false;
          child.once('error', (err) => {
            if (!settled) {
              settled = true;
              reject(new Error(`Unable to start Windows installer: ${err.message}`));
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

        activeUpdateInstallJob = {
          status: 'ready',
          percent: 100,
          version,
          assetName: safeName,
          filePath: destPath,
          launched: true,
          message: `VEXORA v${version} installer launched! Follow the setup window to complete your upgrade.`,
          updatedAt: new Date().toISOString(),
        };
        return;
      }

      activeUpdateInstallJob = {
        status: 'ready',
        percent: 100,
        version,
        assetName: safeName,
        filePath: destPath,
        launched: false,
        downloadReadyPath: '/api/app/update-install/download',
        message: `Verified VEXORA v${version} (${(receivedBytes / (1024 * 1024)).toFixed(1)} MB) — saving to your Downloads folder.`,
        updatedAt: new Date().toISOString(),
      };
    } catch (err) {
      activeUpdateInstallJob = {
        status: 'error',
        percent: 0,
        version,
        error: err instanceof Error ? err.message : 'Update installation failed.',
        message: err instanceof Error ? err.message : 'Update installation failed.',
        updatedAt: new Date().toISOString(),
      };
    }
  })();

  res.json({ ok: true, job: activeUpdateInstallJob });
});

app.get('/api/export/capabilities', async (req, res) => {
  const forceRefresh = req.query?.refresh === '1' || req.query?.refresh === 'true';
  const caps = await getExportCapabilities(forceRefresh);
  res.json(caps);
});

app.get('/api/system/hardware', async (req, res) => {
  try {
    const forceRefresh = req.query?.refresh === '1' || req.query?.refresh === 'true';
    const [caps, statFsResult] = await Promise.all([
      getExportCapabilities(forceRefresh),
      typeof fs.promises.statfs === 'function'
        ? fs.promises.statfs(os.tmpdir()).catch(() => null)
        : Promise.resolve(null),
    ]);
    const cpus = os.cpus() || [];
    const cpuCores = Math.max(1, cpus.length || 1);
    const rawModel = cpus[0]?.model ? String(cpus[0].model).replace(/\s+/g, ' ').trim() : '';
    const isUnknownModel = !rawModel || /^unknown$/i.test(rawModel);
    const cpuModel = isUnknownModel
      ? `${cpuCores}-Core ${os.arch()} Processor`
      : rawModel.slice(0, 80);
    const totalRamGb = Number((os.totalmem() / 1024 ** 3).toFixed(1));
    const freeRamGb = Number((os.freemem() / 1024 ** 3).toFixed(1));
    const freeTempDiskGb =
      statFsResult && typeof statFsResult.bavail === 'number' && typeof statFsResult.bsize === 'number'
        ? Number(((statFsResult.bavail * statFsResult.bsize) / 1024 ** 3).toFixed(1))
        : null;

    res.json({
      cpuCores,
      cpuModel,
      totalRamGb,
      freeRamGb,
      freeTempDiskGb,
      gpuAvailable: Boolean(caps.gpuAvailable),
      gpuBackend: caps.activeBackend,
      gpuLabel: caps.label,
      platform: os.platform(),
      arch: os.arch(),
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Unable to probe system hardware resources.',
    });
  }
});

async function collectWindowsKitEntries(
  rootDir: string,
  currentDir: string,
  out: ZipEntryInput[]
): Promise<void> {
  const dirents = await fs.promises.readdir(currentDir, { withFileTypes: true });
  for (const dirent of dirents) {
    const absPath = path.join(currentDir, dirent.name);
    const relPosix = path.relative(rootDir, absPath).replace(/\\/g, '/');
    if (!shouldIncludeInWindowsInstallerKit(relPosix)) {
      continue;
    }
    if (dirent.isDirectory()) {
      await collectWindowsKitEntries(rootDir, absPath, out);
    } else if (dirent.isFile()) {
      const [data, stat] = await Promise.all([
        fs.promises.readFile(absPath),
        fs.promises.stat(absPath),
      ]);
      out.push({
        name: `${WINDOWS_INSTALLER_ROOT_DIR}/${relPosix}`,
        data,
        mtime: stat.mtime,
      });
    }
  }
}

function getElectronBuilderSetupExePath(): string | null {
  const candidate = path.join(APP_ROOT_DIR, 'release', WINDOWS_INSTALLER_EXE_NAME);
  return fs.existsSync(candidate) ? candidate : null;
}

app.get('/api/installer/info', async (_req, res) => {
  try {
    const builtExePath = getElectronBuilderSetupExePath();
    if (builtExePath) {
      const stat = await fs.promises.stat(builtExePath);
      res.json({
        filename: WINDOWS_INSTALLER_EXE_NAME,
        downloadPath: WINDOWS_INSTALLER_DOWNLOAD_PATH,
        version: APP_VERSION,
        format: 'electron-builder-nsis',
        desktopEngine: 'electron-native-x64',
        architecture: 'x64',
        prebuiltBundleReady: true,
        bundledDesktopServerReady: true,
        electronBuilderReady: true,
        fileCount: 1,
        estimatedBytes: stat.size,
      });
      return;
    }

    const entries: ZipEntryInput[] = [];
    await collectWindowsKitEntries(APP_ROOT_DIR, APP_ROOT_DIR, entries);
    const totalPayloadBytes = entries.reduce((sum, entry) => sum + entry.data.length, 0);
    const hasPrebuiltDist = fs.existsSync(path.join(APP_ROOT_DIR, 'dist', 'index.html'));
    const hasBundledServer = fs.existsSync(path.join(APP_ROOT_DIR, 'dist-desktop', 'server.cjs'));
    res.json({
      filename: WINDOWS_INSTALLER_EXE_NAME,
      downloadPath: WINDOWS_INSTALLER_DOWNLOAD_PATH,
      version: APP_VERSION,
      format: 'pe32plus-native-desktop-sfx',
      desktopEngine: 'electron-native-x64',
      architecture: 'x64',
      prebuiltBundleReady: hasPrebuiltDist,
      bundledDesktopServerReady: hasBundledServer,
      electronBuilderReady: false,
      fileCount: entries.length,
      estimatedBytes: totalPayloadBytes,
    });
  } catch (err) {
    console.error('Windows installer info lookup failed:', err);
    res.status(500).json({ error: 'Unable to inspect Windows installer package.' });
  }
});

async function handleDownloadWindowsInstallerExe(_req: express.Request, res: express.Response) {
  try {
    const builtExePath = getElectronBuilderSetupExePath();
    if (builtExePath) {
      const stat = await fs.promises.stat(builtExePath);
      res.setHeader('Content-Type', 'application/vnd.microsoft.portable-executable');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${WINDOWS_INSTALLER_EXE_NAME}"`
      );
      res.setHeader('Content-Length', String(stat.size));
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('X-Installer-Format', 'electron-builder-nsis');
      res.setHeader('X-Desktop-Engine', 'electron-native-x64');
      res.setHeader('X-Bundled-Dist', 'true');
      res.setHeader('X-Bundled-Desktop-Server', 'true');
      fs.createReadStream(builtExePath).pipe(res);
      return;
    }

    const entries: ZipEntryInput[] = [];
    await collectWindowsKitEntries(APP_ROOT_DIR, APP_ROOT_DIR, entries);
    const hasPrebuiltDist = fs.existsSync(path.join(APP_ROOT_DIR, 'dist', 'index.html'));
    const hasBundledServer = fs.existsSync(path.join(APP_ROOT_DIR, 'dist-desktop', 'server.cjs'));
    const exeBuffer = buildWindowsSelfExtractingExe(entries, {
      rootFolderName: WINDOWS_INSTALLER_ROOT_DIR,
    });
    res.setHeader('Content-Type', 'application/vnd.microsoft.portable-executable');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${WINDOWS_INSTALLER_EXE_NAME}"`
    );
    res.setHeader('Content-Length', String(exeBuffer.length));
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Installer-Format', 'pe32plus-native-desktop-sfx');
    res.setHeader('X-Desktop-Engine', 'electron-native-x64');
    res.setHeader('X-Bundled-Dist', hasPrebuiltDist ? 'true' : 'false');
    res.setHeader('X-Bundled-Desktop-Server', hasBundledServer ? 'true' : 'false');
    res.send(exeBuffer);
  } catch (err) {
    console.error('Windows one-click setup.exe export failed:', err);
    res.status(500).json({ error: 'Failed to generate Windows one-click setup.exe.' });
  }
}

app.get('/api/installer/setup.exe', handleDownloadWindowsInstallerExe);
app.get('/api/installer/installer.exe', handleDownloadWindowsInstallerExe);
app.get('/api/installer/install.exe', handleDownloadWindowsInstallerExe);

app.get('/api/installer/windows-kit.zip', async (_req, res) => {
  try {
    const entries: ZipEntryInput[] = [];
    await collectWindowsKitEntries(APP_ROOT_DIR, APP_ROOT_DIR, entries);
    const zipBuffer = createZipBuffer(entries);
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${WINDOWS_INSTALLER_ARCHIVE_NAME}"`
    );
    res.setHeader('Content-Length', String(zipBuffer.length));
    res.send(zipBuffer);
  } catch (err) {
    console.error('Windows installer kit export failed:', err);
    res.status(500).json({ error: 'Failed to generate Windows installer archive.' });
  }
});

app.post('/api/lyrics/transcribe', upload.single('audio'), async (req, res) => {
  const tempFilePath = req.file?.path ?? null;
  const uploadedRemoteFiles: Array<{ client: GoogleGenAI; name: string }> = [];
  let activeKeyDiagnostics: GeminiKeyDiagnosticInfo | null = null;

  try {
    if (!req.file || !tempFilePath) {
      res.status(400).json({ error: 'No audio file uploaded.' });
      return;
    }

    const { candidates: keyCandidates, hadPlaceholderOnly } = resolveActiveGeminiKeyCandidates();
    if (keyCandidates.length === 0) {
      if (hadPlaceholderOnly) {
        throw new Error(
          'GEMINI_API_KEY is still set to a placeholder value (MY_GEMINI_API_KEY). Replace it with your real key in Settings > Secrets or Configure Gemini API Key.'
        );
      }
      throw new Error('GEMINI_API_KEY is not configured in environment secrets.');
    }

    const mimeType = normalizeAudioMimeType(req.file.mimetype, req.file.originalname);
    const durationHint = req.body?.duration ? Number(req.body.duration) : null;
    const useInlineAudio = req.file.size <= TRANSCRIBE_INLINE_MAX_BYTES;
    const inlineAudioPart = useInlineAudio
      ? {
          inlineData: {
            mimeType,
            data: (await fs.promises.readFile(tempFilePath)).toString('base64'),
          },
        }
      : null;

    const structuredPromptLines = [
      'Listen carefully to the uploaded song/audio track and transcribe all sung or spoken lyrics into precisely timed subtitle cues.',
      'Guidelines:',
      '- Break lyrics into natural, readable phrasing lines (typically 3 to 9 words per line, suitable for music video captions).',
      '- Provide accurate startTime and endTime in seconds (floating point, e.g. 12.45) matching when each line begins and ends in the audio.',
      '- Ensure lines are strictly chronological, non-overlapping (endTime <= next startTime), and never exceed the audio duration.',
      '- If there is a purely instrumental section with no vocals (like an intro or solo), skip it rather than inventing lyrics.',
      '- If the audio has no vocals at all, return an empty lyrics array and set isInstrumental to true.',
    ];

    if (durationHint && Number.isFinite(durationHint) && durationHint > 0) {
      structuredPromptLines.push(
        `- Total audio duration is approximately ${durationHint.toFixed(2)} seconds.`
      );
    }

    const plainTimestampPrompt = [
      'Transcribe all sung or spoken lyrics in this audio track with timestamps.',
      'Format each line strictly as: [MM:SS.xx - MM:SS.xx] Lyric text',
      'Keep each line to 3–9 words, strictly chronological and non-overlapping.',
      'If there are no vocals at all, output only: [Instrumental]',
      durationHint && Number.isFinite(durationHint) && durationHint > 0
        ? `Total audio duration is approximately ${durationHint.toFixed(2)} seconds.`
        : '',
    ]
      .filter(Boolean)
      .join('\n');

    const lyricsResponseSchema = {
      type: Type.OBJECT,
      properties: {
        lyrics: {
          type: Type.ARRAY,
          description:
            'Chronological list of sung/spoken lyric lines with start and end timestamps in seconds.',
          items: {
            type: Type.OBJECT,
            properties: {
              startTime: {
                type: Type.NUMBER,
                description: 'Start timestamp in seconds.',
              },
              endTime: {
                type: Type.NUMBER,
                description: 'End timestamp in seconds.',
              },
              text: {
                type: Type.STRING,
                description: 'Transcribed lyric line.',
              },
            },
            required: ['startTime', 'endTime', 'text'],
          },
        },
        detectedLanguage: {
          type: Type.STRING,
          description: 'Primary language of the lyrics, e.g. English, Spanish, Instrumental.',
        },
        isInstrumental: {
          type: Type.BOOLEAN,
          description: 'True if no discernible vocals/lyrics exist in the track.',
        },
      },
      required: ['lyrics', 'detectedLanguage', 'isInstrumental'],
    };

    const modelCandidates = getLyricsTranscriptionModelCandidates(
      process.env.GEMINI_TRANSCRIBE_MODEL
    );

    let parsedResult: ReturnType<typeof parseTranscribedLyricsOutput> = null;
    let lastError: unknown = null;
    const primaryKeyDiagnostics = buildGeminiKeyDiagnosticInfo(keyCandidates[0]);

    for (let keyIdx = 0; keyIdx < keyCandidates.length; keyIdx++) {
      const candidate: GeminiKeyCandidate = keyCandidates[keyIdx];
      activeKeyDiagnostics = buildGeminiKeyDiagnosticInfo(candidate);
      const ai = createGeminiClientForKey(candidate.apiKey);

      let audioPart:
        | { inlineData: { mimeType: string; data: string } }
        | ReturnType<typeof createPartFromUri>;

      try {
        if (inlineAudioPart) {
          audioPart = inlineAudioPart;
        } else {
          let uploaded = await ai.files.upload({
            file: tempFilePath,
            config: { mimeType },
          });
          if (!uploaded.uri) {
            throw new Error('Failed to upload large audio file for transcription.');
          }
          if (uploaded.name) {
            uploadedRemoteFiles.push({ client: ai, name: uploaded.name });
          }

          // Poll until Gemini Files API finishes processing large uploads
          const remoteFileName = uploaded.name;
          if (remoteFileName && uploaded.state === 'PROCESSING') {
            const deadline = Date.now() + 90_000;
            while (uploaded.state === 'PROCESSING' && Date.now() < deadline) {
              await new Promise((r) => setTimeout(r, 1500));
              uploaded = await ai.files.get({ name: remoteFileName });
            }
            if (uploaded.state === 'FAILED') {
              throw new Error('Gemini audio processing failed for this file.');
            }
          }

          if (!uploaded.uri) {
            throw new Error('Uploaded audio file is missing a Gemini URI.');
          }

          audioPart = createPartFromUri(uploaded.uri, uploaded.mimeType ?? mimeType);
        }
      } catch (uploadErr: unknown) {
        lastError = uploadErr;
        const classifiedUpload = classifyGeminiApiError(uploadErr, activeKeyDiagnostics);
        if (
          (classifiedUpload.code === 'INVALID_KEY' || classifiedUpload.code === 'PERMISSION_DENIED') &&
          keyIdx + 1 < keyCandidates.length
        ) {
          continue;
        }
        break;
      }

      let keyRejected = false;

      for (const modelName of modelCandidates) {
        const supportsThinkingLevel = modelName.startsWith('gemini-4-');
        const isDedicatedTranscribeModel = modelName.includes('transcribe');

        const attemptModes: Array<'structured' | 'plain'> = isDedicatedTranscribeModel
          ? ['structured', 'plain']
          : ['structured'];

        let stopModels = false;

        for (const mode of attemptModes) {
          const maxRetries = 2;
          for (let attempt = 0; attempt < maxRetries; attempt++) {
            try {
              const response =
                mode === 'structured'
                  ? await ai.models.generateContent({
                      model: modelName,
                      contents: {
                        parts: [audioPart, { text: structuredPromptLines.join('\n') }],
                      },
                      config: {
                        systemInstruction:
                          'You are a precision music transcription and lyric-timing specialist. Output only valid JSON matching the requested schema.',
                        ...(supportsThinkingLevel
                          ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
                          : {}),
                        responseMimeType: 'application/json',
                        responseSchema: lyricsResponseSchema,
                      },
                    })
                  : await ai.models.generateContent({
                      model: modelName,
                      contents: {
                        parts: [audioPart, { text: plainTimestampPrompt }],
                      },
                    });

              const rawText = (response.text ?? '').trim();
              const parsed = parseTranscribedLyricsOutput(
                rawText,
                durationHint,
                `cue-${Date.now()}`
              );
              if (parsed) {
                parsedResult = parsed;
                break;
              }
              lastError = new Error(`Model ${modelName} returned an empty transcription response.`);
              break;
            } catch (attemptErr: unknown) {
              lastError = attemptErr;
              const classified = classifyGeminiApiError(attemptErr, activeKeyDiagnostics);

              if (classified.code === 'INVALID_KEY' || classified.code === 'PERMISSION_DENIED') {
                keyRejected = true;
                stopModels = true;
                break;
              }

              // Fail fast on missing key or non-retryable fatal errors
              if (!classified.tryNextModel && !classified.retryable) {
                stopModels = true;
                break;
              }

              // Transient 503/429: retry once with short backoff before falling back
              if (classified.retryable && attempt + 1 < maxRetries) {
                await new Promise((r) => setTimeout(r, 850 * (attempt + 1)));
                continue;
              }

              // Config/schema incompatibility on this mode -> try next mode (e.g. plain on transcribe)
              if (classified.code === 'INVALID_CONFIG') {
                break;
              }

              // Model unavailable / 404 / still overloaded -> move on to next active model
              break;
            }
          }

          if (parsedResult || stopModels) break;
        }

        if (parsedResult || stopModels) break;
      }

      if (parsedResult) break;
      if (!keyRejected) break;
    }

    if (!parsedResult) {
      activeKeyDiagnostics = primaryKeyDiagnostics;
      throw lastError ?? new Error('Gemini returned an empty transcription response.');
    }

    res.json({
      lyrics: parsedResult.lyrics,
      detectedLanguage: parsedResult.detectedLanguage,
      isInstrumental: parsedResult.isInstrumental,
    });
  } catch (err: unknown) {
    console.error('Lyrics transcription error:', err);
    const classified = classifyGeminiApiError(err, activeKeyDiagnostics);
    res.status(classified.httpStatus).json({
      error: classified.message,
      code: classified.code,
    });
  } finally {
    if (tempFilePath) {
      void fs.promises.unlink(tempFilePath).catch(() => undefined);
    }
    for (const remote of uploadedRemoteFiles) {
      void remote.client.files.delete({ name: remote.name }).catch(() => undefined);
    }
  }
});

function parseAudioMasterBody(raw: unknown): AudioMasterConfig {
  if (!raw) return DEFAULT_AUDIO_MASTER;
  try {
    const parsed = typeof raw === 'string' ? (JSON.parse(raw) as Partial<AudioMasterConfig>) : (raw as Partial<AudioMasterConfig>);
    return normalizeAudioMaster(DEFAULT_AUDIO_MASTER, parsed);
  } catch {
    return DEFAULT_AUDIO_MASTER;
  }
}

app.post(
  '/api/export/mp4',
  exportUpload.fields([
    { name: 'bitstream', maxCount: 1 },
    { name: 'frames', maxCount: 1 },
    { name: 'audio', maxCount: 1 },
    { name: 'video', maxCount: 1 },
  ]),
  async (req, res) => {
    const files = (req.files ?? {}) as Record<string, Express.Multer.File[]>;
    const bitstreamFile = files.bitstream?.[0];
    const framesFile = files.frames?.[0];
    const audioFile = files.audio?.[0];
    const videoFile = files.video?.[0];

    const bitstreamPath = bitstreamFile?.path;
    const framesPath = framesFile?.path;
    const audioPath = audioFile?.path;
    const videoPath = videoFile?.path;

    if (!bitstreamPath && !framesPath && !videoPath) {
      res.status(400).json({ error: 'No rendered frames or video stream uploaded for video export.' });
      return;
    }

    const streamMode = normalizeExportStreamMode(req.body?.streamMode);
    const includeAudio = streamMode !== 'video-only' && Boolean(audioPath || videoPath);
    const videoFormatSpec = getVideoFormatSpec(req.body?.videoFormat);
    const audioMaster = parseAudioMasterBody(req.body?.audioMaster);

    const outputPath = path.join(
      os.tmpdir(),
      `trgvc-export-${crypto.randomUUID()}.${videoFormatSpec.extension}`
    );
    const tempWrappedVideoPath = path.join(
      os.tmpdir(),
      `trgvc-wrap-${crypto.randomUUID()}.${videoFormatSpec.extension}`
    );
    let cleaned = false;
    let activeFfmpeg: ReturnType<typeof spawn> | null = null;
    let clientAborted = false;

    const cleanupFiles = () => {
      if (cleaned) return;
      cleaned = true;
      if (bitstreamPath) void fs.promises.unlink(bitstreamPath).catch(() => undefined);
      if (framesPath) void fs.promises.unlink(framesPath).catch(() => undefined);
      if (audioPath) void fs.promises.unlink(audioPath).catch(() => undefined);
      if (videoPath) void fs.promises.unlink(videoPath).catch(() => undefined);
      void fs.promises.unlink(tempWrappedVideoPath).catch(() => undefined);
      void fs.promises.unlink(outputPath).catch(() => undefined);
    };

    res.on('close', () => {
      if (!res.writableEnded) {
        clientAborted = true;
        activeFfmpeg?.kill('SIGKILL');
        cleanupFiles();
      }
    });

    const widthRaw = Number(req.body?.width);
    const heightRaw = Number(req.body?.height);
    const clipStartRaw = Number(req.body?.clipStart);
    const clipDurationRaw = Number(req.body?.clipDuration);

    const targetWidth = normalizeEvenDimension(widthRaw, 1920);
    const targetHeight = normalizeEvenDimension(heightRaw, 1080);
    const targetBitrateBps = resolveCbrTargetBitrateBps(targetWidth, targetHeight);
    const targetFps = normalizeExportFps(req.body?.fps);
    const audioQuality = normalizeExportAudioQuality(req.body?.audioQuality);
    const gpuRequested =
      req.body?.gpuAcceleration !== 'false' && req.body?.gpuAcceleration !== 'off';
    const bitstreamCodec: BitstreamVideoCodec =
      req.body?.bitstreamCodec === 'h264' ? 'h264' : 'hevc';

    const clipStartSec =
      Number.isFinite(clipStartRaw) && clipStartRaw >= 0 ? clipStartRaw : 0;
    const clipDurationSec =
      Number.isFinite(clipDurationRaw) && clipDurationRaw > 0 ? clipDurationRaw : undefined;
    const audioFilter = includeAudio
      ? buildFfmpegAudioMasterFilter(audioMaster, clipDurationSec)
      : null;

    const downloadFilename = buildMediaExportFilename(
      typeof req.body?.filename === 'string' ? req.body.filename : 'trgvc-clip',
      videoFormatSpec.extension,
      streamMode === 'video-only' ? 'video-only' : undefined
    );

    const caps = await getExportCapabilities();
    const isCpuOnlyFormat =
      videoFormatSpec.id === 'webm-vp9' ||
      videoFormatSpec.id === 'mov-prores' ||
      videoFormatSpec.id === 'gif-hq';
    const preferredBackend: GpuEncoderBackend =
      isCpuOnlyFormat
        ? 'cpu'
        : gpuRequested && caps.gpuAvailable
          ? caps.activeBackend
          : 'cpu';

    const sourceAudioCodec = includeAudio && audioPath ? await probeSourceAudioCodec(audioPath) : null;

    const spawnFfmpeg = (
      ffmpegArgs: string[]
    ): Promise<{ code: number | null; stderr: string; spawnErr?: Error }> => {
      return new Promise((resolve) => {
        const proc = spawn(FFMPEG_BIN, ffmpegArgs, { stdio: ['ignore', 'ignore', 'pipe'] });
        activeFfmpeg = proc;
        let stderrTail = '';
        proc.stderr?.on('data', (chunk: Buffer) => {
          stderrTail = (stderrTail + chunk.toString('utf8')).slice(-2500);
        });
        proc.on('error', (err) => {
          resolve({ code: -1, stderr: stderrTail, spawnErr: err });
        });
        proc.on('close', (code) => {
          resolve({ code, stderr: stderrTail });
        });
      });
    };

    const runFfmpegEncode = (
      backend: GpuEncoderBackend,
      codecForAudio: string | null,
      nvencPreset: NvencPreset = detectedNvencPreset
    ): Promise<{ code: number | null; stderr: string; spawnErr?: Error }> => {
      const ffmpegArgs = bitstreamPath
        ? buildBitstreamRemuxFfmpegArgs({
            bitstreamPath,
            codec: bitstreamCodec,
            audioPath: includeAudio ? (audioPath ?? null) : null,
            outputPath,
            fps: targetFps,
            clipStartSec,
            clipDurationSec,
            audioQuality,
            sourceAudioCodec: codecForAudio,
            videoFormat: videoFormatSpec.id,
            includeAudio,
            audioFilter,
          })
        : framesPath
          ? buildHevcMjpegFfmpegArgs({
              framesPath,
              audioPath: includeAudio ? (audioPath ?? null) : null,
              outputPath,
              width: targetWidth,
              height: targetHeight,
              fps: targetFps,
              clipStartSec,
              clipDurationSec,
              crf: 21,
              videoBitrateBps: targetBitrateBps,
              preset: 'veryfast',
              audioQuality,
              sourceAudioCodec: codecForAudio,
              gpuBackend: backend,
              skipScale: true,
              normalizeColorRange: true,
              nvencPreset,
              videoFormat: videoFormatSpec.id,
              includeAudio,
              audioFilter,
            })
          : buildHevcFfmpegArgs({
              inputPath: videoPath!,
              outputPath,
              width: Number.isFinite(widthRaw) && widthRaw > 0 ? targetWidth : undefined,
              height: Number.isFinite(heightRaw) && heightRaw > 0 ? targetHeight : undefined,
              fps: targetFps,
              crf: 21,
              videoBitrateBps: targetBitrateBps,
              preset: 'veryfast',
              audioQuality,
              sourceAudioCodec: codecForAudio,
              gpuBackend: backend,
              nvencPreset,
              videoFormat: videoFormatSpec.id,
              includeAudio,
              audioFilter,
            });

      return spawnFfmpeg(ffmpegArgs);
    };

    const evaluateProbe = (probe: ExportedMediaProbe) =>
      evaluateExportedMediaHealth(probe, {
        clipDurationSec,
        fps: targetFps,
        includeAudio,
      });

    const isProbeHealthy = (probe: ExportedMediaProbe): boolean => evaluateProbe(probe).ok;

    try {
      let usedBackend: GpuEncoderBackend = preferredBackend;
      let usedNvencPreset: NvencPreset = detectedNvencPreset;
      let usedAudioCodecHint = sourceAudioCodec;
      let forcedUniversalAac = false;
      let result = await runFfmpegEncode(usedBackend, usedAudioCodecHint, usedNvencPreset);

      // Automatic fallback 0a: if NVENC p4-hq lookahead/AQ failed, retry standard -preset p4
      if (
        !bitstreamPath &&
        !clientAborted &&
        result.code !== 0 &&
        usedBackend === 'nvenc' &&
        usedNvencPreset === 'p4-hq'
      ) {
        usedNvencPreset = 'p4';
        result = await runFfmpegEncode('nvenc', usedAudioCodecHint, usedNvencPreset);
      }

      // Automatic fallback 0b: if NVENC -preset p4 failed on driver/ffmpeg mismatch, retry legacy -preset fast on NVENC
      if (
        !bitstreamPath &&
        !clientAborted &&
        result.code !== 0 &&
        usedBackend === 'nvenc' &&
        usedNvencPreset === 'p4'
      ) {
        usedNvencPreset = 'fast';
        result = await runFfmpegEncode('nvenc', usedAudioCodecHint, usedNvencPreset);
      }

      // Automatic fallback 1: if hardware GPU encoder failed at runtime, fall back to CPU encoder
      if (!bitstreamPath && !clientAborted && result.code !== 0 && usedBackend !== 'cpu') {
        console.warn(
          `GPU encoder (${getEncoderNameForBackend(usedBackend)}) failed; falling back to CPU:`,
          result.stderr
        );
        usedBackend = 'cpu';
        result = await runFfmpegEncode(usedBackend, usedAudioCodecHint, usedNvencPreset);
      }

      // Automatic fallback 2: if stream-copy failed due to non-MP4 container quirks, fall back to lossless ALAC
      const initialAudioMode = includeAudio
        ? resolveMp4AudioEncodeArgs(audioQuality, usedAudioCodecHint, {
            videoFormat: videoFormatSpec.id,
            hasAudioFilter: Boolean(audioFilter),
          }).modeLabel
        : 'none';
      if (!clientAborted && result.code !== 0 && initialAudioMode === 'stream-copy') {
        console.warn('Audio stream-copy fallback to lossless ALAC:', result.stderr);
        usedAudioCodecHint = 'pcm_s16le';
        result = await runFfmpegEncode(usedBackend, usedAudioCodecHint, usedNvencPreset);
      }

      // Automatic fallback 3 (WebCodecs bitstream): verify full video duration, frame count,
      // and audio completeness with ffprobe; if single-pass remux failed or truncated video/audio,
      // perform a zero-reencode two-step container wrap (Pass 3a: strip in-band VPS/SPS/PPS -> hvc1,
      // Pass 3b: keep in-band headers -> hev1 if stripping was incompatible with the bitstream).
      let mediaProbe: ExportedMediaProbe | null = null;
      if (!clientAborted && result.code === 0) {
        mediaProbe = await probeExportedMediaStreams(outputPath);
      }

      const runTwoStepBitstreamFallback = async (stripInBandHeaders: boolean) => {
        const hevcTag: 'hvc1' | 'hev1' | undefined =
          bitstreamCodec === 'hevc' ? (stripInBandHeaders ? 'hvc1' : 'hev1') : undefined;
        const wrapArgs = buildBitstreamVideoWrapArgs({
          bitstreamPath: bitstreamPath!,
          codec: bitstreamCodec,
          outputPath: tempWrappedVideoPath,
          fps: targetFps,
          stripInBandHeaders,
        });
        const wrapRes = await spawnFfmpeg(wrapArgs);
        if (clientAborted || wrapRes.code !== 0) {
          result = wrapRes;
          mediaProbe = null;
          return;
        }

        if (includeAudio && audioPath) {
          const muxArgs = buildContainerAudioMuxArgs({
            videoContainerPath: tempWrappedVideoPath,
            codec: bitstreamCodec,
            audioPath,
            outputPath,
            clipStartSec,
            clipDurationSec,
            audioQuality,
            sourceAudioCodec: usedAudioCodecHint,
            videoFormat: videoFormatSpec.id,
            audioFilter,
            hevcTag,
          });
          result = await spawnFfmpeg(muxArgs);
          mediaProbe =
            !clientAborted && result.code === 0
              ? await probeExportedMediaStreams(outputPath)
              : null;

          // If video wrapped cleanly but audio still didn't verify, retry with universal AAC 320k stereo 48kHz
          const stepHealth = mediaProbe ? evaluateProbe(mediaProbe) : null;
          if (
            !clientAborted &&
            (result.code !== 0 || (stepHealth !== null && stepHealth.videoOk && !stepHealth.audioOk))
          ) {
            console.warn('Two-step mux audio fallback to universal AAC 320k stereo 48kHz.');
            forcedUniversalAac = true;
            const universalMuxArgs = buildContainerAudioMuxArgs({
              videoContainerPath: tempWrappedVideoPath,
              codec: bitstreamCodec,
              audioPath,
              outputPath,
              clipStartSec,
              clipDurationSec,
              audioQuality: 'aac-320',
              sourceAudioCodec: null,
              videoFormat: videoFormatSpec.id,
              audioFilter,
              forceUniversalAac: true,
              hevcTag,
            });
            result = await spawnFfmpeg(universalMuxArgs);
            mediaProbe =
              !clientAborted && result.code === 0
                ? await probeExportedMediaStreams(outputPath)
                : null;
          }
        } else {
          await fs.promises.copyFile(tempWrappedVideoPath, outputPath);
          result = wrapRes;
          mediaProbe = await probeExportedMediaStreams(outputPath);
        }
      };

      if (
        bitstreamPath &&
        !clientAborted &&
        (result.code !== 0 || (mediaProbe !== null && !isProbeHealthy(mediaProbe)))
      ) {
        console.warn(
          'Primary WebCodecs bitstream remux failed verification; running two-step container mux fallback (Pass 3a: strip in-band headers).',
          {
            code: result.code,
            reason: mediaProbe ? evaluateProbe(mediaProbe).reason : 'ffmpeg-exit-error',
            mediaProbe,
          }
        );
        await runTwoStepBitstreamFallback(true);

        const pass3aHealth = mediaProbe ? evaluateProbe(mediaProbe) : null;
        if (!clientAborted && (result.code !== 0 || (pass3aHealth !== null && !pass3aHealth.videoOk))) {
          console.warn(
            'Two-step Pass 3a still incomplete; retrying Pass 3b preserving in-band parameter sets (hev1).',
            {
              code: result.code,
              reason: pass3aHealth?.reason ?? 'ffmpeg-exit-error',
              mediaProbe,
            }
          );
          await runTwoStepBitstreamFallback(false);
        }
      }

      // Automatic fallback 4 (MJPEG / video paths): if audio stream verification failed, retry with AAC 320k
      if (
        !bitstreamPath &&
        includeAudio &&
        !clientAborted &&
        result.code === 0 &&
        mediaProbe !== null &&
        !isProbeHealthy(mediaProbe) &&
        audioQuality !== 'aac-320'
      ) {
        console.warn('Re-encoding audio to AAC 320k after post-export audio verification failure.');
        forcedUniversalAac = true;
        const retryArgs = framesPath
          ? buildHevcMjpegFfmpegArgs({
              framesPath,
              audioPath: audioPath ?? null,
              outputPath,
              width: targetWidth,
              height: targetHeight,
              fps: targetFps,
              clipStartSec,
              clipDurationSec,
              crf: 21,
              videoBitrateBps: targetBitrateBps,
              preset: 'veryfast',
              audioQuality: 'aac-320',
              sourceAudioCodec: null,
              gpuBackend: usedBackend,
              skipScale: true,
              normalizeColorRange: true,
              nvencPreset: usedNvencPreset,
              videoFormat: videoFormatSpec.id,
              includeAudio: true,
              audioFilter,
            })
          : buildHevcFfmpegArgs({
              inputPath: videoPath!,
              outputPath,
              width: Number.isFinite(widthRaw) && widthRaw > 0 ? targetWidth : undefined,
              height: Number.isFinite(heightRaw) && heightRaw > 0 ? targetHeight : undefined,
              fps: targetFps,
              crf: 21,
              videoBitrateBps: targetBitrateBps,
              preset: 'veryfast',
              audioQuality: 'aac-320',
              sourceAudioCodec: null,
              gpuBackend: usedBackend,
              nvencPreset: usedNvencPreset,
              videoFormat: videoFormatSpec.id,
              includeAudio: true,
              audioFilter,
            });
        result = await spawnFfmpeg(retryArgs);
        mediaProbe =
          !clientAborted && result.code === 0
            ? await probeExportedMediaStreams(outputPath)
            : null;
      }

      if (clientAborted) {
        cleanupFiles();
        return;
      }

      if (result.spawnErr) {
        console.error('FFmpeg spawn error:', result.spawnErr);
        cleanupFiles();
        if (!res.headersSent) {
          res.status(500).json({
            error: 'Server FFmpeg media encoder is unavailable.',
          });
        }
        return;
      }

      if (result.code !== 0) {
        console.error(`FFmpeg export failed (code ${result.code}):`, result.stderr);
        cleanupFiles();
        if (!res.headersSent) {
          res.status(500).json({
            error: `Failed to encode video to .${videoFormatSpec.extension}.`,
          });
        }
        return;
      }

      const finalHealth = mediaProbe ? evaluateProbe(mediaProbe) : null;
      if (finalHealth && !finalHealth.videoOk) {
        console.error('Exported file failed final video duration/frame verification:', {
          reason: finalHealth.reason,
          clipDurationSec,
          targetFps,
          bitstream: Boolean(bitstreamPath),
          mediaProbe,
        });
        cleanupFiles();
        if (!res.headersSent) {
          if (bitstreamPath) {
            res.status(422).json({
              code: 'BITSTREAM_INCOMPLETE',
              error:
                'Hardware WebCodecs GPU bitstream failed duration/frame verification; falling back to server encoder.',
              reason: finalHealth.reason,
            });
          } else {
            res.status(500).json({
              error: `Exported video stream was incomplete (${finalHealth.reason ?? 'unknown video verification error'}).`,
            });
          }
        }
        return;
      }

      if (includeAudio && finalHealth && !finalHealth.audioOk) {
        console.error('Exported file failed final audio verification:', {
          reason: finalHealth.reason,
          mediaProbe,
        });
        cleanupFiles();
        if (!res.headersSent) {
          res.status(500).json({
            error:
              'Audio track could not be muxed cleanly into the exported video. Please try AAC 320k or re-upload the audio file.',
          });
        }
        return;
      }

      const finalAudioMode = includeAudio
        ? forcedUniversalAac
          ? 'aac-320'
          : resolveMp4AudioEncodeArgs(audioQuality, usedAudioCodecHint, {
              videoFormat: videoFormatSpec.id,
              hasAudioFilter: Boolean(audioFilter),
            }).modeLabel
        : 'none';
      const stat = await fs.promises.stat(outputPath);
      const isWebCodecsGpu = Boolean(bitstreamPath);
      const videoCodecHeader = isWebCodecsGpu
        ? bitstreamCodec
        : videoFormatSpec.id === 'webm-vp9'
          ? 'vp9'
          : videoFormatSpec.id === 'mov-prores'
            ? 'prores'
            : videoFormatSpec.id === 'gif-hq'
              ? 'gif'
              : videoFormatSpec.id === 'mp4-h264' ||
                  videoFormatSpec.id === 'mov-studio' ||
                  videoFormatSpec.id === 'ts-mpeg'
                ? 'h264'
                : 'hevc';
      const videoEncoderHeader = isWebCodecsGpu
        ? `webcodecs-${bitstreamCodec}-gpu`
        : videoFormatSpec.id === 'webm-vp9'
          ? 'libvpx-vp9'
          : videoFormatSpec.id === 'mov-prores'
            ? 'prores_ks'
            : videoFormatSpec.id === 'gif-hq'
              ? 'gif-palettegen'
              : videoCodecHeader === 'h264'
                ? usedBackend === 'cpu'
                  ? 'libx264'
                  : `h264_${usedBackend}`
                : getEncoderNameForBackend(usedBackend);

      res.setHeader('Content-Type', videoFormatSpec.mimeType);
      res.setHeader('Content-Disposition', `attachment; filename="${downloadFilename}"`);
      res.setHeader('Content-Length', String(stat.size));
      res.setHeader('X-Video-Format', videoFormatSpec.id);
      res.setHeader('X-Export-Mode', streamMode);
      res.setHeader('X-Video-Codec', videoCodecHeader);
      res.setHeader('X-Video-Encoder', videoEncoderHeader);
      res.setHeader('X-Gpu-Accelerated', isWebCodecsGpu || usedBackend !== 'cpu' ? 'true' : 'false');
      res.setHeader('X-Audio-Mode', finalAudioMode);
      res.setHeader(
        'X-Audio-Verified',
        includeAudio && mediaProbe?.probeAvailable && mediaProbe.hasAudio ? 'true' : 'false'
      );
      res.setHeader(
        'X-Audio-Mastered',
        includeAudio && hasActiveAudioMasterProcessing(audioMaster) ? 'true' : 'false'
      );
      res.setHeader('X-Export-Fps', String(targetFps));
      res.setHeader('X-Video-Rate-Control', 'CBR');
      res.setHeader('X-Video-Bitrate-Mbps', String(Math.round(targetBitrateBps / 1_000_000)));

      const stream = fs.createReadStream(outputPath);
      stream.on('error', (streamErr) => {
        console.error('Error streaming exported video:', streamErr);
        cleanupFiles();
        if (!res.headersSent) {
          res.status(500).json({ error: 'Failed to read encoded video output.' });
        } else {
          res.destroy();
        }
      });
      res.on('finish', cleanupFiles);
      stream.pipe(res);
    } catch (err) {
      console.error('Export error:', err);
      cleanupFiles();
      if (!res.headersSent) {
        res.status(500).json({ error: 'Encoded video output file could not be verified.' });
      }
    }
  }
);

// ============================================================================
// Live Streaming Export Pipeline (/api/export/stream/*)
// Pipes compact frame bursts straight into live GPU NVENC / HW encoders as the
// browser renders, eliminating multi-GB RAM crashes and lighting up Video Encode
// from frame #1.
// ============================================================================

const STREAM_TEMP_ROOT = path.resolve(os.tmpdir(), 'vexora-stream-exports');

interface StreamSegmentState {
  index: number;
  mode: 'live-pipe' | 'spool-disk';
  mkvPath: string;
  spoolPath: string;
  spoolStream: fs.WriteStream | null;
  proc: ReturnType<typeof spawn> | null;
  procExitPromise: Promise<{ code: number | null; stderr: string; spawnErr?: Error }> | null;
  procExited: boolean;
  procExitCode: number | null;
  procStderr: string;
  usedBackend: GpuEncoderBackend;
  usedNvencPreset: NvencPreset;
  chunksReceived: number;
  bytesReceived: number;
  firstChunkBackup: Buffer | null;
  ended: boolean;
  encodedReady: boolean;
  spooledEncodePromise: Promise<void> | null;
  writeChain: Promise<void>;
}

interface StreamingExportSession {
  sessionId: string;
  tempDir: string;
  createdAt: number;
  lastActivityAt: number;
  inputKind: 'mjpeg' | 'bitstream';
  bitstreamCodec: BitstreamVideoCodec;
  segmentCount: number;
  streamMode: ReturnType<typeof normalizeExportStreamMode>;
  includeAudio: boolean;
  audioPath: string | null;
  audioMaster: AudioMasterConfig;
  videoFormatSpec: ReturnType<typeof getVideoFormatSpec>;
  targetWidth: number;
  targetHeight: number;
  targetBitrateBps: number;
  targetFps: ReturnType<typeof normalizeExportFps>;
  audioQuality: ReturnType<typeof normalizeExportAudioQuality>;
  clipStartSec: number;
  clipDurationSec: number | undefined;
  audioFilter: string | null;
  downloadFilename: string;
  preferredBackend: GpuEncoderBackend;
  usedBackend: GpuEncoderBackend;
  sourceAudioCodec: string | null;
  maxConcurrentEncoders: number;
  guardSensitivity: 'aggressive' | 'standard' | 'relaxed';
  gpuUtilizationMode: 'balanced' | 'max-gpu';
  segments: StreamSegmentState[];
  activeEncoderCount: number;
  aborted: boolean;
  cleaned: boolean;
  finalizing: boolean;
}

function getServerMemorySnapshot() {
  const totalBytes = Math.max(1, os.totalmem());
  const freeBytes = Math.max(0, os.freemem());
  const usedBytes = Math.max(0, totalBytes - freeBytes);
  const procMem = process.memoryUsage();
  return {
    totalMb: Math.round(totalBytes / (1024 * 1024)),
    freeMb: Math.round(freeBytes / (1024 * 1024)),
    usedMb: Math.round(usedBytes / (1024 * 1024)),
    usedRatio: Number(Math.min(1, Math.max(0, usedBytes / totalBytes)).toFixed(4)),
    serverRssMb: Math.round(procMem.rss / (1024 * 1024)),
    serverHeapMb: Math.round(procMem.heapUsed / (1024 * 1024)),
  };
}

app.get('/api/system/memory', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json(getServerMemorySnapshot());
});

const activeStreamSessions = new Map<string, StreamingExportSession>();

interface CompletedExportDownload {
  token: string;
  filePath: string;
  tempDir: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: number;
  expiresAt: number;
}

const MAX_COMPLETED_EXPORT_DOWNLOADS = 6;
const COMPLETED_EXPORT_TTL_MS = 15 * 60 * 1000;
const completedExportDownloads = new Map<string, CompletedExportDownload>();
const DOWNLOAD_TOKEN_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function cleanupCompletedExportDownload(entry: CompletedExportDownload): Promise<void> {
  completedExportDownloads.delete(entry.token);
  await fs.promises.rm(entry.tempDir, { recursive: true, force: true }).catch(() => undefined);
}

async function registerCompletedExportDownload(options: {
  outputPath: string;
  tempDir: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
}): Promise<string> {
  // Evict oldest entries if registry is full so disk usage stays bounded
  while (completedExportDownloads.size >= MAX_COMPLETED_EXPORT_DOWNLOADS) {
    const oldest = completedExportDownloads.values().next().value as
      | CompletedExportDownload
      | undefined;
    if (!oldest) break;
    await cleanupCompletedExportDownload(oldest);
  }

  // Delete intermediate segment/spool files right away, keeping only the finalized output file
  const keepName = path.basename(options.outputPath);
  try {
    const entries = await fs.promises.readdir(options.tempDir);
    await Promise.all(
      entries
        .filter((name) => name !== keepName)
        .map((name) =>
          fs.promises.rm(path.join(options.tempDir, name), { recursive: true, force: true }).catch(() => undefined)
        )
    );
  } catch {
    // Ignore cleanup errors on intermediate files
  }

  const token = crypto.randomUUID();
  const now = Date.now();
  completedExportDownloads.set(token, {
    token,
    filePath: options.outputPath,
    tempDir: options.tempDir,
    filename: options.filename.replace(/[\r\n"]/g, '_'),
    mimeType: options.mimeType,
    sizeBytes: options.sizeBytes,
    createdAt: now,
    expiresAt: now + COMPLETED_EXPORT_TTL_MS,
  });
  return token;
}

function writeBufferWithBackpressure(
  writable: NodeJS.WritableStream,
  chunk: Buffer
): Promise<void> {
  return new Promise((resolve, reject) => {
    const onError = (err: Error) => {
      cleanup();
      reject(err);
    };
    const onClose = () => {
      cleanup();
      reject(new Error('Target stream closed before chunk write completed.'));
    };
    const onDrain = () => {
      cleanup();
      resolve();
    };
    const cleanup = () => {
      writable.off('error', onError);
      writable.off('close', onClose);
      writable.off('drain', onDrain);
    };

    writable.on('error', onError);
    writable.on('close', onClose);

    try {
      const ok = writable.write(chunk);
      if (ok) {
        cleanup();
        resolve();
      } else {
        writable.once('drain', onDrain);
      }
    } catch (err) {
      cleanup();
      reject(err instanceof Error ? err : new Error(String(err)));
    }
  });
}

function closeWriteStreamSafe(stream: fs.WriteStream | null): Promise<void> {
  if (!stream) return Promise.resolve();
  return new Promise((resolve) => {
    if (stream.writableEnded || stream.closed) {
      resolve();
      return;
    }
    const done = () => resolve();
    stream.once('finish', done);
    stream.once('close', done);
    stream.once('error', done);
    try {
      stream.end();
    } catch {
      resolve();
    }
  });
}

async function cleanupStreamSession(
  session: StreamingExportSession,
  options?: { preserveOutputDir?: boolean }
): Promise<void> {
  if (session.cleaned) return;
  session.cleaned = true;
  session.aborted = true;
  activeStreamSessions.delete(session.sessionId);

  for (const seg of session.segments) {
    seg.firstChunkBackup = null;
    if (seg.proc && !seg.procExited) {
      try {
        seg.proc.stdin?.destroy();
      } catch {
        // Ignore
      }
      try {
        seg.proc.kill('SIGKILL');
      } catch {
        // Ignore
      }
    }
    if (seg.spoolStream) {
      try {
        seg.spoolStream.destroy();
      } catch {
        // Ignore
      }
      seg.spoolStream = null;
    }
  }

  if (session.audioPath) {
    await fs.promises.unlink(session.audioPath).catch(() => undefined);
  }
  if (!options?.preserveOutputDir) {
    await fs.promises.rm(session.tempDir, { recursive: true, force: true }).catch(() => undefined);
  }
}

// Reap stale streaming sessions & expired disk-backed export downloads every 2 minutes
const streamReaperTimer = setInterval(() => {
  const now = Date.now();
  for (const session of activeStreamSessions.values()) {
    if (!session.finalizing && now - session.lastActivityAt > STREAM_SESSION_TTL_MS) {
      void cleanupStreamSession(session);
    }
  }
  for (const entry of completedExportDownloads.values()) {
    if (now > entry.expiresAt) {
      void cleanupCompletedExportDownload(entry);
    }
  }
}, 2 * 60 * 1000);
streamReaperTimer.unref?.();

function spawnLiveSegmentEncoder(
  session: StreamingExportSession,
  seg: StreamSegmentState
): void {
  const ffmpegArgs = buildStreamSegmentFfmpegArgs({
    inputPath: 'pipe:0',
    outputPath: seg.mkvPath,
    width: session.targetWidth,
    height: session.targetHeight,
    fps: session.targetFps,
    gpuBackend: seg.usedBackend,
    nvencPreset: seg.usedNvencPreset,
    videoFormat: session.videoFormatSpec.id,
    videoBitrateBps: session.targetBitrateBps,
    multiSession: session.maxConcurrentEncoders > 1,
    guardSensitivity: session.guardSensitivity,
    gpuUtilizationMode: session.gpuUtilizationMode,
  });

  const proc = spawn(FFMPEG_BIN, ffmpegArgs, { stdio: ['pipe', 'ignore', 'pipe'] });
  seg.proc = proc;
  seg.procExited = false;
  seg.procExitCode = null;
  seg.procStderr = '';
  session.activeEncoderCount += 1;

  proc.stdin?.on('error', () => {
    // Handled via proc exit / chunk write recovery
  });

  proc.stderr?.on('data', (chunk: Buffer) => {
    seg.procStderr = (seg.procStderr + chunk.toString('utf8')).slice(-2500);
  });

  seg.procExitPromise = new Promise((resolve) => {
    let settled = false;
    const finish = (code: number | null, spawnErr?: Error) => {
      if (settled) return;
      settled = true;
      seg.procExited = true;
      seg.procExitCode = code;
      session.activeEncoderCount = Math.max(0, session.activeEncoderCount - 1);
      if (code === 0) {
        seg.encodedReady = true;
      }
      resolve({ code, stderr: seg.procStderr, spawnErr });
      // Immediately schedule any waiting spooled segments into the newly freed NVENC slot
      maybeScheduleSpooledSegments(session);
    };
    proc.on('error', (err) => finish(-1, err));
    proc.on('close', (code) => finish(code));
  });
}

async function encodeSpooledMjpegSegment(
  session: StreamingExportSession,
  seg: StreamSegmentState
): Promise<void> {
  if (session.aborted || seg.encodedReady) return;
  await closeWriteStreamSafe(seg.spoolStream);
  seg.spoolStream = null;

  const runWith = (backend: GpuEncoderBackend, nvPreset: NvencPreset) =>
    new Promise<{ code: number | null; stderr: string; spawnErr?: Error }>((resolve) => {
      const args = buildStreamSegmentFfmpegArgs({
        inputPath: seg.spoolPath,
        outputPath: seg.mkvPath,
        width: session.targetWidth,
        height: session.targetHeight,
        fps: session.targetFps,
        gpuBackend: backend,
        nvencPreset: nvPreset,
        videoFormat: session.videoFormatSpec.id,
        videoBitrateBps: session.targetBitrateBps,
        multiSession: session.maxConcurrentEncoders > 1,
        guardSensitivity: session.guardSensitivity,
        gpuUtilizationMode: session.gpuUtilizationMode,
      });
      const proc = spawn(FFMPEG_BIN, args, { stdio: ['ignore', 'ignore', 'pipe'] });
      seg.proc = proc;
      seg.procExited = false;
      let stderrTail = '';
      proc.stderr?.on('data', (chunk: Buffer) => {
        stderrTail = (stderrTail + chunk.toString('utf8')).slice(-2500);
      });
      proc.on('error', (err) => {
        seg.procExited = true;
        resolve({ code: -1, stderr: stderrTail, spawnErr: err });
      });
      proc.on('close', (code) => {
        seg.procExited = true;
        resolve({ code, stderr: stderrTail });
      });
    });

  session.activeEncoderCount += 1;
  try {
    let backend: GpuEncoderBackend = session.preferredBackend;
    let nvPreset: NvencPreset = detectedNvencPreset;
    let result = await runWith(backend, nvPreset);

    if (!session.aborted && result.code !== 0 && backend === 'nvenc' && nvPreset === 'p4-hq') {
      nvPreset = 'p4';
      result = await runWith('nvenc', nvPreset);
    }
    if (!session.aborted && result.code !== 0 && backend === 'nvenc' && nvPreset === 'p4') {
      nvPreset = 'fast';
      result = await runWith('nvenc', nvPreset);
    }
    if (!session.aborted && result.code !== 0 && backend !== 'cpu') {
      console.warn(
        `Streamed segment #${seg.index} GPU encoder (${getEncoderNameForBackend(backend)}) failed; falling back to CPU:`,
        result.stderr
      );
      backend = 'cpu';
      result = await runWith('cpu', nvPreset);
    }

    if (session.aborted) return;
    if (result.code !== 0) {
      throw new Error(
        `Segment #${seg.index} encode failed: ${result.stderr || result.spawnErr?.message || 'Unknown FFmpeg error'}`
      );
    }

    seg.usedBackend = backend;
    seg.usedNvencPreset = nvPreset;
    if (backend === 'cpu') {
      session.usedBackend = 'cpu';
    }
    seg.encodedReady = true;
    // Free spooled MJPEG disk space as soon as its HEVC/H.264 .mkv segment is written
    await fs.promises.unlink(seg.spoolPath).catch(() => undefined);
  } finally {
    session.activeEncoderCount = Math.max(0, session.activeEncoderCount - 1);
    maybeScheduleSpooledSegments(session);
  }
}

function maybeScheduleSpooledSegments(session: StreamingExportSession): void {
  if (session.aborted || session.inputKind !== 'mjpeg') return;
  for (const seg of session.segments) {
    if (session.activeEncoderCount >= session.maxConcurrentEncoders) break;
    if (
      seg.mode === 'spool-disk' &&
      seg.ended &&
      !seg.encodedReady &&
      !seg.spooledEncodePromise &&
      seg.bytesReceived > 0
    ) {
      seg.spooledEncodePromise = encodeSpooledMjpegSegment(session, seg);
      // Attach no-op catch so unhandledRejection doesn't fire before /finish awaits it
      seg.spooledEncodePromise.catch(() => undefined);
    }
  }
}

async function convertSegmentToDiskSpool(
  seg: StreamSegmentState,
  extraChunk?: Buffer
): Promise<void> {
  if (seg.proc && !seg.procExited) {
    try {
      seg.proc.stdin?.destroy();
    } catch {
      // Ignore
    }
    try {
      seg.proc.kill('SIGKILL');
    } catch {
      // Ignore
    }
  }
  seg.mode = 'spool-disk';
  if (!seg.spoolStream) {
    seg.spoolStream = fs.createWriteStream(seg.spoolPath, {
      flags: 'a',
      highWaterMark: 2 * 1024 * 1024,
    });
  }
  if (seg.firstChunkBackup) {
    const backup = seg.firstChunkBackup;
    seg.firstChunkBackup = null;
    await writeBufferWithBackpressure(seg.spoolStream, backup);
  }
  if (extraChunk && extraChunk.byteLength > 0) {
    await writeBufferWithBackpressure(seg.spoolStream, extraChunk);
  }
}

app.post('/api/export/stream/start', exportUpload.single('audio'), async (req, res) => {
  const audioFile = req.file;
  const audioPath = audioFile?.path ?? null;

  if (activeStreamSessions.size >= MAX_ACTIVE_STREAM_SESSIONS) {
    if (audioPath) void fs.promises.unlink(audioPath).catch(() => undefined);
    res.status(429).json({
      error: 'Too many concurrent export sessions are active. Please wait for an export to finish.',
    });
    return;
  }

  const streamMode = normalizeExportStreamMode(req.body?.streamMode);
  const includeAudio = streamMode !== 'video-only' && Boolean(audioPath);
  const videoFormatSpec = getVideoFormatSpec(req.body?.videoFormat);
  const audioMaster = parseAudioMasterBody(req.body?.audioMaster);

  const inputKind: 'mjpeg' | 'bitstream' =
    req.body?.inputKind === 'bitstream' ? 'bitstream' : 'mjpeg';
  const bitstreamCodec: BitstreamVideoCodec =
    req.body?.bitstreamCodec === 'h264' ? 'h264' : 'hevc';

  const segmentCountRaw = Number(req.body?.segmentCount);
  const segmentCount = Math.max(
    1,
    Math.min(8, Number.isFinite(segmentCountRaw) ? Math.floor(segmentCountRaw) : 1)
  );

  const widthRaw = Number(req.body?.width);
  const heightRaw = Number(req.body?.height);
  const clipStartRaw = Number(req.body?.clipStart);
  const clipDurationRaw = Number(req.body?.clipDuration);

  const targetWidth = normalizeEvenDimension(widthRaw, 1920);
  const targetHeight = normalizeEvenDimension(heightRaw, 1080);
  const targetBitrateBps = resolveCbrTargetBitrateBps(targetWidth, targetHeight);
  const targetFps = normalizeExportFps(req.body?.fps);
  const audioQuality = normalizeExportAudioQuality(req.body?.audioQuality);
  const gpuRequested =
    req.body?.gpuAcceleration !== 'false' && req.body?.gpuAcceleration !== 'off';
  const rawSensitivity = req.body?.guardSensitivity;
  const guardSensitivity: 'aggressive' | 'standard' | 'relaxed' =
    rawSensitivity === 'aggressive' || rawSensitivity === 'relaxed'
      ? rawSensitivity
      : 'standard';
  const gpuUtilizationMode: 'balanced' | 'max-gpu' =
    req.body?.gpuUtilizationMode === 'balanced' ? 'balanced' : 'max-gpu';

  const clipStartSec = Number.isFinite(clipStartRaw) && clipStartRaw >= 0 ? clipStartRaw : 0;
  const clipDurationSec =
    Number.isFinite(clipDurationRaw) && clipDurationRaw > 0 ? clipDurationRaw : undefined;
  const audioFilter = includeAudio
    ? buildFfmpegAudioMasterFilter(audioMaster, clipDurationSec)
    : null;
  const downloadFilename = buildMediaExportFilename(
    typeof req.body?.filename === 'string' ? req.body.filename : 'trgvc-clip',
    videoFormatSpec.extension,
    streamMode === 'video-only' ? 'video-only' : undefined
  );

  const sessionId = crypto.randomUUID();
  const tempDir = path.resolve(STREAM_TEMP_ROOT, sessionId);
  if (!tempDir.startsWith(STREAM_TEMP_ROOT + path.sep)) {
    if (audioPath) void fs.promises.unlink(audioPath).catch(() => undefined);
    res.status(500).json({ error: 'Invalid export session path.' });
    return;
  }

  try {
    await fs.promises.mkdir(tempDir, { recursive: true });
    const caps = await getExportCapabilities();
    const isCpuOnlyStreamFormat =
      videoFormatSpec.id === 'webm-vp9' ||
      videoFormatSpec.id === 'mov-prores' ||
      videoFormatSpec.id === 'gif-hq';
    const preferredBackend: GpuEncoderBackend =
      isCpuOnlyStreamFormat
        ? 'cpu'
        : gpuRequested && caps.gpuAvailable
          ? caps.activeBackend
          : 'cpu';

    const sourceAudioCodec =
      includeAudio && audioPath ? await probeSourceAudioCodec(audioPath) : null;
    const maxConcurrentEncoders =
      inputKind === 'mjpeg'
        ? getMaxConcurrentLiveServerEncoders(preferredBackend, segmentCount, gpuUtilizationMode)
        : 0;

    const segments: StreamSegmentState[] = [];
    for (let i = 0; i < segmentCount; i++) {
      const shouldPipeLive = inputKind === 'mjpeg' && i < maxConcurrentEncoders;
      const seg: StreamSegmentState = {
        index: i,
        mode: shouldPipeLive ? 'live-pipe' : 'spool-disk',
        mkvPath: path.join(tempDir, `seg-${i}.mkv`),
        spoolPath: path.join(
          tempDir,
          inputKind === 'bitstream' ? `seg-${i}.${bitstreamCodec}` : `seg-${i}.mjpeg`
        ),
        spoolStream: null,
        proc: null,
        procExitPromise: null,
        procExited: false,
        procExitCode: null,
        procStderr: '',
        usedBackend: preferredBackend,
        usedNvencPreset: detectedNvencPreset,
        chunksReceived: 0,
        bytesReceived: 0,
        firstChunkBackup: null,
        ended: false,
        encodedReady: false,
        spooledEncodePromise: null,
        writeChain: Promise.resolve(),
      };
      segments.push(seg);
    }

    const session: StreamingExportSession = {
      sessionId,
      tempDir,
      createdAt: Date.now(),
      lastActivityAt: Date.now(),
      inputKind,
      bitstreamCodec,
      segmentCount,
      streamMode,
      includeAudio,
      audioPath,
      audioMaster,
      videoFormatSpec,
      targetWidth,
      targetHeight,
      targetBitrateBps,
      targetFps,
      audioQuality,
      clipStartSec,
      clipDurationSec,
      audioFilter,
      downloadFilename,
      preferredBackend,
      usedBackend: preferredBackend,
      sourceAudioCodec,
      maxConcurrentEncoders,
      guardSensitivity,
      gpuUtilizationMode,
      segments,
      activeEncoderCount: 0,
      aborted: false,
      cleaned: false,
      finalizing: false,
    };

    // Spawn live NVENC / HW FFmpeg pipes immediately so GPU Video Encode runs in parallel with rendering
    let liveEncoderCount = 0;
    for (const seg of segments) {
      if (seg.mode === 'live-pipe') {
        spawnLiveSegmentEncoder(session, seg);
        liveEncoderCount += 1;
      }
    }

    activeStreamSessions.set(sessionId, session);

    const resolveStreamEncoderLabel = (
      backend: GpuEncoderBackend,
      formatId: string
    ): string => {
      if (formatId === 'webm-vp9') return 'libvpx-vp9';
      if (formatId === 'mov-prores') return 'prores_ks';
      if (formatId === 'gif-hq') return 'gif-palettegen';
      const hevcName = getEncoderNameForBackend(backend);
      if (formatId === 'mp4-h264' || formatId === 'mov-studio' || formatId === 'ts-mpeg') {
        return hevcName.replace(/^hevc_/, 'h264_').replace(/^libx265$/, 'libx264');
      }
      return hevcName;
    };

    res.json({
      sessionId,
      backend: preferredBackend,
      encoder: resolveStreamEncoderLabel(preferredBackend, videoFormatSpec.id),
      liveEncoderCount,
      maxConcurrentEncoders,
      segmentCount,
    });
  } catch (err) {
    if (audioPath) void fs.promises.unlink(audioPath).catch(() => undefined);
    await fs.promises.rm(tempDir, { recursive: true, force: true }).catch(() => undefined);
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to initialize streaming export session.',
    });
  }
});

app.post(
  '/api/export/stream/:sessionId/chunk',
  express.raw({ type: 'application/octet-stream', limit: STREAM_MAX_CHUNK_BYTES }),
  async (req, res) => {
    const { sessionId } = req.params;
    if (!isValidStreamSessionId(sessionId)) {
      res.status(400).json({ error: 'Invalid streaming export session ID.' });
      return;
    }
    const session = activeStreamSessions.get(sessionId);
    if (!session || session.aborted || session.finalizing) {
      res.status(404).json({ error: 'Streaming export session not found or already closed.' });
      return;
    }

    const segIdx = Number(req.query.segment);
    if (!Number.isInteger(segIdx) || segIdx < 0 || segIdx >= session.segmentCount) {
      res.status(400).json({ error: 'Invalid export segment index.' });
      return;
    }

    const chunkBuffer = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    // Drop Express request reference immediately so V8/Node can reclaim the Buffer as soon as write completes
    req.body = undefined;
    const chunkByteLength = chunkBuffer.byteLength;
    if (chunkByteLength === 0) {
      res.status(400).json({ error: 'Empty chunk payload.' });
      return;
    }

    session.lastActivityAt = Date.now();
    const seg = session.segments[segIdx];

    const op = seg.writeChain.then(async () => {
      if (session.aborted) {
        throw new Error('Export session aborted.');
      }

      const isFirstChunk = seg.chunksReceived === 0;
      seg.chunksReceived += 1;
      seg.bytesReceived += chunkByteLength;

      if (seg.mode === 'live-pipe') {
        // Self-healing recovery: if live NVENC session exited on chunk #0 (e.g. older driver session cap),
        // seamlessly spill chunk #0 + current chunk to disk and encode once a live NVENC slot frees.
        if (!seg.proc || seg.procExited || !seg.proc.stdin || seg.proc.stdin.destroyed) {
          if (seg.firstChunkBackup || isFirstChunk) {
            await convertSegmentToDiskSpool(seg, chunkBuffer);
            return;
          }
          throw new Error(
            `Live GPU encoder for segment #${seg.index} stopped unexpectedly: ${seg.procStderr || 'pipe closed'}`
          );
        }

        if (isFirstChunk) {
          // Keep chunk #0 until chunk #1 write succeeds (guards against NVENC init rejection)
          seg.firstChunkBackup = Buffer.from(chunkBuffer);
        }

        try {
          await writeBufferWithBackpressure(seg.proc.stdin, chunkBuffer);
          if (!isFirstChunk && seg.firstChunkBackup) {
            // Chunk #1 wrote cleanly into live NVENC — drop chunk #0 backup immediately
            seg.firstChunkBackup = null;
          }
        } catch (writeErr) {
          if (seg.firstChunkBackup || isFirstChunk) {
            await convertSegmentToDiskSpool(seg, isFirstChunk ? undefined : chunkBuffer);
            return;
          }
          throw writeErr;
        }
        return;
      }

      // Spooled disk mode (used for bitstream segments or segments waiting for an NVENC slot)
      if (!seg.spoolStream) {
        seg.spoolStream = fs.createWriteStream(seg.spoolPath, {
          flags: 'a',
          highWaterMark: 2 * 1024 * 1024,
        });
      }
      await writeBufferWithBackpressure(seg.spoolStream, chunkBuffer);
    });

    // Keep writeChain alive even if one chunk errors so future cleanup never hangs
    seg.writeChain = op.catch(() => undefined);

    try {
      await op;
      res.json({
        ok: true,
        bytes: chunkByteLength,
        mode: seg.mode,
        memory: getServerMemorySnapshot(),
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to stream frame chunk to encoder.',
      });
    }
  }
);

app.post('/api/export/stream/:sessionId/segment-done', async (req, res) => {
  const { sessionId } = req.params;
  if (!isValidStreamSessionId(sessionId)) {
    res.status(400).json({ error: 'Invalid streaming export session ID.' });
    return;
  }
  const session = activeStreamSessions.get(sessionId);
  if (!session || session.aborted) {
    res.status(404).json({ error: 'Streaming export session not found.' });
    return;
  }

  const segIdx = Number(req.query.segment ?? req.body?.segment);
  if (!Number.isInteger(segIdx) || segIdx < 0 || segIdx >= session.segmentCount) {
    res.status(400).json({ error: 'Invalid export segment index.' });
    return;
  }

  session.lastActivityAt = Date.now();
  const seg = session.segments[segIdx];
  await seg.writeChain;
  seg.ended = true;

  if (seg.mode === 'live-pipe') {
    if (seg.procExited && seg.procExitCode !== 0 && seg.firstChunkBackup) {
      // Single-chunk segment whose live NVENC exited during init: recover seamlessly via disk spool
      await convertSegmentToDiskSpool(seg);
      await closeWriteStreamSafe(seg.spoolStream);
      seg.spoolStream = null;
      maybeScheduleSpooledSegments(session);
    } else if (seg.proc && seg.proc.stdin && !seg.proc.stdin.destroyed) {
      try {
        seg.proc.stdin.end();
      } catch {
        // Ignore close error
      }
    }
  } else if (seg.mode === 'spool-disk') {
    await closeWriteStreamSafe(seg.spoolStream);
    seg.spoolStream = null;
    maybeScheduleSpooledSegments(session);
  }

  res.json({ ok: true, mode: seg.mode });
});

app.delete('/api/export/stream/:sessionId', async (req, res) => {
  const { sessionId } = req.params;
  if (!isValidStreamSessionId(sessionId)) {
    res.status(400).json({ error: 'Invalid streaming export session ID.' });
    return;
  }
  const session = activeStreamSessions.get(sessionId);
  if (session) {
    await cleanupStreamSession(session);
  }
  res.json({ ok: true });
});

app.post('/api/export/stream/:sessionId/finish', async (req, res) => {
  const { sessionId } = req.params;
  if (!isValidStreamSessionId(sessionId)) {
    res.status(400).json({ error: 'Invalid streaming export session ID.' });
    return;
  }
  const session = activeStreamSessions.get(sessionId);
  if (!session || session.aborted) {
    res.status(404).json({ error: 'Streaming export session not found or already closed.' });
    return;
  }
  if (session.finalizing) {
    res.status(409).json({ error: 'Export session is already finalizing.' });
    return;
  }

  session.finalizing = true;
  session.lastActivityAt = Date.now();
  let activeMuxProc: ReturnType<typeof spawn> | null = null;

  res.on('close', () => {
    if (!res.writableEnded) {
      session.aborted = true;
      activeMuxProc?.kill('SIGKILL');
      void cleanupStreamSession(session);
    }
  });

  const spawnFfmpegMux = (
    args: string[]
  ): Promise<{ code: number | null; stderr: string; spawnErr?: Error }> =>
    new Promise((resolve) => {
      const proc = spawn(FFMPEG_BIN, args, { stdio: ['ignore', 'ignore', 'pipe'] });
      activeMuxProc = proc;
      let stderrTail = '';
      proc.stderr?.on('data', (chunk: Buffer) => {
        stderrTail = (stderrTail + chunk.toString('utf8')).slice(-2500);
      });
      proc.on('error', (err) => resolve({ code: -1, stderr: stderrTail, spawnErr: err }));
      proc.on('close', (code) => resolve({ code, stderr: stderrTail }));
    });

  const outputPath = path.join(
    session.tempDir,
    `final.${session.videoFormatSpec.extension}`
  );

  try {
    // 1. Flush any open segment write chains, pipes, and spool file descriptors
    for (const seg of session.segments) {
      await seg.writeChain;
      seg.ended = true;
      if (seg.mode === 'live-pipe' && seg.proc?.stdin && !seg.proc.stdin.destroyed) {
        try {
          seg.proc.stdin.end();
        } catch {
          // Ignore
        }
      }
      if (seg.spoolStream) {
        await closeWriteStreamSafe(seg.spoolStream);
        seg.spoolStream = null;
      }
    }

    let usedAudioCodecHint = session.sourceAudioCodec;
    let forcedUniversalAac = false;

    if (session.inputKind === 'mjpeg') {
      // 2A. Wait for every live-pipe encoder to finish; recover any chunk-0 failure via spool fallback
      for (const seg of session.segments) {
        if (seg.mode === 'live-pipe' && seg.procExitPromise) {
          const exitRes = await seg.procExitPromise;
          if (exitRes.code !== 0) {
            if (seg.firstChunkBackup && seg.chunksReceived <= 1) {
              await convertSegmentToDiskSpool(seg);
              await closeWriteStreamSafe(seg.spoolStream);
              seg.spoolStream = null;
            } else {
              throw new Error(
                `Live GPU encoder failed on segment #${seg.index}: ${exitRes.stderr || exitRes.spawnErr?.message || 'non-zero exit'}`
              );
            }
          } else {
            seg.firstChunkBackup = null;
          }
        }
      }

      // 2B. Encode any spooled segments in parallel up to maxConcurrentEncoders
      const spooledSegments = session.segments.filter(
        (seg) => seg.mode === 'spool-disk' && !seg.encodedReady && seg.bytesReceived > 0
      );
      if (spooledSegments.length > 0) {
        maybeScheduleSpooledSegments(session);
        // Wait for any already-scheduled spooled encodes, and drain any remaining ones
        const remainingQueue = [...spooledSegments];
        const workerLoops = Array.from(
          { length: Math.min(Math.max(1, session.maxConcurrentEncoders), remainingQueue.length) },
          async () => {
            while (remainingQueue.length > 0 && !session.aborted) {
              const seg = remainingQueue.shift();
              if (!seg || seg.encodedReady) continue;
              if (seg.spooledEncodePromise) {
                await seg.spooledEncodePromise;
              } else {
                seg.spooledEncodePromise = encodeSpooledMjpegSegment(session, seg);
                await seg.spooledEncodePromise;
              }
            }
          }
        );
        await Promise.all(workerLoops);
      }

      if (session.aborted) return;

      // Verify every non-empty segment produced a valid .mkv file
      const validMkvPaths: string[] = [];
      for (const seg of session.segments) {
        if (seg.bytesReceived <= 0) continue;
        const stat = await fs.promises.stat(seg.mkvPath).catch(() => null);
        if (!stat || stat.size < 256) {
          throw new Error(`Encoded segment #${seg.index} is missing or empty.`);
        }
        validMkvPaths.push(seg.mkvPath);
      }
      if (validMkvPaths.length === 0) {
        throw new Error('No video frames were received by the streaming export session.');
      }

      // 3A. Lossless -c:v copy concat + audio mux (~1-2 seconds even at 4K)
      const concatListPath = path.join(session.tempDir, 'concat.txt');
      const concatBody =
        validMkvPaths.map((p) => `file '${escapeFfmpegConcatPath(p)}'`).join('\n') + '\n';
      await fs.promises.writeFile(concatListPath, concatBody, 'utf8');

      const runConcatMux = (codecHint: string | null, forceAac: boolean) =>
        spawnFfmpegMux(
          buildStreamConcatMuxFfmpegArgs({
            concatListPath,
            audioPath: session.includeAudio ? session.audioPath : null,
            outputPath,
            clipStartSec: session.clipStartSec,
            clipDurationSec: session.clipDurationSec,
            audioQuality: forceAac ? 'aac-320' : session.audioQuality,
            sourceAudioCodec: codecHint,
            videoFormat: session.videoFormatSpec.id,
            includeAudio: session.includeAudio,
            audioFilter: session.audioFilter,
          })
        );

      let muxRes = await runConcatMux(usedAudioCodecHint, false);
      if (!session.aborted && muxRes.code !== 0 && session.includeAudio) {
        usedAudioCodecHint = null;
        muxRes = await runConcatMux(null, false);
      }
      if (!session.aborted && muxRes.code !== 0 && session.includeAudio) {
        forcedUniversalAac = true;
        muxRes = await runConcatMux(null, true);
      }
      if (session.aborted) return;
      if (muxRes.code !== 0) {
        throw new Error(`Final concat mux failed: ${muxRes.stderr || muxRes.spawnErr?.message}`);
      }
    } else {
      // 2C. WebCodecs streamed Annex-B bitstream: concatenate segment files on disk (zero RAM) -> remux
      const combinedPath = path.join(
        session.tempDir,
        `combined.${session.bitstreamCodec === 'h264' ? 'h264' : 'h265'}`
      );
      const outStream = fs.createWriteStream(combinedPath);
      try {
        for (const seg of session.segments) {
          if (seg.bytesReceived <= 0) continue;
          await new Promise<void>((resolve, reject) => {
            const rs = fs.createReadStream(seg.spoolPath);
            rs.on('error', reject);
            rs.on('end', resolve);
            rs.pipe(outStream, { end: false });
          });
        }
      } finally {
        await closeWriteStreamSafe(outStream);
      }

      const runBitstreamMux = (codecHint: string | null, forceAac: boolean) =>
        spawnFfmpegMux(
          buildBitstreamRemuxFfmpegArgs({
            bitstreamPath: combinedPath,
            codec: session.bitstreamCodec,
            audioPath: session.includeAudio ? session.audioPath : null,
            outputPath,
            fps: session.targetFps,
            clipStartSec: session.clipStartSec,
            clipDurationSec: session.clipDurationSec,
            audioQuality: forceAac ? 'aac-320' : session.audioQuality,
            sourceAudioCodec: codecHint,
            videoFormat: session.videoFormatSpec.id,
            includeAudio: session.includeAudio,
            audioFilter: session.audioFilter,
          })
        );

      let muxRes = await runBitstreamMux(usedAudioCodecHint, false);
      if (!session.aborted && muxRes.code !== 0 && session.includeAudio) {
        usedAudioCodecHint = null;
        muxRes = await runBitstreamMux(null, false);
      }
      if (!session.aborted && muxRes.code !== 0 && session.includeAudio) {
        forcedUniversalAac = true;
        muxRes = await runBitstreamMux(null, true);
      }
      if (session.aborted) return;
      if (muxRes.code !== 0) {
        throw new Error(`Bitstream remux failed: ${muxRes.stderr || muxRes.spawnErr?.message}`);
      }
    }

    // 4. Verify exported output health via ffprobe
    const stat = await fs.promises.stat(outputPath);
    if (!stat || stat.size < 1024) {
      throw new Error('Final streamed export output file is unexpectedly empty.');
    }

    const probe = await probeExportedMediaStreams(outputPath);
    const health = evaluateExportedMediaHealth(probe, {
      clipDurationSec: session.clipStartSec >= 0 ? session.clipDurationSec : 0,
      fps: session.targetFps,
      includeAudio: session.includeAudio,
    });
    if (!health.ok) {
      if (session.inputKind === 'bitstream') {
        await cleanupStreamSession(session);
        res.status(422).json({
          code: 'BITSTREAM_INCOMPLETE',
          reason: health.reason,
          error: health.reason || 'Hardware bitstream failed media integrity verification.',
        });
        return;
      }
      throw new Error(health.reason || 'Streamed export failed media integrity verification.');
    }

    const finalAudioMode = !session.includeAudio
      ? 'none'
      : forcedUniversalAac
        ? 'aac-320'
        : resolveMp4AudioEncodeArgs(session.audioQuality, usedAudioCodecHint, {
            videoFormat: session.videoFormatSpec.id,
            hasAudioFilter: Boolean(session.audioFilter),
          }).modeLabel;

    const finalCodec =
      session.inputKind === 'bitstream'
        ? session.bitstreamCodec
        : session.videoFormatSpec.id === 'webm-vp9'
          ? 'vp9'
          : session.videoFormatSpec.id === 'mov-prores'
            ? 'prores'
            : session.videoFormatSpec.id === 'gif-hq'
              ? 'gif'
              : session.videoFormatSpec.id === 'mp4-h264' ||
                  session.videoFormatSpec.id === 'mov-studio' ||
                  session.videoFormatSpec.id === 'ts-mpeg'
                ? 'h264'
                : 'hevc';

    const finalEncoder =
      session.inputKind === 'bitstream'
        ? session.bitstreamCodec === 'h264'
          ? 'webcodecs-h264'
          : 'webcodecs-hevc'
        : session.videoFormatSpec.id === 'webm-vp9'
          ? 'libvpx-vp9'
          : session.videoFormatSpec.id === 'mov-prores'
            ? 'prores_ks'
            : session.videoFormatSpec.id === 'gif-hq'
              ? 'gif-palettegen'
              : session.videoFormatSpec.id === 'mp4-h264' ||
                  session.videoFormatSpec.id === 'mov-studio' ||
                  session.videoFormatSpec.id === 'ts-mpeg'
                ? getEncoderNameForBackend(session.usedBackend)
                    .replace(/^hevc_/, 'h264_')
                    .replace(/^libx265$/, 'libx264')
                : getEncoderNameForBackend(session.usedBackend);

    const finalGpuUsed =
      session.inputKind === 'bitstream' ||
      (session.videoFormatSpec.id !== 'webm-vp9' &&
        session.videoFormatSpec.id !== 'mov-prores' &&
        session.videoFormatSpec.id !== 'gif-hq' &&
        session.usedBackend !== 'cpu');

    const finalBackend =
      session.inputKind === 'bitstream' ? 'webcodecs' : session.usedBackend;
    const finalPipeline =
      session.inputKind === 'bitstream'
        ? 'live-stream-webcodecs'
        : session.usedBackend === 'nvenc'
          ? 'live-stream-nvenc'
          : session.usedBackend === 'cpu'
            ? 'live-stream-cpu'
            : 'live-stream-gpu';
    const finalBitrateMbps = Math.round(session.targetBitrateBps / 1_000_000);

    const wantsFileUrl =
      req.query.delivery === 'file-url' ||
      String(req.headers['x-export-delivery'] || '').toLowerCase() === 'file-url';

    if (wantsFileUrl) {
      await cleanupStreamSession(session, { preserveOutputDir: true });
      const downloadToken = await registerCompletedExportDownload({
        outputPath,
        tempDir: session.tempDir,
        filename: session.downloadFilename,
        mimeType: session.videoFormatSpec.mimeType,
        sizeBytes: stat.size,
      });
      res.json({
        delivery: 'file-url',
        downloadUrl: `/api/export/download/${downloadToken}?download=1`,
        previewUrl: `/api/export/download/${downloadToken}`,
        filename: session.downloadFilename,
        sizeBytes: stat.size,
        codec: finalCodec,
        encoder: finalEncoder,
        gpuUsed: finalGpuUsed,
        audioMode: finalAudioMode,
        audioMastered: Boolean(session.audioFilter),
        fps: session.targetFps,
        bitrateMbps: finalBitrateMbps,
        backend: finalBackend,
        pipeline: finalPipeline,
      });
      return;
    }

    res.setHeader('Content-Type', session.videoFormatSpec.mimeType);
    res.setHeader('Content-Length', String(stat.size));
    res.setHeader('Content-Disposition', `attachment; filename="${session.downloadFilename}"`);
    res.setHeader('X-Video-Codec', finalCodec);
    res.setHeader('X-Video-Encoder', finalEncoder);
    res.setHeader('X-Gpu-Accelerated', finalGpuUsed ? 'true' : 'false');
    res.setHeader('X-Audio-Mode', finalAudioMode);
    res.setHeader('X-Audio-Mastered', session.audioFilter ? 'true' : 'false');
    res.setHeader('X-Export-Fps', String(session.targetFps));
    res.setHeader('X-Export-Backend', finalBackend);
    res.setHeader('X-Export-Pipeline', finalPipeline);
    res.setHeader('X-Video-Bitrate-Mbps', String(finalBitrateMbps));

    const stream = fs.createReadStream(outputPath);
    stream.on('error', (streamErr) => {
      console.error('Error streaming finished export:', streamErr);
      void cleanupStreamSession(session);
      if (!res.headersSent) {
        res.status(500).json({ error: 'Failed to read finalized video output.' });
      } else {
        res.destroy();
      }
    });
    res.on('finish', () => {
      void cleanupStreamSession(session);
    });
    stream.pipe(res);
  } catch (err) {
    console.error('Streaming export finish error:', err);
    await cleanupStreamSession(session);
    if (!res.headersSent) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Streaming video export failed during finalization.',
      });
    }
  }
});

// Zero-RAM disk-backed export download & Range-enabled video preview endpoint
app.get('/api/export/download/:token', async (req, res) => {
  const token = String(req.params.token || '').trim();
  if (!DOWNLOAD_TOKEN_RE.test(token)) {
    res.status(400).json({ error: 'Invalid export download token.' });
    return;
  }

  const entry = completedExportDownloads.get(token);
  if (!entry || Date.now() > entry.expiresAt) {
    if (entry) {
      void cleanupCompletedExportDownload(entry);
    }
    res.status(404).json({ error: 'Export download has expired or was cleaned up. Please re-export.' });
    return;
  }

  let stat: fs.Stats;
  try {
    stat = await fs.promises.stat(entry.filePath);
    if (!stat.isFile()) {
      res.status(404).json({ error: 'Exported media file is unavailable.' });
      return;
    }
  } catch {
    void cleanupCompletedExportDownload(entry);
    res.status(404).json({ error: 'Exported media file is unavailable.' });
    return;
  }

  const totalSize = stat.size;
  const forceDownload = req.query.download === '1' || req.query.download === 'true';
  res.setHeader('Content-Type', entry.mimeType);
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader(
    'Content-Disposition',
    `${forceDownload ? 'attachment' : 'inline'}; filename="${entry.filename}"`
  );

  const rangeHeader = typeof req.headers.range === 'string' ? req.headers.range : '';
  if (rangeHeader.startsWith('bytes=')) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
    if (!match) {
      res.status(416).setHeader('Content-Range', `bytes */${totalSize}`).end();
      return;
    }
    const rawStart = match[1];
    const rawEnd = match[2];
    let start = rawStart ? Number.parseInt(rawStart, 10) : 0;
    let end = rawEnd ? Number.parseInt(rawEnd, 10) : totalSize - 1;
    if (!rawStart && rawEnd) {
      const suffixLen = Number.parseInt(rawEnd, 10);
      start = Math.max(0, totalSize - suffixLen);
      end = totalSize - 1;
    }
    if (
      !Number.isFinite(start) ||
      !Number.isFinite(end) ||
      start < 0 ||
      end >= totalSize ||
      start > end
    ) {
      res.status(416).setHeader('Content-Range', `bytes */${totalSize}`).end();
      return;
    }

    res.status(206);
    res.setHeader('Content-Range', `bytes ${start}-${end}/${totalSize}`);
    res.setHeader('Content-Length', String(end - start + 1));
    const rangeStream = fs.createReadStream(entry.filePath, { start, end });
    rangeStream.on('error', () => {
      if (!res.headersSent) res.status(500).end();
      else res.destroy();
    });
    rangeStream.pipe(res);
    return;
  }

  res.setHeader('Content-Length', String(totalSize));
  const fullStream = fs.createReadStream(entry.filePath);
  fullStream.on('error', () => {
    if (!res.headersSent) res.status(500).end();
    else res.destroy();
  });
  fullStream.pipe(res);
});

app.post('/api/export/audio', exportUpload.single('audio'), async (req, res) => {
  const audioPath = req.file?.path;
  if (!audioPath) {
    res.status(400).json({ error: 'No audio file uploaded for audio export.' });
    return;
  }

  const audioFormatSpec = getAudioFormatSpec(req.body?.audioFormat);
  const audioMaster = parseAudioMasterBody(req.body?.audioMaster);
  const clipStartRaw = Number(req.body?.clipStart);
  const clipDurationRaw = Number(req.body?.clipDuration);
  const clipStartSec = Number.isFinite(clipStartRaw) && clipStartRaw >= 0 ? clipStartRaw : 0;
  const clipDurationSec =
    Number.isFinite(clipDurationRaw) && clipDurationRaw > 0 ? clipDurationRaw : undefined;

  const outputPath = path.join(
    os.tmpdir(),
    `trgvc-audio-${crypto.randomUUID()}.${audioFormatSpec.extension}`
  );
  let cleaned = false;
  let activeFfmpeg: ReturnType<typeof spawn> | null = null;
  let clientAborted = false;

  const cleanupFiles = () => {
    if (cleaned) return;
    cleaned = true;
    void fs.promises.unlink(audioPath).catch(() => undefined);
    void fs.promises.unlink(outputPath).catch(() => undefined);
  };

  res.on('close', () => {
    if (!res.writableEnded) {
      clientAborted = true;
      activeFfmpeg?.kill('SIGKILL');
      cleanupFiles();
    }
  });

  const downloadFilename = buildMediaExportFilename(
    typeof req.body?.filename === 'string' ? req.body.filename : 'trgvc-master',
    audioFormatSpec.extension,
    hasActiveAudioMasterProcessing(audioMaster) ? 'master' : undefined
  );

  const ffmpegArgs = buildAudioOnlyFfmpegArgs({
    audioPath,
    outputPath,
    format: audioFormatSpec.id,
    clipStartSec,
    clipDurationSec,
    audioMaster,
  });

  try {
    const result = await new Promise<{ code: number | null; stderr: string; spawnErr?: Error }>(
      (resolve) => {
        const proc = spawn(FFMPEG_BIN, ffmpegArgs, { stdio: ['ignore', 'ignore', 'pipe'] });
        activeFfmpeg = proc;
        let stderrTail = '';
        proc.stderr?.on('data', (chunk: Buffer) => {
          stderrTail = (stderrTail + chunk.toString('utf8')).slice(-2500);
        });
        proc.on('error', (err) => resolve({ code: -1, stderr: stderrTail, spawnErr: err }));
        proc.on('close', (code) => resolve({ code, stderr: stderrTail }));
      }
    );

    if (clientAborted) {
      cleanupFiles();
      return;
    }

    if (result.spawnErr || result.code !== 0) {
      console.error(`FFmpeg audio export failed (code ${result.code}):`, result.stderr);
      cleanupFiles();
      if (!res.headersSent) {
        res.status(500).json({
          error: `Failed to export audio as .${audioFormatSpec.extension}.`,
        });
      }
      return;
    }

    const stat = await fs.promises.stat(outputPath);
    res.setHeader('Content-Type', audioFormatSpec.mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${downloadFilename}"`);
    res.setHeader('Content-Length', String(stat.size));
    res.setHeader('X-Export-Mode', 'audio-only');
    res.setHeader('X-Audio-Format', audioFormatSpec.id);
    res.setHeader(
      'X-Audio-Mastered',
      hasActiveAudioMasterProcessing(audioMaster) ? 'true' : 'false'
    );

    const stream = fs.createReadStream(outputPath);
    stream.on('error', (streamErr) => {
      console.error('Error streaming exported audio:', streamErr);
      cleanupFiles();
      if (!res.headersSent) {
        res.status(500).json({ error: 'Failed to read exported audio output.' });
      } else {
        res.destroy();
      }
    });
    res.on('finish', cleanupFiles);
    stream.pipe(res);
  } catch (err) {
    console.error('Audio export error:', err);
    cleanupFiles();
    if (!res.headersSent) {
      res.status(500).json({ error: 'Exported audio output file could not be verified.' });
    }
  }
});

// Register VEXORA AI Studio endpoints (Transcribe Mic, Lyria Music, Nano Banana 2.1 Image, Omni Flash Video)
registerAiStudioRoutes(app, {
  resolveKeyCandidates: resolveActiveGeminiKeyCandidates,
  createGeminiClient: createGeminiClientForKey,
});

// Register VEXORA Video Editor multi-format endpoints (Capabilities, 1TB Chunked Ingest, Zero-Copy Desktop, Range Streaming, GPU H.264 Proxy, 12-Format FFmpeg Render)
registerVideoEditorRoutes(app, {
  ffmpegBin: FFMPEG_BIN,
  ffprobeBin: FFPROBE_BIN,
  upload: exportUpload,
  canUseLocalPath: canEditLocalGeminiKey,
  getGpuBackend: async () => {
    const caps = await getExportCapabilities();
    return caps.activeBackend;
  },
});

// Register VEXORA Album & Multi-File Batch endpoints (Multi-Probe, Mastering, Metadata & Simultaneous Export)
registerAlbumBatchRoutes(app, {
  ffmpegBin: FFMPEG_BIN,
  ffprobeBin: FFPROBE_BIN,
  upload: exportUpload,
});

// Server-side Gemini AI Picture Upscale & Detail Restoration endpoint for Picture Studio
app.post('/api/ai/picture-upscale', async (req, res) => {
  const startedAt = Date.now();
  try {
    const body = (req.body ?? {}) as {
      imageDataUrl?: string;
      targetSize?: '2K' | '4K' | '1K';
      model?: string;
      styleMode?: 'photo-realism' | 'portrait-studio' | 'album-artwork' | 'sharp-typography';
      aspectRatio?: string;
    };

    const rawDataUrl = typeof body.imageDataUrl === 'string' ? body.imageDataUrl.trim() : '';
    const dataUrlMatch = rawDataUrl.match(/^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=\s]+)$/i);
    if (!dataUrlMatch) {
      res.status(400).json({
        ok: false,
        error: 'Provide a valid PNG, JPEG, or WebP image data URL for AI upscaling.',
      });
      return;
    }

    const mimeType = dataUrlMatch[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : dataUrlMatch[1].toLowerCase();
    const base64Data = dataUrlMatch[2].replace(/\s+/g, '');
    if (base64Data.length > 32 * 1024 * 1024) {
      res.status(413).json({
        ok: false,
        error: 'Source image payload is too large for AI upscale (max 24 MB).',
      });
      return;
    }

    const { candidates: keyCandidates } = resolveActiveGeminiKeyCandidates();
    if (keyCandidates.length === 0) {
      res.status(400).json({
        ok: false,
        code: 'GEMINI_KEY_MISSING',
        error:
          'No Gemini API key is configured on the server. Add your Gemini API key in Studio Settings, or use the built-in Local 2×/4× Super-Res Sharpen option.',
      });
      return;
    }

    const targetSize = body.targetSize === '4K' ? '4K' : body.targetSize === '1K' ? '1K' : '2K';
    const requestedModel =
      body.model === 'gemini-3.1-flash-lite-image'
        ? 'gemini-3.1-flash-lite-image'
        : 'gemini-nano-banana-2.1';
    const allowedAspectRatios = new Set(['1:1', '3:4', '4:3', '9:16', '16:9']);
    const aspectRatio =
      typeof body.aspectRatio === 'string' && allowedAspectRatios.has(body.aspectRatio)
        ? body.aspectRatio
        : '16:9';

    const styleInstructions: Record<string, string> = {
      'photo-realism':
        'Upscale and restore this photograph with crisp micro-textures, natural filmic grain, clean edges, zero artifacts, and faithful color accuracy. Keep the exact composition, subject identity, lighting, and framing unchanged.',
      'portrait-studio':
        'Upscale this studio portrait with natural skin pores, sharp eyes and hair strands, clean studio lighting roll-off, and zero plastic smoothing. Preserve exact facial identity, pose, and composition.',
      'album-artwork':
        'Upscale this cover artwork to ultra-crisp print-ready master resolution with razor-sharp contrast, luminous gradients, clean shadows, and zero compression noise. Preserve exact layout, subjects, and colors.',
      'sharp-typography':
        'Upscale this graphic design image with razor-sharp edges, crisp legible lettering, smooth vector-like gradients, and zero ringing or halo artifacts. Keep all text, symbols, and layout identical.',
    };
    const promptText =
      styleInstructions[body.styleMode || 'photo-realism'] || styleInstructions['photo-realism'];

    let lastErrorMessage = 'Gemini AI upscale did not return an upscaled image.';
    for (const candidate of keyCandidates) {
      try {
        const ai = createGeminiClientForKey(candidate.apiKey);
        const requestConfig =
          requestedModel === 'gemini-nano-banana-2.1'
            ? {
                imageConfig: {
                  aspectRatio,
                  imageSize: targetSize,
                },
              }
            : {
                imageConfig: {
                  aspectRatio,
                },
              };

        const response = await ai.models.generateContent({
          model: requestedModel,
          contents: {
            parts: [
              {
                inlineData: {
                  data: base64Data,
                  mimeType,
                },
              },
              {
                text: promptText,
              },
            ],
          },
          config: requestConfig,
        });

        const parts = response.candidates?.[0]?.content?.parts ?? [];
        for (const part of parts) {
          if (part.inlineData?.data) {
            const outMime = part.inlineData.mimeType || 'image/png';
            res.json({
              ok: true,
              imageDataUrl: `data:${outMime};base64,${part.inlineData.data}`,
              model: requestedModel,
              targetSize,
              durationMs: Date.now() - startedAt,
            });
            return;
          }
        }
        lastErrorMessage = 'Gemini model returned text only without an upscaled image.';
      } catch (err) {
        lastErrorMessage = err instanceof Error ? err.message : String(err);
      }
    }

    res.status(502).json({
      ok: false,
      error: lastErrorMessage,
    });
  } catch (err) {
    res.status(500).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Unexpected server error during AI upscale.',
    });
  }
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
  void getExportCapabilities();

  const httpServer = app.listen(PORT, LISTEN_HOST, () => {
    const address = httpServer.address();
    const activePort = typeof address === 'object' && address ? address.port : PORT;
    console.log(
      `VEXORA Studio by TRGVC server running at http://localhost:${activePort} (listening on ${LISTEN_HOST}:${activePort})`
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
