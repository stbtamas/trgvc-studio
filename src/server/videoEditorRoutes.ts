import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import express, { type Express, type Request, type Response } from 'express';
import type multer from 'multer';
import {
  ACCEPTED_VIDEO_INPUT_EXTENSIONS,
  buildFfmpegAudioFilterChain,
  buildFfmpegVideoFilterChain,
  buildFormatOutputCodecArgs,
  buildHardwareDecodePreInputArgs,
  buildVideoEditorFfmpegArgs,
  computeClipEffectiveDurationSec,
  DEFAULT_VIDEO_COLOR_GRADE,
  DEFAULT_VIDEO_EXPORT_OPTIONS,
  DEFAULT_VIDEO_TRANSFORM,
  getVideoEditorFormatSpec,
  getVideoEditorGpuEncoderLabel,
  getVideoEditorMaxSegmentConcurrency,
  planParallelVideoClipSlices,
  type VideoClipItem,
  type VideoColorGradeSettings,
  type VideoEditorExportOptions,
  type VideoEditorGpuBackend,
  type VideoTransformSettings,
} from '../utils/videoEditorPro200';
import {
  CHUNKED_INGEST_CHUNK_BYTES,
  parseHttpRangeHeader,
  PRODUCTION_MAX_FILE_SIZE_BYTES,
  PRODUCTION_MAX_FILE_SIZE_GB,
  PRODUCTION_MAX_MULTI_FILES,
} from '../utils/mediaIngestEngine';
import type { GpuEncoderBackend } from '../utils/hevcExport';
import { buildFfmpegXfadeFilterGraph } from '../utils/videoTransitionsEngine';

export interface VideoEditorRouteDeps {
  ffmpegBin: string;
  ffprobeBin: string;
  upload: multer.Multer;
  canUseLocalPath?: (req: Request) => boolean;
  getGpuBackend?: () => Promise<GpuEncoderBackend> | GpuEncoderBackend;
}

export interface ProbeVideoResult {
  durationSec: number;
  width: number;
  height: number;
  fps: number;
  videoCodec: string | null;
  audioCodec: string | null;
  pixFmt: string | null;
  bitRateBps: number | null;
  hasAudio: boolean;
  formatName: string;
  sizeBytes: number;
  playableInBrowser: boolean;
}

interface MediaIngestSession {
  id: string;
  originalName: string;
  sourcePath: string;
  workDir: string | null;
  isLocalZeroCopy: boolean;
  expectedBytes: number;
  receivedBytes: number;
  completed: boolean;
  proxyPath: string | null;
  probe: ProbeVideoResult | null;
  createdAtMs: number;
  lastAccessMs: number;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const BROWSER_NATIVE_EXTS = new Set(['.mp4', '.m4v', '.webm', '.ogv']);
const BROWSER_NATIVE_VIDEO_CODECS = new Set(['h264', 'vp8', 'vp9', 'av1']);
const ALLOWED_MEDIA_EXTENSIONS = new Set<string>(ACCEPTED_VIDEO_INPUT_EXTENSIONS);
const MEDIA_SESSION_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours
const MAX_ACTIVE_MEDIA_SESSIONS = 240;

function runSpawnCapture(
  bin: string,
  args: string[],
  timeoutMs = 300_000
): Promise<{ code: number | null; stdout: string; stderr: string; error?: Error }> {
  return new Promise((resolve) => {
    let settled = false;
    const proc = spawn(bin, args, { stdio: ['ignore', 'pipe', 'pipe'], shell: false });
    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        try {
          proc.kill('SIGKILL');
        } catch {
          // ignore
        }
        resolve({ code: -1, stdout, stderr: `${stderr}\nProcess timed out.` });
      }
    }, timeoutMs);

    proc.stdout?.on('data', (chunk: Buffer) => {
      if (stdout.length < 250_000) stdout += chunk.toString('utf8');
    });
    proc.stderr?.on('data', (chunk: Buffer) => {
      stderr = (stderr + chunk.toString('utf8')).slice(-4000);
    });
    proc.on('error', (err) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        resolve({ code: -1, stdout, stderr, error: err });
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

function parseFrameRate(raw: unknown): number {
  if (typeof raw !== 'string' || !raw.trim()) return 30;
  const parts = raw.split('/');
  if (parts.length === 2) {
    const num = Number(parts[0]);
    const den = Number(parts[1]);
    if (Number.isFinite(num) && Number.isFinite(den) && den > 0) {
      const fps = num / den;
      if (fps >= 5 && fps <= 240) return Number(fps.toFixed(2));
    }
  }
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed >= 5 && parsed <= 240
    ? Number(parsed.toFixed(2))
    : 30;
}

function is8BitStandardPixFmt(pixFmt: string | null): boolean {
  if (!pixFmt) return true;
  return pixFmt === 'yuv420p' || pixFmt === 'yuvj420p' || pixFmt === 'nv12';
}

async function probeMediaFile(
  ffprobeBin: string,
  filePath: string,
  originalName: string
): Promise<ProbeVideoResult> {
  const stat = await fs.promises.stat(filePath).catch(() => null);
  const ext = path.extname(originalName || filePath).toLowerCase();

  const res = await runSpawnCapture(
    ffprobeBin,
    [
      '-v',
      'error',
      '-probesize',
      '4M',
      '-analyzeduration',
      '2M',
      '-show_format',
      '-show_streams',
      '-of',
      'json',
      filePath,
    ],
    12_000
  );

  if (res.code !== 0 || !res.stdout.trim()) {
    return {
      durationSec: 10,
      width: 1920,
      height: 1080,
      fps: 30,
      videoCodec: null,
      audioCodec: null,
      pixFmt: null,
      bitRateBps: null,
      hasAudio: false,
      formatName: ext.replace('.', '') || 'unknown',
      sizeBytes: stat?.size ?? 0,
      playableInBrowser: false,
    };
  }

  try {
    const parsed = JSON.parse(res.stdout) as {
      streams?: Array<{
        codec_type?: string;
        codec_name?: string;
        pix_fmt?: string;
        bit_rate?: string;
        width?: number;
        height?: number;
        avg_frame_rate?: string;
        r_frame_rate?: string;
        duration?: string;
      }>;
      format?: {
        duration?: string;
        format_name?: string;
        bit_rate?: string;
      };
    };

    const streams = Array.isArray(parsed.streams) ? parsed.streams : [];
    const videoStream = streams.find((s) => s.codec_type === 'video');
    const audioStream = streams.find((s) => s.codec_type === 'audio');
    const fmtDur = Number(parsed.format?.duration);
    const vidDur = Number(videoStream?.duration);
    const durationSec =
      Number.isFinite(fmtDur) && fmtDur > 0
        ? fmtDur
        : Number.isFinite(vidDur) && vidDur > 0
          ? vidDur
          : 10;

    const videoCodec = videoStream?.codec_name?.toLowerCase() ?? null;
    const audioCodec = audioStream?.codec_name?.toLowerCase() ?? null;
    const pixFmt = videoStream?.pix_fmt?.toLowerCase() ?? null;
    const rawBitrate = Number(videoStream?.bit_rate || parsed.format?.bit_rate || 0);
    const bitRateBps = Number.isFinite(rawBitrate) && rawBitrate > 0 ? rawBitrate : null;

    // HEVC/H.265, 10-bit/4:2:2/HDR, ProRes, DNxHR, MXF, MKV, or ultra-high-bitrate (>65 Mbps)
    // require an 8-bit yuv420p H.264/AAC faststart edit proxy for universal Chromium/Electron scrubbing.
    const isStandardBitDepth = is8BitStandardPixFmt(pixFmt);
    const isReasonableWebBitrate = !bitRateBps || bitRateBps <= 65_000_000;
    const playableInBrowser =
      BROWSER_NATIVE_EXTS.has(ext) &&
      Boolean(videoCodec && BROWSER_NATIVE_VIDEO_CODECS.has(videoCodec)) &&
      isStandardBitDepth &&
      isReasonableWebBitrate;

    return {
      durationSec: Number(durationSec.toFixed(3)),
      width:
        typeof videoStream?.width === 'number' && videoStream.width > 0
          ? videoStream.width
          : 1920,
      height:
        typeof videoStream?.height === 'number' && videoStream.height > 0
          ? videoStream.height
          : 1080,
      fps: parseFrameRate(videoStream?.avg_frame_rate || videoStream?.r_frame_rate),
      videoCodec,
      audioCodec,
      pixFmt,
      bitRateBps,
      hasAudio: Boolean(audioStream),
      formatName: parsed.format?.format_name || ext.replace('.', '') || 'video',
      sizeBytes: stat?.size ?? 0,
      playableInBrowser,
    };
  } catch {
    return {
      durationSec: 10,
      width: 1920,
      height: 1080,
      fps: 30,
      videoCodec: null,
      audioCodec: null,
      pixFmt: null,
      bitRateBps: null,
      hasAudio: false,
      formatName: ext.replace('.', '') || 'video',
      sizeBytes: stat?.size ?? 0,
      playableInBrowser: false,
    };
  }
}

/**
 * Builds FFmpeg arguments for a universal, smooth-scrubbing H.264/AAC 8-bit yuv420p
 * edit proxy (handles 2K/4K high-bitrate HEVC/H.265, 10-bit/HDR, ProRes, MXF, MKV, RAW).
 * Prefers hardware NVENC/AMF/QSV/VideoToolbox when available, with instant CPU fallback.
 */
function buildProxyEncodeArgs(options: {
  inputPath: string;
  outPath: string;
  hasAudio: boolean;
  gpuBackend: GpuEncoderBackend;
  maxWidth?: number;
}): string[] {
  const maxWidth = options.maxWidth ?? 1280;
  // Robust scale filter ensuring even dimensions & clean 10-bit -> 8-bit yuv420p conversion
  const vf = `scale='min(${maxWidth},iw)':-2:flags=fast_bilinear,format=yuv420p`;

  let videoCodecArgs: string[];
  switch (options.gpuBackend) {
    case 'nvenc':
      videoCodecArgs = ['-c:v', 'h264_nvenc', '-preset', 'p1', '-rc', 'vbr', '-cq', '25', '-b:v', '0', '-g', '30'];
      break;
    case 'amf':
      videoCodecArgs = ['-c:v', 'h264_amf', '-quality', 'speed', '-rc', 'cqp', '-qp_i', '24', '-qp_p', '26', '-g', '30'];
      break;
    case 'qsv':
      videoCodecArgs = ['-c:v', 'h264_qsv', '-preset', 'veryfast', '-global_quality', '25', '-g', '30'];
      break;
    case 'videotoolbox':
      videoCodecArgs = ['-c:v', 'h264_videotoolbox', '-q:v', '65', '-g', '30'];
      break;
    default:
      videoCodecArgs = [
        '-c:v',
        'libx264',
        '-preset',
        'ultrafast',
        '-tune',
        'fastdecode',
        '-threads',
        '4',
        '-crf',
        '23',
        '-g',
        '30',
        '-profile:v',
        'main',
      ];
      break;
  }

  return [
    '-y',
    '-hide_banner',
    '-loglevel',
    'error',
    '-err_detect',
    'ignore_err',
    '-fflags',
    '+genpts+discardcorrupt',
    ...buildHardwareDecodePreInputArgs(options.gpuBackend as VideoEditorGpuBackend),
    '-i',
    options.inputPath,
    '-map',
    '0:v:0',
    ...(options.hasAudio ? ['-map', '0:a:0?'] : []),
    '-vf',
    vf,
    ...videoCodecArgs,
    '-pix_fmt',
    'yuv420p',
    ...(options.hasAudio ? ['-c:a', 'aac', '-b:a', '160k', '-ac', '2', '-ar', '48000'] : ['-an']),
    '-movflags',
    '+faststart',
    options.outPath,
  ];
}

async function transcodeSmoothH264Proxy(options: {
  ffmpegBin: string;
  inputPath: string;
  outPath: string;
  hasAudio: boolean;
  gpuBackend: GpuEncoderBackend;
}): Promise<{ ok: boolean; error?: string }> {
  // Attempt hardware H.264 proxy first if available, then fall back cleanly to ultrafast libx264
  const backends: GpuEncoderBackend[] =
    options.gpuBackend !== 'cpu' ? [options.gpuBackend, 'cpu'] : ['cpu'];

  let lastErr = '';
  for (const backend of backends) {
    const args = buildProxyEncodeArgs({
      inputPath: options.inputPath,
      outPath: options.outPath,
      hasAudio: options.hasAudio,
      gpuBackend: backend,
    });
    const run = await runSpawnCapture(options.ffmpegBin, args, 10 * 60 * 1000);
    if (run.code === 0) {
      const stat = await fs.promises.stat(options.outPath).catch(() => null);
      if (stat && stat.size > 512) {
        return { ok: true };
      }
    }
    lastErr = run.stderr || run.error?.message || 'FFmpeg proxy encoding failed';
  }
  return { ok: false, error: lastErr };
}

async function getFreeTempDiskBytes(): Promise<number | null> {
  try {
    if (typeof fs.promises.statfs === 'function') {
      const stat = await fs.promises.statfs(os.tmpdir());
      return Number(stat.bavail) * Number(stat.bsize);
    }
  } catch {
    // Ignore on platforms without statfs
  }
  return null;
}

function getMimeTypeForVideoPath(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  switch (ext) {
    case '.mp4':
    case '.m4v':
      return 'video/mp4';
    case '.webm':
      return 'video/webm';
    case '.mov':
      return 'video/quicktime';
    case '.mkv':
      return 'video/x-matroska';
    case '.ogv':
      return 'video/ogg';
    default:
      return 'application/octet-stream';
  }
}

async function streamFileWithHttpRange(
  req: Request,
  res: Response,
  filePath: string,
  contentType: string
): Promise<void> {
  const stat = await fs.promises.stat(filePath).catch(() => null);
  if (!stat || !stat.isFile()) {
    res.status(404).json({ error: 'Media stream not found.' });
    return;
  }

  const fileSize = stat.size;
  const parsedRange = parseHttpRangeHeader(req.headers.range, fileSize);

  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Content-Type', contentType);
  res.setHeader('Cache-Control', 'private, max-age=3600');

  if (parsedRange === 'invalid') {
    res.setHeader('Content-Range', `bytes */${fileSize}`);
    res.status(416).end();
    return;
  }

  if (parsedRange) {
    res.status(206);
    res.setHeader('Content-Range', `bytes ${parsedRange.start}-${parsedRange.end}/${fileSize}`);
    res.setHeader('Content-Length', String(parsedRange.chunkLength));
    const stream = fs.createReadStream(filePath, {
      start: parsedRange.start,
      end: parsedRange.end,
      highWaterMark: 256 * 1024,
    });
    stream.on('error', () => {
      if (!res.headersSent) res.status(500).end();
      else res.end();
    });
    stream.pipe(res);
    return;
  }

  res.status(200);
  res.setHeader('Content-Length', String(fileSize));
  const stream = fs.createReadStream(filePath, { highWaterMark: 256 * 1024 });
  stream.on('error', () => {
    if (!res.headersSent) res.status(500).end();
    else res.end();
  });
  stream.pipe(res);
}

function sanitizeManifest(raw: unknown): {
  clips: VideoClipItem[];
  mediaIds: Array<string | null>;
  grade: VideoColorGradeSettings;
  transform: VideoTransformSettings;
  exportOptions: VideoEditorExportOptions;
  filename: string;
  gpuAcceleration: boolean;
  gpuUtilizationMode: 'balanced' | 'max-gpu';
} {
  let parsed: Record<string, unknown> = {};
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const obj = JSON.parse(raw);
      if (obj && typeof obj === 'object') parsed = obj as Record<string, unknown>;
    } catch {
      parsed = {};
    }
  } else if (raw && typeof raw === 'object') {
    parsed = raw as Record<string, unknown>;
  }

  const grade: VideoColorGradeSettings = {
    ...DEFAULT_VIDEO_COLOR_GRADE,
    ...(parsed.grade && typeof parsed.grade === 'object'
      ? (parsed.grade as Partial<VideoColorGradeSettings>)
      : {}),
  };

  const transform: VideoTransformSettings = {
    ...DEFAULT_VIDEO_TRANSFORM,
    ...(parsed.transform && typeof parsed.transform === 'object'
      ? (parsed.transform as Partial<VideoTransformSettings>)
      : {}),
  };

  const rawExport =
    parsed.exportOptions && typeof parsed.exportOptions === 'object'
      ? (parsed.exportOptions as Partial<VideoEditorExportOptions>)
      : {};
  const formatSpec = getVideoEditorFormatSpec(rawExport.formatId);
  const safeFps = ([24, 25, 30, 50, 60] as const).includes(
    rawExport.fps as 24 | 25 | 30 | 50 | 60
  )
    ? (rawExport.fps as 24 | 25 | 30 | 50 | 60)
    : 30;

  const exportOptions: VideoEditorExportOptions = {
    ...DEFAULT_VIDEO_EXPORT_OPTIONS,
    ...rawExport,
    formatId: formatSpec.id,
    width: Math.max(256, Math.min(7680, Math.round(Number(rawExport.width) || 1920))),
    height: Math.max(256, Math.min(4320, Math.round(Number(rawExport.height) || 1080))),
    fps: safeFps,
    bitrateMbps: Math.max(2, Math.min(400, Number(rawExport.bitrateMbps) || formatSpec.defaultBitrateMbps)),
  };

  const rawClips = Array.isArray(parsed.clips) ? parsed.clips : [];
  const clips: VideoClipItem[] = rawClips
    .filter((c): c is VideoClipItem => Boolean(c && typeof c === 'object'))
    .slice(0, 256)
    .map((c, idx) => {
      const sourceDurationSec = Math.max(0.5, Number(c.sourceDurationSec) || 10);
      const trimStartSec = Math.max(0, Math.min(sourceDurationSec - 0.2, Number(c.trimStartSec) || 0));
      const trimEndSec = Math.max(
        trimStartSec + 0.2,
        Math.min(sourceDurationSec, Number(c.trimEndSec) || sourceDurationSec)
      );
      return {
        id: typeof c.id === 'string' && c.id ? c.id : `clip-${idx}`,
        name: typeof c.name === 'string' && c.name ? c.name : `Clip ${idx + 1}`,
        sourceKind: c.sourceKind === 'demo' ? 'demo' : 'upload',
        fileIndex: Math.max(0, Math.floor(Number(c.fileIndex) || 0)),
        sourceDurationSec,
        trimStartSec,
        trimEndSec,
        speed: Math.max(0.25, Math.min(8, Number(c.speed) || 1)),
        reversed: Boolean(c.reversed),
        volumePct: Math.max(0, Math.min(200, Number(c.volumePct ?? 100))),
        muted: Boolean(c.muted),
        fadeInSec: Math.max(0, Math.min(5, Number(c.fadeInSec) || 0)),
        fadeOutSec: Math.max(0, Math.min(5, Number(c.fadeOutSec) || 0)),
        transitionInId: typeof c.transitionInId === 'string' ? c.transitionInId : 'tr-cut',
        transitionDurationSec: Math.max(0.1, Math.min(3, Number(c.transitionDurationSec) || 0.5)),
        transitionOutId: typeof c.transitionOutId === 'string' ? c.transitionOutId : 'tr-cut',
        transitionOutDurationSec: Math.max(
          0,
          Math.min(3, Number(c.transitionOutDurationSec) || 0)
        ),
        vfxId: typeof c.vfxId === 'string' ? c.vfxId : 'vfx-none',
        vfxIds: Array.isArray(c.vfxIds)
          ? c.vfxIds.filter((id): id is string => typeof id === 'string' && id.length > 0).slice(0, 16)
          : undefined,
        colorTag: typeof c.colorTag === 'string' ? c.colorTag : '#31a8ff',
      };
    });

  const mediaIds: Array<string | null> = Array.isArray(parsed.mediaIds)
    ? parsed.mediaIds.slice(0, 256).map((id) => (typeof id === 'string' && UUID_REGEX.test(id) ? id : null))
    : [];

  const rawFilename = typeof parsed.filename === 'string' ? parsed.filename : 'trgvc-video-edit';
  const safeSlug = rawFilename
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'trgvc-video-edit';

  const gpuAcceleration = parsed.gpuAcceleration !== false;
  const gpuUtilizationMode: 'balanced' | 'max-gpu' =
    parsed.gpuUtilizationMode === 'balanced' ? 'balanced' : 'max-gpu';

  return {
    clips,
    mediaIds,
    grade,
    transform,
    exportOptions,
    filename: `${safeSlug}.${formatSpec.extension}`,
    gpuAcceleration,
    gpuUtilizationMode,
  };
}

export function registerVideoEditorRoutes(
  app: Express,
  deps: VideoEditorRouteDeps
): void {
  const { ffmpegBin, ffprobeBin, upload } = deps;
  const mediaSessions = new Map<string, MediaIngestSession>();

  const cleanupSession = (session: MediaIngestSession) => {
    mediaSessions.delete(session.id);
    // CRITICAL: Never delete a user's original local desktop file (`isLocalZeroCopy`).
    if (session.proxyPath) {
      void fs.promises.unlink(session.proxyPath).catch(() => undefined);
    }
    if (session.workDir) {
      void fs.promises.rm(session.workDir, { recursive: true, force: true }).catch(() => undefined);
    }
  };

  const pruneExpiredSessions = () => {
    const now = Date.now();
    for (const session of mediaSessions.values()) {
      if (now - session.lastAccessMs > MEDIA_SESSION_TTL_MS) {
        cleanupSession(session);
      }
    }
    if (mediaSessions.size > MAX_ACTIVE_MEDIA_SESSIONS) {
      const oldest = Array.from(mediaSessions.values()).sort(
        (a, b) => a.lastAccessMs - b.lastAccessMs
      );
      while (mediaSessions.size > MAX_ACTIVE_MEDIA_SESSIONS && oldest.length > 0) {
        const drop = oldest.shift();
        if (drop) cleanupSession(drop);
      }
    }
  };

  const resolveActiveGpuBackend = async (): Promise<GpuEncoderBackend> => {
    try {
      if (deps.getGpuBackend) {
        return await deps.getGpuBackend();
      }
    } catch {
      // fallback to CPU
    }
    return 'cpu';
  };

  /**
   * GET /api/video-editor/capabilities
   * Reports production large-file limits (1 TB/file, 200 multi-files, 8 MB chunks),
   * available temp storage headroom, GPU proxy acceleration, and desktop zero-copy support.
   */
  app.get('/api/video-editor/capabilities', async (req: Request, res: Response) => {
    const [freeTempDiskBytes, gpuBackend] = await Promise.all([
      getFreeTempDiskBytes(),
      resolveActiveGpuBackend(),
    ]);
    res.json({
      maxFileSizeGb: PRODUCTION_MAX_FILE_SIZE_GB,
      maxFileSizeBytes: PRODUCTION_MAX_FILE_SIZE_BYTES,
      maxBatchFiles: PRODUCTION_MAX_MULTI_FILES,
      chunkSizeBytes: CHUNKED_INGEST_CHUNK_BYTES,
      freeTempDiskBytes,
      gpuBackend,
      supportsLocalZeroCopy: Boolean(deps.canUseLocalPath?.(req)),
    });
  });

  /**
   * POST /api/video-editor/media/init
   * Initializes a chunked streaming ingest session for ANY large video file (200 MB to 1 TB)
   * so browsers bypass 32 MB proxy body caps and avoid double-uploading for probe + proxy.
   */
  app.post('/api/video-editor/media/init', async (req: Request, res: Response) => {
    pruneExpiredSessions();
    try {
      const rawName = typeof req.body?.fileName === 'string' ? req.body.fileName.trim() : 'media.mp4';
      const expectedBytes = Math.max(0, Number(req.body?.sizeBytes) || 0);
      if (expectedBytes > PRODUCTION_MAX_FILE_SIZE_BYTES) {
        res.status(413).json({
          error: `File exceeds the ${PRODUCTION_MAX_FILE_SIZE_GB} GB (1 TB) production limit.`,
        });
        return;
      }

      const freeDisk = await getFreeTempDiskBytes();
      if (freeDisk !== null && expectedBytes > 0 && expectedBytes * 1.15 > freeDisk) {
        res.status(507).json({
          error: `Insufficient temporary disk space (${(freeDisk / (1024 ** 3)).toFixed(1)} GB free) to stage this ${(expectedBytes / (1024 ** 3)).toFixed(1)} GB file on the server.`,
          freeTempDiskBytes: freeDisk,
        });
        return;
      }

      const ext =
        path
          .extname(rawName)
          .toLowerCase()
          .replace(/[^a-z0-9.]/g, '')
          .slice(0, 10) || '.mp4';
      const id = crypto.randomUUID();
      const workDir = path.join(os.tmpdir(), `trgvc-media-${id}`);
      await fs.promises.mkdir(workDir, { recursive: true });
      const sourcePath = path.join(workDir, `source${ext}`);
      await fs.promises.writeFile(sourcePath, Buffer.alloc(0));

      const session: MediaIngestSession = {
        id,
        originalName: path.basename(rawName).slice(0, 220) || `media${ext}`,
        sourcePath,
        workDir,
        isLocalZeroCopy: false,
        expectedBytes,
        receivedBytes: 0,
        completed: false,
        proxyPath: null,
        probe: null,
        createdAtMs: Date.now(),
        lastAccessMs: Date.now(),
      };
      mediaSessions.set(id, session);

      res.json({
        mediaId: id,
        chunkSizeBytes: CHUNKED_INGEST_CHUNK_BYTES,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to start chunked media upload.',
      });
    }
  });

  /**
   * PUT /api/video-editor/media/:mediaId/chunk
   * Streams an individual binary chunk directly to disk at X-Chunk-Offset.
   */
  app.put(
    '/api/video-editor/media/:mediaId/chunk',
    express.raw({ type: 'application/octet-stream', limit: '36mb' }),
    async (req: Request, res: Response) => {
      const mediaId = req.params.mediaId;
      if (!UUID_REGEX.test(mediaId)) {
        res.status(400).json({ error: 'Invalid media session ID.' });
        return;
      }
      const session = mediaSessions.get(mediaId);
      if (!session || session.isLocalZeroCopy) {
        res.status(404).json({ error: 'Media ingest session not found.' });
        return;
      }
      const chunk = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      const offsetHeader = Number(req.headers['x-chunk-offset'] ?? session.receivedBytes);
      const offset = Number.isFinite(offsetHeader) && offsetHeader >= 0 ? offsetHeader : session.receivedBytes;

      if (offset + chunk.length > PRODUCTION_MAX_FILE_SIZE_BYTES) {
        res.status(413).json({
          error: `Chunk exceeds ${PRODUCTION_MAX_FILE_SIZE_GB} GB (1 TB) production file cap.`,
        });
        return;
      }

      try {
        const fh = await fs.promises.open(session.sourcePath, 'r+');
        try {
          if (chunk.length > 0) {
            await fh.write(chunk, 0, chunk.length, offset);
          }
        } finally {
          await fh.close();
        }
        session.receivedBytes = Math.max(session.receivedBytes, offset + chunk.length);
        session.lastAccessMs = Date.now();
        res.json({ ok: true, receivedBytes: session.receivedBytes });
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Failed to write media chunk to disk.',
        });
      }
    }
  );

  /**
   * POST /api/video-editor/media/:mediaId/complete
   * Finalizes chunked upload, probes video via FFprobe ONCE, and transcodes an 8-bit H.264/AAC
   * faststart edit proxy whenever needed (e.g., 2K/4K HEVC/H.265, 10-bit/HDR, ProRes, MKV, MXF).
   */
  app.post('/api/video-editor/media/:mediaId/complete', async (req: Request, res: Response) => {
    const mediaId = req.params.mediaId;
    if (!UUID_REGEX.test(mediaId)) {
      res.status(400).json({ error: 'Invalid media session ID.' });
      return;
    }
    const session = mediaSessions.get(mediaId);
    if (!session) {
      res.status(404).json({ error: 'Media ingest session not found.' });
      return;
    }

    const forceProxy = req.body?.forceProxy === true;

    try {
      session.completed = true;
      session.lastAccessMs = Date.now();
      const probe = await probeMediaFile(ffprobeBin, session.sourcePath, session.originalName);
      session.probe = probe;

      let proxyReady = false;
      let proxyError: string | undefined;

      // Never block import with a multi-minute CPU transcode. Proxy creation is strictly opt-in via forceProxy or /build-proxy.
      if (forceProxy) {
        const proxyOutDir = session.workDir || os.tmpdir();
        const proxyPath = path.join(proxyOutDir, `trgvc-proxy-${session.id}.mp4`);
        const gpuBackend = await resolveActiveGpuBackend();
        const transcode = await transcodeSmoothH264Proxy({
          ffmpegBin,
          inputPath: session.sourcePath,
          outPath: proxyPath,
          hasAudio: probe.hasAudio,
          gpuBackend,
        });
        if (transcode.ok) {
          session.proxyPath = proxyPath;
          proxyReady = true;
        } else {
          proxyError = transcode.error;
        }
      }

      res.json({
        ok: true,
        mediaId: session.id,
        probe,
        proxyReady,
        needsProxyRecommended: !probe.playableInBrowser,
        proxyError,
        proxyUrl: proxyReady ? `/api/video-editor/media/${session.id}/proxy` : null,
        streamUrl: `/api/video-editor/media/${session.id}/stream`,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to finalize media ingest.',
      });
    }
  });

  /**
   * POST /api/video-editor/media/register-local
   * Zero-Copy Local Desktop Registration (Windows Desktop App / Localhost only):
   * Registers a 70-80 GB+ / 1 TB raw file directly from its local path WITHOUT copying bytes,
   * inspects via FFprobe, and builds a smooth H.264 edit proxy if needed.
   */
  app.post('/api/video-editor/media/register-local', async (req: Request, res: Response) => {
    if (!deps.canUseLocalPath?.(req)) {
      res.status(403).json({
        error: 'Zero-copy local file registration is restricted to local desktop sessions.',
      });
      return;
    }

    pruneExpiredSessions();
    const rawPath = typeof req.body?.filePath === 'string' ? req.body.filePath.trim() : '';
    const forceProxy = req.body?.forceProxy === true;

    if (!rawPath || rawPath.includes('\0')) {
      res.status(400).json({ error: 'A valid local media file path is required.' });
      return;
    }

    const resolvedPath = path.resolve(rawPath);
    const ext = path.extname(resolvedPath).toLowerCase();
    if (!ALLOWED_MEDIA_EXTENSIONS.has(ext)) {
      res.status(400).json({
        error: `Unsupported media file extension "${ext || 'none'}".`,
      });
      return;
    }

    try {
      const stat = await fs.promises.stat(resolvedPath);
      if (!stat.isFile()) {
        res.status(400).json({ error: 'Selected path is not a regular media file.' });
        return;
      }

      const id = crypto.randomUUID();
      const workDir = path.join(os.tmpdir(), `trgvc-proxy-dir-${id}`);
      await fs.promises.mkdir(workDir, { recursive: true });

      const probe = await probeMediaFile(ffprobeBin, resolvedPath, path.basename(resolvedPath));
      const session: MediaIngestSession = {
        id,
        originalName: path.basename(resolvedPath),
        sourcePath: resolvedPath,
        workDir,
        isLocalZeroCopy: true,
        expectedBytes: stat.size,
        receivedBytes: stat.size,
        completed: true,
        proxyPath: null,
        probe,
        createdAtMs: Date.now(),
        lastAccessMs: Date.now(),
      };
      mediaSessions.set(id, session);

      let proxyReady = false;
      let proxyError: string | undefined;

      // Zero-copy instant registration (~150ms, ~0% CPU even for 50GB+ files).
      // Proxy transcoding is strictly opt-in when the user explicitly requests it.
      if (forceProxy) {
        const proxyPath = path.join(workDir, `proxy-${id}.mp4`);
        const gpuBackend = await resolveActiveGpuBackend();
        const transcode = await transcodeSmoothH264Proxy({
          ffmpegBin,
          inputPath: resolvedPath,
          outPath: proxyPath,
          hasAudio: probe.hasAudio,
          gpuBackend,
        });
        if (transcode.ok) {
          session.proxyPath = proxyPath;
          proxyReady = true;
        } else {
          proxyError = transcode.error;
        }
      }

      res.json({
        ok: true,
        mediaId: session.id,
        isLocalZeroCopy: true,
        sizeBytes: stat.size,
        probe,
        proxyReady,
        needsProxyRecommended: !probe.playableInBrowser,
        proxyError,
        proxyUrl: proxyReady ? `/api/video-editor/media/${session.id}/proxy` : null,
        streamUrl: `/api/video-editor/media/${session.id}/stream`,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to register local media file.',
      });
    }
  });

  /**
   * POST /api/video-editor/media/:mediaId/build-proxy
   * Opt-in manual GPU edit proxy generation for an already-registered media session.
   */
  app.post('/api/video-editor/media/:mediaId/build-proxy', async (req: Request, res: Response) => {
    const mediaId = req.params.mediaId;
    if (!UUID_REGEX.test(mediaId)) {
      res.status(400).json({ error: 'Invalid media session ID.' });
      return;
    }
    const session = mediaSessions.get(mediaId);
    if (!session) {
      res.status(404).json({ error: 'Media ingest session not found.' });
      return;
    }
    session.lastAccessMs = Date.now();
    if (session.proxyPath) {
      res.json({
        ok: true,
        mediaId: session.id,
        proxyReady: true,
        proxyUrl: `/api/video-editor/media/${session.id}/proxy`,
      });
      return;
    }
    try {
      const probe =
        session.probe ??
        (await probeMediaFile(ffprobeBin, session.sourcePath, session.originalName));
      session.probe = probe;
      const proxyOutDir = session.workDir || os.tmpdir();
      const proxyPath = path.join(proxyOutDir, `trgvc-proxy-${session.id}.mp4`);
      const gpuBackend = await resolveActiveGpuBackend();
      const transcode = await transcodeSmoothH264Proxy({
        ffmpegBin,
        inputPath: session.sourcePath,
        outPath: proxyPath,
        hasAudio: probe.hasAudio,
        gpuBackend,
      });
      if (!transcode.ok) {
        res.status(500).json({ error: transcode.error || 'Failed to build GPU edit proxy.' });
        return;
      }
      session.proxyPath = proxyPath;
      res.json({
        ok: true,
        mediaId: session.id,
        proxyReady: true,
        gpuBackend,
        proxyUrl: `/api/video-editor/media/${session.id}/proxy`,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to build GPU edit proxy.',
      });
    }
  });

  /**
   * GET /api/video-editor/media/:mediaId/proxy
   * Streams the transcoded universal H.264/AAC edit proxy with HTTP 206 Range seeking.
   */
  app.get('/api/video-editor/media/:mediaId/proxy', async (req: Request, res: Response) => {
    const mediaId = req.params.mediaId;
    if (!UUID_REGEX.test(mediaId)) {
      res.status(400).json({ error: 'Invalid media session ID.' });
      return;
    }
    const session = mediaSessions.get(mediaId);
    if (!session?.proxyPath) {
      res.status(404).json({ error: 'Edit proxy not available for this media item.' });
      return;
    }
    session.lastAccessMs = Date.now();
    await streamFileWithHttpRange(req, res, session.proxyPath, 'video/mp4');
  });

  /**
   * GET /api/video-editor/media/:mediaId/stream
   * Streams the original media file (zero-copy local master or ingested source) with HTTP 206 Range seeking.
   */
  app.get('/api/video-editor/media/:mediaId/stream', async (req: Request, res: Response) => {
    const mediaId = req.params.mediaId;
    if (!UUID_REGEX.test(mediaId)) {
      res.status(400).json({ error: 'Invalid media session ID.' });
      return;
    }
    const session = mediaSessions.get(mediaId);
    if (!session?.sourcePath) {
      res.status(404).json({ error: 'Media stream not found.' });
      return;
    }
    session.lastAccessMs = Date.now();
    await streamFileWithHttpRange(
      req,
      res,
      session.sourcePath,
      getMimeTypeForVideoPath(session.sourcePath)
    );
  });

  /**
   * DELETE /api/video-editor/media/:mediaId
   * Releases temporary proxy/staged files for a media session.
   */
  app.delete('/api/video-editor/media/:mediaId', (req: Request, res: Response) => {
    const mediaId = req.params.mediaId;
    if (!UUID_REGEX.test(mediaId)) {
      res.status(400).json({ error: 'Invalid media session ID.' });
      return;
    }
    const session = mediaSessions.get(mediaId);
    if (session) {
      cleanupSession(session);
    }
    res.json({ ok: true });
  });

  /**
   * POST /api/video-editor/probe
   * Probes uploaded small video files (<= 24 MB) and returns dimensions, duration, fps, codecs,
   * and whether browser native playback works.
   */
  app.post(
    '/api/video-editor/probe',
    upload.single('video'),
    async (req: Request, res: Response) => {
      const uploaded = req.file;
      if (!uploaded?.path) {
        res.status(400).json({ error: 'No video file uploaded for probing.' });
        return;
      }
      try {
        const info = await probeMediaFile(ffprobeBin, uploaded.path, uploaded.originalname);
        res.json(info);
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Failed to inspect uploaded video.',
        });
      } finally {
        void fs.promises.unlink(uploaded.path).catch(() => undefined);
      }
    }
  );

  /**
   * POST /api/video-editor/proxy
   * Single-shot fallback proxy endpoint for small non-browser-native video files.
   */
  app.post(
    '/api/video-editor/proxy',
    upload.single('video'),
    async (req: Request, res: Response) => {
      const uploaded = req.file;
      if (!uploaded?.path) {
        res.status(400).json({ error: 'No video file uploaded for proxy generation.' });
        return;
      }
      const outPath = path.join(os.tmpdir(), `trgvc-proxy-${crypto.randomUUID()}.mp4`);
      const cleanup = () => {
        void fs.promises.unlink(uploaded.path).catch(() => undefined);
        void fs.promises.unlink(outPath).catch(() => undefined);
      };

      try {
        const probe = await probeMediaFile(ffprobeBin, uploaded.path, uploaded.originalname);
        const gpuBackend = await resolveActiveGpuBackend();
        const transcode = await transcodeSmoothH264Proxy({
          ffmpegBin,
          inputPath: uploaded.path,
          outPath,
          hasAudio: probe.hasAudio,
          gpuBackend,
        });

        if (!transcode.ok) {
          cleanup();
          res.status(500).json({
            error: `Proxy conversion failed: ${transcode.error || 'FFmpeg error'}`,
          });
          return;
        }

        const stat = await fs.promises.stat(outPath);
        res.setHeader('Content-Type', 'video/mp4');
        res.setHeader('Content-Length', String(stat.size));
        res.setHeader('X-Proxy-Duration', String(probe.durationSec));
        res.setHeader('X-Proxy-Width', String(probe.width));
        res.setHeader('X-Proxy-Height', String(probe.height));
        res.setHeader('X-Proxy-Fps', String(probe.fps));

        const stream = fs.createReadStream(outPath);
        stream.on('error', () => {
          cleanup();
          if (!res.headersSent) res.status(500).end();
        });
        res.on('finish', cleanup);
        res.on('close', cleanup);
        stream.pipe(res);
      } catch (err) {
        cleanup();
        if (!res.headersSent) {
          res.status(500).json({
            error: err instanceof Error ? err.message : 'Proxy transcode failed.',
          });
        }
      }
    }
  );

  /**
   * POST /api/video-editor/export
   * Renders & transcodes single-clip or multi-clip video edits (up to 128 uploaded files or 256
   * zero-copy/chunked server mediaIds) into any of the 12 supported multi-format containers & codecs.
   */
  app.post(
    '/api/video-editor/export',
    upload.fields([
      { name: 'video', maxCount: 128 },
      { name: 'audio', maxCount: 1 },
    ]),
    async (req: Request, res: Response) => {
      const files = req.files as Record<string, Express.Multer.File[]> | undefined;
      const uploadedVideoFiles = files?.video ?? [];
      const audioFile = files?.audio?.[0] ?? null;
      const manifest = sanitizeManifest(req.body?.manifest);

      // Resolve each asset slot from either registered server mediaIds (zero re-upload for 70-80GB files!)
      // or freshly uploaded multipart video files.
      interface ResolvedSourceFile {
        path: string;
        originalname: string;
      }
      const resolvedSources: ResolvedSourceFile[] = [];
      let uploadCursor = 0;

      if (manifest.mediaIds.length > 0) {
        for (const maybeId of manifest.mediaIds) {
          if (maybeId) {
            const sess = mediaSessions.get(maybeId);
            if (sess?.sourcePath && fs.existsSync(sess.sourcePath)) {
              sess.lastAccessMs = Date.now();
              resolvedSources.push({ path: sess.sourcePath, originalname: sess.originalName });
              continue;
            }
          }
          const nextUpload = uploadedVideoFiles[uploadCursor++];
          if (nextUpload?.path) {
            resolvedSources.push({ path: nextUpload.path, originalname: nextUpload.originalname });
          }
        }
      }
      while (uploadCursor < uploadedVideoFiles.length) {
        const nextUpload = uploadedVideoFiles[uploadCursor++];
        if (nextUpload?.path) {
          resolvedSources.push({ path: nextUpload.path, originalname: nextUpload.originalname });
        }
      }

      if (resolvedSources.length === 0) {
        if (audioFile?.path) void fs.promises.unlink(audioFile.path).catch(() => undefined);
        res.status(400).json({ error: 'No source video provided for Video Editor export.' });
        return;
      }

      const workDir = path.join(os.tmpdir(), `trgvc-vedit-${crypto.randomUUID()}`);
      const cleanup = () => {
        for (const f of uploadedVideoFiles) {
          void fs.promises.unlink(f.path).catch(() => undefined);
        }
        if (audioFile?.path) {
          void fs.promises.unlink(audioFile.path).catch(() => undefined);
        }
        void fs.promises.rm(workDir, { recursive: true, force: true }).catch(() => undefined);
      };

      try {
        await fs.promises.mkdir(workDir, { recursive: true });
        const spec = getVideoEditorFormatSpec(manifest.exportOptions.formatId);
        const outputPath = path.join(workDir, `output.${spec.extension}`);

        const primaryProbe = await probeMediaFile(
          ffprobeBin,
          resolvedSources[0].path,
          resolvedSources[0].originalname
        );

        const clips: VideoClipItem[] =
          manifest.clips.length > 0
            ? manifest.clips
            : [
                {
                  id: 'clip-0',
                  name: resolvedSources[0].originalname || 'Clip 1',
                  sourceKind: 'upload',
                  fileIndex: 0,
                  sourceDurationSec: primaryProbe.durationSec,
                  trimStartSec: 0,
                  trimEndSec: primaryProbe.durationSec,
                  speed: 1,
                  reversed: false,
                  volumePct: 100,
                  muted: !primaryProbe.hasAudio,
                  fadeInSec: 0,
                  fadeOutSec: 0,
                  transitionInId: 'tr-cut',
                  transitionDurationSec: 0.5,
                  vfxId: 'vfx-none',
                  colorTag: '#31a8ff',
                },
              ];

        const useReplacementAudio = Boolean(
          spec.supportsAudio && manifest.exportOptions.replaceWithStudioAudio && audioFile?.path
        );

        const exportTimeoutMs = 30 * 60 * 1000; // 30 min timeout for large 2K/4K/RAW renders
        const detectedBackend = (await resolveActiveGpuBackend()) as VideoEditorGpuBackend;
        const targetBackend: VideoEditorGpuBackend = manifest.gpuAcceleration
          ? detectedBackend
          : 'cpu';
        const gpuUtilMode = manifest.gpuUtilizationMode;
        let usedBackend: VideoEditorGpuBackend = targetBackend;

        const hasSingleClipEdgeTransitions =
          clips.length === 1 &&
          ((clips[0].transitionInId && clips[0].transitionInId !== 'tr-cut') ||
            (clips[0].transitionOutId && clips[0].transitionOutId !== 'tr-cut'));

        if (clips.length === 1 && !hasSingleClipEdgeTransitions) {
          const clip = clips[0];
          const sourceFile =
            resolvedSources[Math.min(clip.fileIndex, resolvedSources.length - 1)] ?? resolvedSources[0];
          const sourceProbe =
            sourceFile === resolvedSources[0]
              ? primaryProbe
              : await probeMediaFile(ffprobeBin, sourceFile.path, sourceFile.originalname);

          const effectiveClip: VideoClipItem = {
            ...clip,
            muted: clip.muted || (!sourceProbe.hasAudio && !useReplacementAudio),
          };

          const parallelSlices = planParallelVideoClipSlices({
            trimStartSec: effectiveClip.trimStartSec,
            trimEndSec: effectiveClip.trimEndSec,
            gpuBackend: targetBackend,
            gpuUtilizationMode: gpuUtilMode,
            formatId: spec.id,
            speed: effectiveClip.speed,
            reversed: effectiveClip.reversed,
            deinterlace: manifest.exportOptions.deinterlace,
          });

          let parallelSucceeded = false;
          if (parallelSlices.length >= 2) {
            try {
              const sliceExt = spec.extension === 'ts' ? 'ts' : 'mkv';
              const slicePaths: string[] = new Array(parallelSlices.length);
              await Promise.all(
                parallelSlices.map(async (slice) => {
                  const slicePath = path.join(workDir, `pslice-${slice.index}.${sliceExt}`);
                  const sliceClip: VideoClipItem = {
                    ...effectiveClip,
                    trimStartSec: slice.trimStartSec,
                    trimEndSec: slice.trimEndSec,
                    fadeInSec: slice.isFirst ? effectiveClip.fadeInSec : 0,
                    fadeOutSec: slice.isLast ? effectiveClip.fadeOutSec : 0,
                    // Encode video-only slices in parallel; mux pristine continuous audio once on concat
                    muted: true,
                  };
                  const sliceArgs = buildVideoEditorFfmpegArgs({
                    inputPath: sourceFile.path,
                    outputPath: slicePath,
                    replacementAudioPath: null,
                    clip: sliceClip,
                    grade: manifest.grade,
                    transform: manifest.transform,
                    exportOptions: {
                      ...manifest.exportOptions,
                      replaceWithStudioAudio: false,
                      audioFadeInSec: 0,
                      audioFadeOutSec: 0,
                    },
                    gpuBackend: targetBackend,
                    gpuUtilizationMode: gpuUtilMode,
                  });
                  // Strip MP4-only -tag:v hvc1 & -movflags +faststart for intermediate Matroska slices
                  const cleanedSliceArgs: string[] = [];
                  for (let k = 0; k < sliceArgs.length; k++) {
                    if (
                      sliceExt === 'mkv' &&
                      (sliceArgs[k] === '-tag:v' || sliceArgs[k] === '-movflags') &&
                      k + 1 < sliceArgs.length
                    ) {
                      k += 1;
                      continue;
                    }
                    cleanedSliceArgs.push(sliceArgs[k]);
                  }
                  const sliceRun = await runSpawnCapture(ffmpegBin, cleanedSliceArgs, exportTimeoutMs);
                  if (sliceRun.code !== 0) {
                    throw new Error(sliceRun.stderr.slice(-300) || `Slice ${slice.index} failed`);
                  }
                  slicePaths[slice.index] = slicePath;
                })
              );

              const concatListPath = path.join(workDir, 'pslice-concat.txt');
              const concatLines = slicePaths
                .map((p) => `file '${p.replace(/\\/g, '/').replace(/'/g, "'\\''")}'`)
                .join('\n');
              await fs.promises.writeFile(concatListPath, `${concatLines}\n`, 'utf8');

              const trimStart = Math.max(0, effectiveClip.trimStartSec);
              const trimDur = Math.max(0.2, effectiveClip.trimEndSec - trimStart);
              const effDur = computeClipEffectiveDurationSec(effectiveClip);
              const concatArgs: string[] = [
                '-y',
                '-hide_banner',
                '-loglevel',
                'error',
                '-f',
                'concat',
                '-safe',
                '0',
                '-i',
                concatListPath,
              ];

              const hasAudioOut =
                spec.supportsAudio && (useReplacementAudio || (!effectiveClip.muted && sourceProbe.hasAudio));
              if (useReplacementAudio && audioFile?.path) {
                concatArgs.push('-i', audioFile.path, '-map', '0:v:0', '-map', '1:a:0');
              } else if (hasAudioOut) {
                concatArgs.push(
                  '-ss',
                  trimStart.toFixed(3),
                  '-t',
                  trimDur.toFixed(3),
                  '-i',
                  sourceFile.path,
                  '-map',
                  '0:v:0',
                  '-map',
                  '1:a:0'
                );
              } else {
                concatArgs.push('-map', '0:v:0');
              }

              concatArgs.push('-c:v', 'copy');
              if (spec.id === 'mp4-hevc') {
                concatArgs.push('-tag:v', 'hvc1');
              }

              if (hasAudioOut) {
                const af = buildFfmpegAudioFilterChain({
                  speed: useReplacementAudio ? 1 : effectiveClip.speed,
                  reversed: false,
                  volumePct: useReplacementAudio ? 100 : effectiveClip.volumePct,
                  fadeInSec: Math.max(
                    useReplacementAudio ? 0 : effectiveClip.fadeInSec,
                    manifest.exportOptions.audioFadeInSec
                  ),
                  fadeOutSec: Math.max(
                    useReplacementAudio ? 0 : effectiveClip.fadeOutSec,
                    manifest.exportOptions.audioFadeOutSec
                  ),
                  clipEffectiveDurationSec: effDur,
                });
                if (af) concatArgs.push('-af', af);
                if (spec.id === 'mov-studio') {
                  concatArgs.push('-c:a', 'pcm_s24le');
                } else if (spec.id === 'mkv-hevc') {
                  concatArgs.push('-c:a', 'flac');
                } else if (spec.id === 'ts-mpeg') {
                  concatArgs.push('-c:a', 'aac', '-b:a', '256k');
                } else {
                  concatArgs.push('-c:a', 'aac', '-b:a', '320k');
                }
                concatArgs.push('-shortest');
              } else {
                concatArgs.push('-an');
              }

              if (spec.id === 'ts-mpeg') {
                concatArgs.push('-f', 'mpegts');
              } else if (spec.extension === 'mp4' || spec.extension === 'mov') {
                concatArgs.push('-movflags', '+faststart');
              }
              concatArgs.push(outputPath);

              const concatRun = await runSpawnCapture(ffmpegBin, concatArgs, exportTimeoutMs);
              if (concatRun.code === 0) {
                parallelSucceeded = true;
              }
            } catch (parallelErr) {
              console.warn(
                'Parallel GPU single-clip transcode fell back to single-pass encode:',
                parallelErr
              );
            }
          }

          if (!parallelSucceeded) {
            const args = buildVideoEditorFfmpegArgs({
              inputPath: sourceFile.path,
              outputPath,
              replacementAudioPath: useReplacementAudio ? audioFile?.path ?? null : null,
              clip: effectiveClip,
              grade: manifest.grade,
              transform: manifest.transform,
              exportOptions: manifest.exportOptions,
              gpuBackend: targetBackend,
              gpuUtilizationMode: gpuUtilMode,
            });

            let run = await runSpawnCapture(ffmpegBin, args, exportTimeoutMs);
            if (run.code !== 0 && targetBackend !== 'cpu') {
              usedBackend = 'cpu';
              const cpuFallbackArgs = buildVideoEditorFfmpegArgs({
                inputPath: sourceFile.path,
                outputPath,
                replacementAudioPath: useReplacementAudio ? audioFile?.path ?? null : null,
                clip: effectiveClip,
                grade: manifest.grade,
                transform: manifest.transform,
                exportOptions: manifest.exportOptions,
                gpuBackend: 'cpu',
                gpuUtilizationMode: gpuUtilMode,
              });
              run = await runSpawnCapture(ffmpegBin, cpuFallbackArgs, exportTimeoutMs);
            }

            if (run.code !== 0) {
              cleanup();
              res.status(500).json({
                error: `FFmpeg multi-format export failed (${spec.shortLabel}): ${run.stderr.slice(-400) || run.error?.message || 'Unknown error'}`,
              });
              return;
            }
          }
        } else {
          const segPaths: string[] = new Array(clips.length);
          const hasAnyAudio =
            spec.supportsAudio &&
            !useReplacementAudio &&
            clips.some((c) => !c.muted);

          const buildIntermediateCodecArgs = (backend: VideoEditorGpuBackend): string[] => {
            switch (backend) {
              case 'nvenc':
                return [
                  '-c:v',
                  'h264_nvenc',
                  '-preset',
                  'p4',
                  '-tune',
                  'hq',
                  '-rc',
                  'vbr',
                  '-cq',
                  '18',
                  '-b:v',
                  '0',
                  '-surfaces',
                  gpuUtilMode === 'max-gpu' ? '32' : '16',
                  '-pix_fmt',
                  'yuv420p',
                ];
              case 'amf':
                return [
                  '-c:v',
                  'h264_amf',
                  '-quality',
                  'balanced',
                  '-rc',
                  'cqp',
                  '-qp_i',
                  '18',
                  '-qp_p',
                  '20',
                  '-pix_fmt',
                  'yuv420p',
                ];
              case 'qsv':
                return [
                  '-c:v',
                  'h264_qsv',
                  '-preset',
                  'fast',
                  '-global_quality',
                  '19',
                  '-pix_fmt',
                  'yuv420p',
                ];
              case 'videotoolbox':
                return ['-c:v', 'h264_videotoolbox', '-q:v', '75', '-pix_fmt', 'yuv420p'];
              case 'vaapi':
                return ['-c:v', 'h264_vaapi', '-qp', '19', '-pix_fmt', 'yuv420p'];
              default:
                return [
                  '-c:v',
                  'libx264',
                  '-preset',
                  'veryfast',
                  '-crf',
                  '18',
                  '-pix_fmt',
                  'yuv420p',
                ];
            }
          };

          const renderClipSegment = async (i: number): Promise<void> => {
            const clip = clips[i];
            const sourceFile =
              resolvedSources[Math.min(clip.fileIndex, resolvedSources.length - 1)] ?? resolvedSources[0];
            const sourceProbe =
              sourceFile === resolvedSources[0]
                ? primaryProbe
                : await probeMediaFile(ffprobeBin, sourceFile.path, sourceFile.originalname);

            const segPath = path.join(workDir, `seg-${i}.mkv`);
            const effDur = computeClipEffectiveDurationSec(clip);
            const trimStart = Math.max(0, clip.trimStartSec);
            const trimDur = Math.max(0.2, clip.trimEndSec - trimStart);

            const vf = buildFfmpegVideoFilterChain({
              grade: manifest.grade,
              transform: manifest.transform,
              vfxId: clip.vfxId,
              vfxIds: clip.vfxIds,
              speed: clip.speed,
              reversed: clip.reversed,
              fadeInSec: clip.fadeInSec,
              fadeOutSec: clip.fadeOutSec,
              clipEffectiveDurationSec: effDur,
              width: manifest.exportOptions.width,
              height: manifest.exportOptions.height,
              fps: manifest.exportOptions.fps,
              deinterlace: manifest.exportOptions.deinterlace,
              denoise: manifest.exportOptions.denoise,
              stabilizeGuard: manifest.exportOptions.stabilizeGuard,
            });

            const buildSegArgs = (backend: VideoEditorGpuBackend): string[] => {
              const segArgs: string[] = [
                '-y',
                '-hide_banner',
                '-loglevel',
                'error',
                ...buildHardwareDecodePreInputArgs(backend, gpuUtilMode),
                '-ss',
                trimStart.toFixed(3),
                '-t',
                trimDur.toFixed(3),
                '-i',
                sourceFile.path,
              ];

              const includeSegAudio = hasAnyAudio && sourceProbe.hasAudio && !clip.muted;
              if (hasAnyAudio && !includeSegAudio) {
                segArgs.push(
                  '-f',
                  'lavfi',
                  '-t',
                  effDur.toFixed(3),
                  '-i',
                  'anullsrc=channel_layout=stereo:sample_rate=48000',
                  '-map',
                  '0:v:0',
                  '-map',
                  '1:a:0'
                );
              } else {
                segArgs.push('-map', '0:v:0');
                if (includeSegAudio) segArgs.push('-map', '0:a:0');
              }

              segArgs.push('-vf', vf, ...buildIntermediateCodecArgs(backend));

              if (hasAnyAudio) {
                if (includeSegAudio) {
                  const af = buildFfmpegAudioFilterChain({
                    speed: clip.speed,
                    reversed: clip.reversed,
                    volumePct: clip.volumePct,
                    fadeInSec: clip.fadeInSec,
                    fadeOutSec: clip.fadeOutSec,
                    clipEffectiveDurationSec: effDur,
                  });
                  if (af) segArgs.push('-af', af);
                }
                segArgs.push('-c:a', 'aac', '-b:a', '256k', '-ar', '48000', '-ac', '2', '-shortest');
              } else {
                segArgs.push('-an');
              }

              segArgs.push(segPath);
              return segArgs;
            };

            let segRun = await runSpawnCapture(ffmpegBin, buildSegArgs(targetBackend), exportTimeoutMs);
            if (segRun.code !== 0 && targetBackend !== 'cpu') {
              usedBackend = 'cpu';
              segRun = await runSpawnCapture(ffmpegBin, buildSegArgs('cpu'), exportTimeoutMs);
            }
            if (segRun.code !== 0) {
              throw new Error(
                `Segment ${i + 1} render failed: ${segRun.stderr.slice(-300) || segRun.error?.message}`
              );
            }
            segPaths[i] = segPath;
          };

          // Saturate hardware NVENC (up to 4) / AMF / QSV (up to 3) sessions in parallel in Max GPU Turbo mode
          const segConcurrency = getVideoEditorMaxSegmentConcurrency(
            targetBackend,
            clips.length,
            gpuUtilMode
          );
          let nextSegIdx = 0;
          const runSegWorker = async () => {
            while (nextSegIdx < clips.length) {
              const idx = nextSegIdx;
              nextSegIdx += 1;
              await renderClipSegment(idx);
            }
          };
          await Promise.all(Array.from({ length: segConcurrency }, () => runSegWorker()));

          const segDurations: number[] = [];
          for (let i = 0; i < segPaths.length; i++) {
            const segProbe = await probeMediaFile(ffprobeBin, segPaths[i], `seg-${i}.mkv`);
            segDurations.push(
              Math.max(0.2, segProbe.durationSec || computeClipEffectiveDurationSec(clips[i]))
            );
          }

          const transitionGraph = buildFfmpegXfadeFilterGraph(
            clips.map((c, idx) => ({
              durationSec: segDurations[idx] ?? computeClipEffectiveDurationSec(c),
              transitionInId: c.transitionInId,
              transitionDurationSec: c.transitionDurationSec,
              transitionOutId: c.transitionOutId,
              transitionOutDurationSec: c.transitionOutDurationSec,
            })),
            Boolean(hasAnyAudio && spec.supportsAudio && !useReplacementAudio),
            {
              width: manifest.exportOptions.width,
              height: manifest.exportOptions.height,
              fps: manifest.exportOptions.fps,
            }
          );

          const buildFinalPassArgs = async (backend: VideoEditorGpuBackend): Promise<string[]> => {
            const finalArgs: string[] = [
              '-y',
              '-hide_banner',
              '-loglevel',
              'error',
              ...buildHardwareDecodePreInputArgs(backend, gpuUtilMode),
            ];

            if (transitionGraph.hasTransitions) {
              for (const p of segPaths) {
                finalArgs.push('-i', p);
              }
              const audioInputIdx = segPaths.length;
              if (useReplacementAudio && audioFile?.path) {
                finalArgs.push('-i', audioFile.path);
              }

              let filterComplex = transitionGraph.filterComplex;
              let videoMap = transitionGraph.videoOutLabel;
              if (spec.id === 'gif-hq') {
                filterComplex += `;${videoMap}fps=${Math.min(24, manifest.exportOptions.fps)},split[gs0][gs1];[gs0]palettegen=max_colors=256:stats_mode=diff[gp];[gs1][gp]paletteuse=dither=floyd_steinberg[gout]`;
                videoMap = '[gout]';
              }

              finalArgs.push('-filter_complex', filterComplex, '-map', videoMap);

              if (useReplacementAudio && audioFile?.path) {
                finalArgs.push('-map', `${audioInputIdx}:a:0`, '-shortest');
              } else if (transitionGraph.audioOutLabel && spec.supportsAudio) {
                finalArgs.push('-map', transitionGraph.audioOutLabel);
              } else {
                finalArgs.push('-an');
              }
            } else {
              const concatListPath = path.join(workDir, 'concat.txt');
              const concatLines = segPaths
                .map((p) => `file '${p.replace(/\\/g, '/').replace(/'/g, "'\\''")}'`)
                .join('\n');
              await fs.promises.writeFile(concatListPath, `${concatLines}\n`, 'utf8');

              finalArgs.push('-f', 'concat', '-safe', '0', '-i', concatListPath);

              if (useReplacementAudio && audioFile?.path) {
                finalArgs.push('-i', audioFile.path, '-map', '0:v:0', '-map', '1:a:0', '-shortest');
              } else {
                finalArgs.push('-map', '0:v:0');
                if (hasAnyAudio && spec.supportsAudio) {
                  finalArgs.push('-map', '0:a:0?');
                } else {
                  finalArgs.push('-an');
                }
              }

              if (spec.id === 'gif-hq') {
                finalArgs.push(
                  '-vf',
                  `fps=${Math.min(24, manifest.exportOptions.fps)},split[s0][s1];[s0]palettegen=max_colors=256:stats_mode=diff[p];[s1][p]paletteuse=dither=floyd_steinberg`
                );
              }
            }

            const codecArgs = buildFormatOutputCodecArgs(
              spec.id,
              manifest.exportOptions.bitrateMbps,
              manifest.exportOptions.fps,
              backend,
              gpuUtilMode
            );
            const omitAudioCodec = !spec.supportsAudio || (!hasAnyAudio && !useReplacementAudio);
            if (omitAudioCodec) {
              for (let i = 0; i < codecArgs.length; i++) {
                if (codecArgs[i] === '-c:a' || codecArgs[i] === '-b:a') {
                  i += 1;
                  continue;
                }
                finalArgs.push(codecArgs[i]);
              }
            } else {
              finalArgs.push(...codecArgs);
            }

            finalArgs.push(outputPath);
            return finalArgs;
          };

          let finalRun = await runSpawnCapture(
            ffmpegBin,
            await buildFinalPassArgs(targetBackend),
            exportTimeoutMs
          );
          if (finalRun.code !== 0 && targetBackend !== 'cpu') {
            usedBackend = 'cpu';
            finalRun = await runSpawnCapture(
              ffmpegBin,
              await buildFinalPassArgs('cpu'),
              exportTimeoutMs
            );
          }

          if (finalRun.code !== 0) {
            cleanup();
            res.status(500).json({
              error: `Final multi-format export failed (${spec.shortLabel}): ${finalRun.stderr.slice(-400) || finalRun.error?.message}`,
            });
            return;
          }
        }

        const stat = await fs.promises.stat(outputPath);
        if (!stat || stat.size < 256) {
          cleanup();
          res.status(500).json({ error: 'Exported video file was empty.' });
          return;
        }

        const encoderLabel = getVideoEditorGpuEncoderLabel(spec.id, usedBackend);
        res.setHeader('Content-Type', spec.mimeType);
        res.setHeader('Content-Length', String(stat.size));
        res.setHeader('Content-Disposition', `attachment; filename="${manifest.filename}"`);
        res.setHeader('X-Video-Editor-Format', spec.id);
        res.setHeader('X-Video-Editor-Clips', String(clips.length));
        res.setHeader('X-Video-Encoder-Backend', usedBackend);
        res.setHeader('X-Video-Encoder-Name', encoderLabel);

        const stream = fs.createReadStream(outputPath);
        stream.on('error', () => {
          cleanup();
          if (!res.headersSent) res.status(500).end();
        });
        res.on('finish', cleanup);
        res.on('close', cleanup);
        stream.pipe(res);
      } catch (err) {
        cleanup();
        if (!res.headersSent) {
          res.status(500).json({
            error: err instanceof Error ? err.message : 'Video Editor export failed.',
          });
        }
      }
    }
  );
}
