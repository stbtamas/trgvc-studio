import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, type ChildProcess } from 'node:child_process';
import express, { type Express, type Request, type Response } from 'express';
import type multer from 'multer';
import {
  ACCEPTED_VIDEO_INPUT_EXTENSIONS,
  buildFfmpegAudioFilterChain,
  buildFfmpegCfrArgs,
  buildFfmpegVideoFilterChain,
  buildFormatOutputCodecArgs,
  buildHardwareDecodePreInputArgs,
  buildVideoEditorFfmpegArgs,
  computeClipEffectiveDurationSec,
  DEFAULT_VIDEO_COLOR_GRADE,
  DEFAULT_VIDEO_EXPORT_OPTIONS,
  DEFAULT_VIDEO_TRANSFORM,
  evaluateExportedVideoIntegrity,
  getVideoEditorFormatSpec,
  getVideoEditorGpuEncoderLabel,
  getVideoEditorMaxSegmentConcurrency,
  planParallelVideoClipSlices,
  resolveFfmpegCfrFlag,
  resolveSegmentVideoDurationSec,
  type FfmpegCfrFlag,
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
import {
  buildFfmpegPlainConcatFilterGraph,
  buildFfmpegXfadeFilterGraph,
} from '../utils/videoTransitionsEngine';
import {
  computeVideoExportEtaSec,
  estimatePreExportVideoRender,
  parseFfmpegProgressChunk,
  type FfmpegProgressSample,
  type VideoExportJobStatus,
  type VideoExportPhase,
  type VideoExportSliceStatus,
} from '../utils/videoExportProgress';
import {
  buildMultiTrackAudioMixFilterGraph,
  resolveAudioTrackMixPlan,
  sanitizeAudioMixMode,
  sanitizeExportableAudioClips,
  sanitizeExportableAudioTracks,
  type ExportableAudioLayerClip,
  type ExportableTimelineTrack,
} from '../utils/videoAudioMixFfmpeg';
import {
  isClipFrameCustomTransformed,
  type GaussianBlurClip,
  type TitleTrackClip,
} from '../utils/videoTimelinePro';
import type {
  VideoCaptionCue,
  VideoColorWheelsState,
} from '../utils/videoNleProSuite';
import type { VideoToneCurvesState } from '../utils/videoNleStudioPlus';
import type {
  VideoChromaKeySettings,
  VideoFrameMaskSettings,
} from '../utils/videoProTools';
import type {
  CinemaFrameOverlaySettings,
  StabilizeLensSettings,
} from '../utils/videoNleWave3';
import type { VideoTitleOverlaySettings } from '../utils/videoEditorPro200';
import {
  buildFfmpegTimelineFxCompositeGraph,
  buildV1FreeTransformFilterSteps,
  hasActiveTimelineFxOrOverlays,
  sanitizeExportableBrollClips,
  sanitizeExportableCaptions,
  sanitizeExportableChromaKey,
  sanitizeExportableCinemaFrameOverlay,
  sanitizeExportableColorWheels,
  sanitizeExportableFrameMask,
  sanitizeExportableStabilizeLens,
  sanitizeExportableTitleClips,
  sanitizeExportableTitleOverlay,
  sanitizeExportableToneCurves,
  sanitizeExportableVisualTracks,
  type ExportableBrollOverlayClip,
  type ExportableVisualTrack,
  type ResolvedExportOverlayClip,
} from '../utils/videoTimelineFxFfmpeg';

const SYSTEM_DRAWTEXT_FONT_CANDIDATES = [
  '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
  '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf',
  '/usr/share/fonts/TTF/DejaVuSans-Bold.ttf',
  '/System/Library/Fonts/Supplemental/Arial Bold.ttf',
  'C:/Windows/Fonts/arialbd.ttf',
];

let cachedDrawtextFontPath: string | null | undefined;
function resolveSystemDrawtextFontPath(): string | null {
  if (cachedDrawtextFontPath !== undefined) return cachedDrawtextFontPath;
  for (const p of SYSTEM_DRAWTEXT_FONT_CANDIDATES) {
    try {
      if (fs.existsSync(p)) {
        cachedDrawtextFontPath = p;
        return p;
      }
    } catch {
      // ignore
    }
  }
  cachedDrawtextFontPath = null;
  return null;
}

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

const ffmpegCfrFlagCache = new Map<string, FfmpegCfrFlag>();

async function detectFfmpegCfrFlag(ffmpegBin: string): Promise<FfmpegCfrFlag> {
  const cached = ffmpegCfrFlagCache.get(ffmpegBin);
  if (cached) return cached;
  try {
    const helpRun = await runSpawnCapture(ffmpegBin, ['-hide_banner', '-h', 'long'], 8_000);
    const helpText = `${helpRun.stdout}\n${helpRun.stderr}`;
    if (/(?:^|\s)-(?:fps_mode|vsync)(?:\s|$)/m.test(helpText)) {
      const flag = resolveFfmpegCfrFlag(helpText);
      ffmpegCfrFlagCache.set(ffmpegBin, flag);
      return flag;
    }
    const verRun = await runSpawnCapture(ffmpegBin, ['-version'], 8_000);
    const flag = resolveFfmpegCfrFlag(`${verRun.stdout}\n${verRun.stderr}`);
    ffmpegCfrFlagCache.set(ffmpegBin, flag);
    return flag;
  } catch {
    return '-fps_mode';
  }
}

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

function injectFfmpegProgressPipeArgs(args: string[]): string[] {
  const out = [...args];
  const insertAt = out[0] === '-y' ? 1 : 0;
  out.splice(insertAt, 0, '-progress', 'pipe:1', '-nostats');
  return out;
}

function runSpawnWithProgress(
  bin: string,
  args: string[],
  options: {
    timeoutMs?: number;
    activeProcs?: Set<ChildProcess>;
    isCancelled?: () => boolean;
    onProgress?: (sample: FfmpegProgressSample) => void;
  } = {}
): Promise<{ code: number | null; stdout: string; stderr: string; error?: Error; cancelled?: boolean }> {
  const timeoutMs = options.timeoutMs ?? 300_000;
  if (options.isCancelled?.()) {
    return Promise.resolve({ code: -2, stdout: '', stderr: 'Cancelled by user.', cancelled: true });
  }
  const finalArgs = options.onProgress ? injectFfmpegProgressPipeArgs(args) : args;

  return new Promise((resolve) => {
    let settled = false;
    const proc = spawn(bin, finalArgs, { stdio: ['ignore', 'pipe', 'pipe'], shell: false });
    options.activeProcs?.add(proc);
    let stdout = '';
    let stderr = '';
    let progressCarry = '';

    const cleanupProc = () => {
      options.activeProcs?.delete(proc);
    };

    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        cleanupProc();
        try {
          proc.kill('SIGKILL');
        } catch {
          // ignore
        }
        resolve({ code: -1, stdout, stderr: `${stderr}\nProcess timed out.` });
      }
    }, timeoutMs);

    proc.stdout?.on('data', (chunk: Buffer) => {
      const text = chunk.toString('utf8');
      if (options.onProgress) {
        const parsed = parseFfmpegProgressChunk(text, progressCarry);
        progressCarry = parsed.carry;
        for (const sample of parsed.samples) {
          try {
            options.onProgress(sample);
          } catch {
            // ignore telemetry callback error
          }
        }
      } else if (stdout.length < 250_000) {
        stdout += text;
      }
    });
    proc.stderr?.on('data', (chunk: Buffer) => {
      stderr = (stderr + chunk.toString('utf8')).slice(-4000);
    });
    proc.on('error', (err) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        cleanupProc();
        resolve({ code: -1, stdout, stderr, error: err, cancelled: Boolean(options.isCancelled?.()) });
      }
    });
    proc.on('close', (code) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        cleanupProc();
        resolve({
          code,
          stdout,
          stderr,
          cancelled: Boolean(options.isCancelled?.()),
        });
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

interface StreamPacketMetrics {
  videoDurationSec: number | null;
  audioDurationSec: number | null;
  formatDurationSec: number | null;
  videoPacketCount: number | null;
  hasAudio: boolean;
}

/**
 * Probes exact video/audio stream durations and video packet counts using fast
 * header-only `-count_packets` (no frame decoding). Prevents Matroska container
 * audio/B-frame flush padding from inflating `xfade` offsets and powers post-export
 * integrity verification.
 */
async function probeStreamPacketMetrics(
  ffprobeBin: string,
  filePath: string,
  targetFps: number,
  fallbackSec: number
): Promise<StreamPacketMetrics> {
  const res = await runSpawnCapture(
    ffprobeBin,
    [
      '-v',
      'error',
      '-count_packets',
      '-show_entries',
      'stream=codec_type,nb_read_packets,avg_frame_rate,r_frame_rate,duration:format=duration',
      '-of',
      'json',
      filePath,
    ],
    20_000
  );

  if (res.code !== 0 || !res.stdout.trim()) {
    return {
      videoDurationSec: null,
      audioDurationSec: null,
      formatDurationSec: null,
      videoPacketCount: null,
      hasAudio: false,
    };
  }

  try {
    const parsed = JSON.parse(res.stdout) as {
      streams?: Array<{
        codec_type?: string;
        nb_read_packets?: string;
        avg_frame_rate?: string;
        r_frame_rate?: string;
        duration?: string;
      }>;
      format?: { duration?: string };
    };
    const streams = Array.isArray(parsed.streams) ? parsed.streams : [];
    const vStream = streams.find((s) => s.codec_type === 'video');
    const aStream = streams.find((s) => s.codec_type === 'audio');
    const rawVPackets = Number(vStream?.nb_read_packets);
    const videoPacketCount =
      Number.isFinite(rawVPackets) && rawVPackets > 0 ? Math.floor(rawVPackets) : null;
    const rawVDur = Number(vStream?.duration);
    const rawADur = Number(aStream?.duration);
    const rawFmtDur = Number(parsed.format?.duration);
    const effectiveFps =
      targetFps > 0
        ? targetFps
        : parseFrameRate(vStream?.avg_frame_rate || vStream?.r_frame_rate);

    const videoDurationSec = vStream
      ? resolveSegmentVideoDurationSec({
          videoPacketCount,
          targetFps: effectiveFps,
          videoStreamDurationSec: Number.isFinite(rawVDur) && rawVDur > 0 ? rawVDur : null,
          formatDurationSec: Number.isFinite(rawFmtDur) && rawFmtDur > 0 ? rawFmtDur : null,
          fallbackSec,
        })
      : null;

    return {
      videoDurationSec,
      audioDurationSec: Number.isFinite(rawADur) && rawADur > 0 ? rawADur : null,
      formatDurationSec: Number.isFinite(rawFmtDur) && rawFmtDur > 0 ? rawFmtDur : null,
      videoPacketCount,
      hasAudio: Boolean(aStream),
    };
  } catch {
    return {
      videoDurationSec: null,
      audioDurationSec: null,
      formatDurationSec: null,
      videoPacketCount: null,
      hasAudio: false,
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
  brollClips: ExportableBrollOverlayClip[];
  rawAudioClips: unknown[];
  audioTracks: ExportableTimelineTrack[];
  visualTracks: ExportableVisualTrack[];
  gaussianBlurs: GaussianBlurClip[];
  colorWheels?: VideoColorWheelsState;
  toneCurves?: VideoToneCurvesState;
  chromaKey?: VideoChromaKeySettings;
  frameMask?: VideoFrameMaskSettings;
  stabilizeLens?: StabilizeLensSettings;
  cinemaFrameOverlay?: CinemaFrameOverlaySettings;
  titleClips: TitleTrackClip[];
  titleOverlay?: VideoTitleOverlaySettings;
  captions: VideoCaptionCue[];
  captionsBurnIn: boolean;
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
    audioMixMode: sanitizeAudioMixMode(rawExport.audioMixMode ?? parsed.audioMixMode),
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
        audioCrossfadeId:
          c.audioCrossfadeId === 'constant-power' ||
          c.audioCrossfadeId === 'constant-gain' ||
          c.audioCrossfadeId === 'exponential' ||
          c.audioCrossfadeId === 'none'
            ? c.audioCrossfadeId
            : undefined,
        audioCrossfadeDurationSec:
          c.audioCrossfadeDurationSec !== undefined
            ? Math.max(0, Math.min(4, Number(c.audioCrossfadeDurationSec) || 0))
            : undefined,
        vfxId: typeof c.vfxId === 'string' ? c.vfxId : 'vfx-none',
        vfxIds: Array.isArray(c.vfxIds)
          ? c.vfxIds.filter((id): id is string => typeof id === 'string' && id.length > 0).slice(0, 16)
          : undefined,
        frameXPct:
          typeof c.frameXPct === 'number' && Number.isFinite(c.frameXPct)
            ? Math.max(-80, Math.min(95, c.frameXPct))
            : undefined,
        frameYPct:
          typeof c.frameYPct === 'number' && Number.isFinite(c.frameYPct)
            ? Math.max(-80, Math.min(95, c.frameYPct))
            : undefined,
        frameWidthPct:
          typeof c.frameWidthPct === 'number' && Number.isFinite(c.frameWidthPct)
            ? Math.max(10, Math.min(200, c.frameWidthPct))
            : undefined,
        frameHeightPct:
          typeof c.frameHeightPct === 'number' && Number.isFinite(c.frameHeightPct)
            ? Math.max(10, Math.min(200, c.frameHeightPct))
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

  const rawAudioClips: unknown[] = Array.isArray(parsed.audioClips)
    ? parsed.audioClips.slice(0, 64)
    : [];
  const audioTracks = sanitizeExportableAudioTracks(parsed.tracks);
  const visualTracks = sanitizeExportableVisualTracks(parsed.tracks);
  const brollClips = sanitizeExportableBrollClips(parsed.brollClips);
  const colorWheels = sanitizeExportableColorWheels(parsed.colorWheels);

  const rawGaussianBlurs = Array.isArray(parsed.gaussianBlurs) ? parsed.gaussianBlurs : [];
  const gaussianBlurs: GaussianBlurClip[] = rawGaussianBlurs
    .filter((b): b is Partial<GaussianBlurClip> => Boolean(b && typeof b === 'object'))
    .slice(0, 24)
    .map((b, idx) => ({
      id: typeof b.id === 'string' && b.id ? b.id : `gauss-${idx}`,
      name: typeof b.name === 'string' && b.name ? b.name : `Gaussian Blur ${idx + 1}`,
      enabled: b.enabled !== false,
      targetLayer:
        b.targetLayer === 'v1' ||
        b.targetLayer === 'v2' ||
        b.targetLayer === 'v3' ||
        b.targetLayer === 'all'
          ? b.targetLayer
          : 'all',
      timeScope: b.timeScope === 'full' ? 'full' : 'portion',
      startSec: Math.max(0, Number(b.startSec) || 0),
      durationSec: Math.max(0.25, Math.min(36000, Number(b.durationSec) || 3)),
      blurriness: Math.max(0, Math.min(100, Number(b.blurriness) || 24)),
      dimensions:
        b.dimensions === 'horizontal' || b.dimensions === 'vertical' ? b.dimensions : 'both',
      maskShape:
        b.maskShape === 'rect' || b.maskShape === 'ellipse' ? b.maskShape : 'full-frame',
      maskXPct: Math.max(0, Math.min(95, Number(b.maskXPct ?? 20))),
      maskYPct: Math.max(0, Math.min(95, Number(b.maskYPct ?? 20))),
      maskWidthPct: Math.max(5, Math.min(100, Number(b.maskWidthPct ?? 60))),
      maskHeightPct: Math.max(5, Math.min(100, Number(b.maskHeightPct ?? 60))),
      maskFeatherPx: Math.max(0, Math.min(100, Number(b.maskFeatherPx ?? 14))),
      invertMask: Boolean(b.invertMask),
    }));

  const toneCurves = sanitizeExportableToneCurves(parsed.toneCurves);
  const chromaKey = sanitizeExportableChromaKey(parsed.chromaKey);
  const frameMask = sanitizeExportableFrameMask(parsed.frameMask);
  const stabilizeLens = sanitizeExportableStabilizeLens(parsed.stabilizeLens);
  const cinemaFrameOverlay = sanitizeExportableCinemaFrameOverlay(parsed.cinemaFrameOverlay);
  const titleClips = sanitizeExportableTitleClips(parsed.titleClips);
  const titleOverlay = sanitizeExportableTitleOverlay(parsed.titleOverlay);
  const captions = sanitizeExportableCaptions(parsed.captions);
  const captionsBurnIn = Boolean(parsed.captionsBurnIn);

  return {
    clips,
    mediaIds,
    brollClips,
    rawAudioClips,
    audioTracks,
    visualTracks,
    gaussianBlurs,
    colorWheels,
    toneCurves,
    chromaKey,
    frameMask,
    stabilizeLens,
    cinemaFrameOverlay,
    titleClips,
    titleOverlay,
    captions,
    captionsBurnIn,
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

  const VIDEO_EXPORT_JOB_TTL_MS = 15 * 60 * 1000;
  const MAX_VIDEO_EXPORT_JOBS = 24;

  interface VideoExportJobRecord {
    jobId: string;
    workDir: string;
    outputPath: string;
    mimeType: string;
    filename: string;
    formatId: string;
    clipCount: number;
    uploadedFiles: Express.Multer.File[];
    audioFile: Express.Multer.File | null;
    extraAudioFiles: Express.Multer.File[];
    overlayImageFiles: Express.Multer.File[];
    activeProcs: Set<ChildProcess>;
    cancelled: boolean;
    cleaned: boolean;
    startedAtMs: number;
    completedAtMs: number | null;
    lastAccessMs: number;
    status: VideoExportJobStatus;
  }

  const activeVideoExportJobs = new Map<string, VideoExportJobRecord>();

  const cleanupVideoExportJobFiles = (job: VideoExportJobRecord) => {
    if (job.cleaned) return;
    job.cleaned = true;
    for (const proc of job.activeProcs) {
      try {
        proc.kill('SIGKILL');
      } catch {
        // ignore
      }
    }
    job.activeProcs.clear();
    for (const f of job.uploadedFiles) {
      void fs.promises.unlink(f.path).catch(() => undefined);
    }
    if (job.audioFile?.path) {
      void fs.promises.unlink(job.audioFile.path).catch(() => undefined);
    }
    for (const f of job.extraAudioFiles) {
      void fs.promises.unlink(f.path).catch(() => undefined);
    }
    for (const f of job.overlayImageFiles) {
      void fs.promises.unlink(f.path).catch(() => undefined);
    }
    void fs.promises.rm(job.workDir, { recursive: true, force: true }).catch(() => undefined);
  };

  const pruneVideoExportJobs = () => {
    const now = Date.now();
    for (const [id, job] of activeVideoExportJobs.entries()) {
      const isTerminal =
        job.status.phase === 'done' ||
        job.status.phase === 'error' ||
        job.status.phase === 'cancelled';
      if (isTerminal && now - job.lastAccessMs > VIDEO_EXPORT_JOB_TTL_MS) {
        cleanupVideoExportJobFiles(job);
        activeVideoExportJobs.delete(id);
      }
    }
    if (activeVideoExportJobs.size > MAX_VIDEO_EXPORT_JOBS) {
      const oldest = Array.from(activeVideoExportJobs.values())
        .filter((j) => j.status.phase === 'done' || j.status.phase === 'error' || j.status.phase === 'cancelled')
        .sort((a, b) => a.lastAccessMs - b.lastAccessMs);
      while (activeVideoExportJobs.size > MAX_VIDEO_EXPORT_JOBS && oldest.length > 0) {
        const drop = oldest.shift();
        if (drop) {
          cleanupVideoExportJobFiles(drop);
          activeVideoExportJobs.delete(drop.jobId);
        }
      }
    }
  };

  const pushJobEvent = (
    job: VideoExportJobRecord | null,
    phase: VideoExportPhase,
    message: string
  ) => {
    if (!job) return;
    const elapsedSec = Number(Math.max(0, (Date.now() - job.startedAtMs) / 1000).toFixed(1));
    const events = job.status.events;
    if (events.length > 0 && events[events.length - 1].message === message) return;
    events.push({ elapsedSec, phase, message });
    if (events.length > 24) {
      events.splice(0, events.length - 24);
    }
  };

  const updateJobTelemetry = (
    job: VideoExportJobRecord | null,
    patch: Partial<VideoExportJobStatus>
  ) => {
    if (!job || job.cancelled) return;
    const elapsedSec = Math.max(0, (Date.now() - job.startedAtMs) / 1000);
    Object.assign(job.status, patch, { elapsedSec });
    if (
      job.status.phase === 'encoding' ||
      job.status.phase === 'transitions' ||
      job.status.phase === 'muxing'
    ) {
      const ratio = Math.max(0, Math.min(1, job.status.progressPct / 100));
      const nextEta = computeVideoExportEtaSec({
        progressRatio: ratio,
        elapsedSec,
        totalDurationSec: job.status.totalDurationSec,
        encodedDurationSec: job.status.encodedDurationSec,
        speedX: job.status.speedX,
        previousEtaSec: job.status.etaSec,
      });
      if (nextEta !== null) {
        job.status.etaSec = nextEta;
      }
    } else if (job.status.phase === 'done') {
      job.status.etaSec = 0;
      job.status.progressPct = 100;
    }
  };

  const resolveRequestVideoSources = (
    req: Request,
    manifest: ReturnType<typeof sanitizeManifest>
  ): {
    uploadedVideoFiles: Express.Multer.File[];
    audioFile: Express.Multer.File | null;
    extraAudioFiles: Express.Multer.File[];
    overlayImageFiles: Express.Multer.File[];
    resolvedSources: Array<{ path: string; originalname: string }>;
  } => {
    const files = req.files as Record<string, Express.Multer.File[]> | undefined;
    const uploadedVideoFiles = [...(files?.video ?? []), ...(files?.videos ?? [])];
    const audioFile = files?.audio?.[0] ?? null;
    const extraAudioFiles = [...(files?.extraAudio ?? [])];
    const overlayImageFiles = [...(files?.overlayImages ?? [])];
    const resolvedSources: Array<{ path: string; originalname: string }> = [];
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

    return { uploadedVideoFiles, audioFile, extraAudioFiles, overlayImageFiles, resolvedSources };
  };

  const buildFormatAudioCodecArgs = (formatId: string): string[] => {
    switch (formatId) {
      case 'webm-vp9':
        return ['-c:a', 'libopus', '-b:a', '256k'];
      case 'mov-studio':
      case 'mov-prores':
        return ['-c:a', 'pcm_s24le'];
      case 'mkv-hevc':
        return ['-c:a', 'flac'];
      case 'avi-mjpeg':
        return ['-c:a', 'pcm_s16le'];
      case 'ts-mpeg':
        return ['-c:a', 'aac', '-b:a', '256k', '-f', 'mpegts'];
      case 'mp4-av1':
        return ['-c:a', 'aac', '-b:a', '192k'];
      case 'mp4-hevc':
      case 'mp4-h264':
      case 'mkv-h264':
      default:
        return ['-c:a', 'aac', '-b:a', '320k'];
    }
  };

  const executeVideoEditorRender = async (params: {
    manifest: ReturnType<typeof sanitizeManifest>;
    resolvedSources: Array<{ path: string; originalname: string }>;
    audioFile: Express.Multer.File | null;
    extraAudioFiles: Express.Multer.File[];
    overlayImageFiles: Express.Multer.File[];
    workDir: string;
    job: VideoExportJobRecord | null;
  }): Promise<{
    outputPath: string;
    spec: ReturnType<typeof getVideoEditorFormatSpec>;
    clipsCount: number;
    usedBackend: VideoEditorGpuBackend;
    encoderLabel: string;
    sizeBytes: number;
  }> => {
    const {
      manifest,
      resolvedSources,
      audioFile,
      extraAudioFiles,
      overlayImageFiles,
      workDir,
      job,
    } = params;
    const isCancelled = () => Boolean(job?.cancelled);
    const activeProcs = job?.activeProcs;

    await fs.promises.mkdir(workDir, { recursive: true });
    const spec = getVideoEditorFormatSpec(manifest.exportOptions.formatId);
    const outputPath = path.join(workDir, `output.${spec.extension}`);

    updateJobTelemetry(job, {
      phase: 'preparing',
      progressPct: 3,
      statusMessage: 'Inspecting source media & audio streams...',
    });
    pushJobEvent(job, 'preparing', `Inspecting ${resolvedSources.length} source file${resolvedSources.length === 1 ? '' : 's'}`);

    const primaryProbe = await probeMediaFile(
      ffprobeBin,
      resolvedSources[0].path,
      resolvedSources[0].originalname
    );
    if (isCancelled()) throw new Error('Export cancelled.');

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

    const totalTimelineSec = Math.max(
      0.5,
      clips.reduce((acc, c) => acc + Math.max(0.2, computeClipEffectiveDurationSec(c)), 0)
    );
    const targetFps = Math.max(1, manifest.exportOptions.fps || 30);
    const totalFrames = Math.max(1, Math.round(totalTimelineSec * targetFps));

    const useReplacementAudio = Boolean(
      spec.supportsAudio && manifest.exportOptions.replaceWithStudioAudio && audioFile?.path
    );

    const exportTimeoutMs = 30 * 60 * 1000;
    const detectedBackend = (await resolveActiveGpuBackend()) as VideoEditorGpuBackend;
    const targetBackend: VideoEditorGpuBackend = manifest.gpuAcceleration
      ? detectedBackend
      : 'cpu';
    const gpuUtilMode = manifest.gpuUtilizationMode;
    let usedBackend: VideoEditorGpuBackend = targetBackend;

    const initialEncoderLabel = getVideoEditorGpuEncoderLabel(spec.id, targetBackend);
    const isCpuOnly =
      spec.id === 'webm-vp9' || spec.id === 'mov-prores' || spec.id === 'gif-hq';
    const preEst = estimatePreExportVideoRender({
      durationSec: totalTimelineSec,
      width: manifest.exportOptions.width,
      height: manifest.exportOptions.height,
      fps: targetFps,
      bitrateMbps: manifest.exportOptions.bitrateMbps,
      backend: targetBackend,
      gpuUtilizationMode: gpuUtilMode,
      clipCount: clips.length,
      hasTransitions: clips.some(
        (c) =>
          (c.transitionInId && c.transitionInId !== 'tr-cut') ||
          (c.transitionOutId && c.transitionOutId !== 'tr-cut')
      ),
      isCpuOnlyFormat: isCpuOnly,
    });

    updateJobTelemetry(job, {
      totalDurationSec: totalTimelineSec,
      totalFrames,
      estimatedTotalBytes: preEst.estimatedOutputBytes,
      etaSec: preEst.estimatedRenderSec,
      encoderName: initialEncoderLabel,
      backend: targetBackend,
      totalClips: clips.length,
      completedClips: 0,
      progressPct: 6,
      statusMessage: `Initialized ${initialEncoderLabel} pipeline (${manifest.exportOptions.width}×${manifest.exportOptions.height} @ ${targetFps}fps)`,
    });
    pushJobEvent(
      job,
      'preparing',
      `Pipeline ready: ${initialEncoderLabel} · ${manifest.exportOptions.width}×${manifest.exportOptions.height} @ ${targetFps}fps`
    );

    const cfrFlag = await detectFfmpegCfrFlag(ffmpegBin);

    const hasSingleClipEdgeTransitions =
      clips.length === 1 &&
      ((clips[0].transitionInId && clips[0].transitionInId !== 'tr-cut') ||
        (clips[0].transitionOutId && clips[0].transitionOutId !== 'tr-cut'));

    const hasTimelineFxOrOverlays = hasActiveTimelineFxOrOverlays({
      clips,
      brollClips: manifest.brollClips,
      gaussianBlurs: manifest.gaussianBlurs,
      tracks: manifest.visualTracks,
      colorWheels: manifest.colorWheels,
      toneCurves: manifest.toneCurves,
      chromaKey: manifest.chromaKey,
      frameMask: manifest.frameMask,
      stabilizeLens: manifest.stabilizeLens,
      cinemaFrameOverlay: manifest.cinemaFrameOverlay,
      titleClips: manifest.titleClips,
      titleOverlay: manifest.titleOverlay,
      captions: manifest.captions,
      captionsBurnIn: manifest.captionsBurnIn,
    });

    if (clips.length === 1 && !hasSingleClipEdgeTransitions && !hasTimelineFxOrOverlays) {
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
      const clipEffDur = Math.max(0.2, computeClipEffectiveDurationSec(effectiveClip));

      const parallelSlices = planParallelVideoClipSlices({
        trimStartSec: effectiveClip.trimStartSec,
        trimEndSec: effectiveClip.trimEndSec,
        gpuBackend: targetBackend,
        gpuUtilizationMode: gpuUtilMode,
        formatId: spec.id,
        fps: manifest.exportOptions.fps,
        speed: effectiveClip.speed,
        reversed: effectiveClip.reversed,
        deinterlace: manifest.exportOptions.deinterlace,
      });

      let parallelSucceeded = false;
      if (parallelSlices.length >= 2) {
        try {
          const sliceExt = spec.extension === 'ts' ? 'ts' : 'mkv';
          const slicePaths: string[] = new Array(parallelSlices.length);
          const sliceState = parallelSlices.map((s) => ({
            index: s.index,
            label: `GPU Slice #${s.index + 1}`,
            durationSec: Math.max(0.2, (s.trimEndSec - s.trimStartSec) / Math.max(0.1, effectiveClip.speed || 1)),
            outTimeSec: 0,
            frame: 0,
            fps: 0,
            speedX: 0,
            bitrateKbps: 0,
            bytes: 0,
            done: false,
          }));

          const syncParallelSliceMetrics = () => {
            if (!job) return;
            const totalSliceDur = Math.max(
              0.2,
              sliceState.reduce((acc, s) => acc + s.durationSec, 0)
            );
            const encodedSec = sliceState.reduce(
              (acc, s) => acc + Math.min(s.durationSec, s.done ? s.durationSec : s.outTimeSec),
              0
            );
            const framesRendered = Math.min(
              totalFrames,
              sliceState.reduce((acc, s) => acc + s.frame, 0)
            );
            const activeFps = sliceState.reduce((acc, s) => acc + (s.done ? 0 : s.fps), 0);
            const fallbackFps =
              activeFps > 0 ? activeFps : sliceState.reduce((acc, s) => acc + s.fps, 0);
            const activeSpeed = sliceState.reduce((acc, s) => acc + (s.done ? 0 : s.speedX), 0);
            const fallbackSpeed =
              activeSpeed > 0 ? activeSpeed : sliceState.reduce((acc, s) => acc + s.speedX, 0);
            const outputBytes = sliceState.reduce((acc, s) => acc + s.bytes, 0);
            const activeBitrates = sliceState.filter((s) => s.bitrateKbps > 0).map((s) => s.bitrateKbps);
            const avgBitrate =
              activeBitrates.length > 0
                ? activeBitrates.reduce((a, b) => a + b, 0) / activeBitrates.length
                : job.status.bitrateKbps;
            const doneSlices = sliceState.filter((s) => s.done).length;
            const ratio = Math.max(0, Math.min(1, encodedSec / totalSliceDur));
            const pct = Number((6 + ratio * 86).toFixed(1));
            const slices: VideoExportSliceStatus[] = sliceState.map((s) => ({
              index: s.index,
              label: s.label,
              progressPct: s.done
                ? 100
                : Math.min(99, Math.round((s.outTimeSec / Math.max(0.2, s.durationSec)) * 100)),
              fps: Number(s.fps.toFixed(1)),
              speedX: Number(s.speedX.toFixed(2)),
              done: s.done,
            }));

            updateJobTelemetry(job, {
              phase: 'encoding',
              progressPct: pct,
              encodedDurationSec: encodedSec,
              framesRendered,
              currentFps: Number(fallbackFps.toFixed(1)),
              speedX: Number(fallbackSpeed.toFixed(2)),
              bitrateKbps: avgBitrate ?? null,
              outputBytes,
              parallelWorkers: parallelSlices.length,
              activeSegmentLabel: `${parallelSlices.length}× Parallel GPU Slices (${doneSlices}/${parallelSlices.length} done)`,
              statusMessage: `Encoding ${parallelSlices.length} parallel GPU slices with ${initialEncoderLabel}...`,
              slices,
            });
          };

          updateJobTelemetry(job, {
            phase: 'encoding',
            parallelWorkers: parallelSlices.length,
            activeSegmentLabel: `${parallelSlices.length}× Parallel GPU Slices`,
            statusMessage: `Launching ${parallelSlices.length} parallel GPU slices (${initialEncoderLabel})...`,
          });
          pushJobEvent(
            job,
            'encoding',
            `Launched ${parallelSlices.length}× parallel GPU slices (${initialEncoderLabel})`
          );

          await Promise.all(
            parallelSlices.map(async (slice) => {
              const slicePath = path.join(workDir, `pslice-${slice.index}.${sliceExt}`);
              const sliceClip: VideoClipItem = {
                ...effectiveClip,
                trimStartSec: slice.trimStartSec,
                trimEndSec: slice.trimEndSec,
                fadeInSec: slice.isFirst ? effectiveClip.fadeInSec : 0,
                fadeOutSec: slice.isLast ? effectiveClip.fadeOutSec : 0,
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
                closedGopForConcat: true,
                cfrFlag,
              });
              const cleanedSliceArgs: string[] = [];
              for (let k = 0; k < sliceArgs.length; k++) {
                if (
                  sliceExt === 'mkv' &&
                  (sliceArgs[k] === '-tag:v' ||
                    sliceArgs[k] === '-movflags' ||
                    sliceArgs[k] === '-video_track_timescale') &&
                  k + 1 < sliceArgs.length
                ) {
                  k += 1;
                  continue;
                }
                cleanedSliceArgs.push(sliceArgs[k]);
              }
              const st = sliceState[slice.index];
              const sliceRun = await runSpawnWithProgress(ffmpegBin, cleanedSliceArgs, {
                timeoutMs: exportTimeoutMs,
                activeProcs,
                isCancelled,
                onProgress: (sample) => {
                  if (sample.outTimeSec !== null) st.outTimeSec = sample.outTimeSec;
                  if (sample.frame !== null) st.frame = sample.frame;
                  if (sample.fps !== null) st.fps = sample.fps;
                  if (sample.speedX !== null) st.speedX = sample.speedX;
                  if (sample.bitrateKbps !== null) st.bitrateKbps = sample.bitrateKbps;
                  if (sample.totalSizeBytes !== null) st.bytes = sample.totalSizeBytes;
                  if (sample.isEnd) st.done = true;
                  syncParallelSliceMetrics();
                },
              });
              if (sliceRun.cancelled || isCancelled()) {
                throw new Error('Export cancelled.');
              }
              if (sliceRun.code !== 0) {
                throw new Error(sliceRun.stderr.slice(-300) || `Slice ${slice.index} failed`);
              }
              st.done = true;
              st.outTimeSec = st.durationSec;
              syncParallelSliceMetrics();
              slicePaths[slice.index] = slicePath;
            })
          );

          if (isCancelled()) throw new Error('Export cancelled.');

          updateJobTelemetry(job, {
            phase: 'muxing',
            progressPct: 93,
            completedClips: 1,
            activeSegmentLabel: 'Lossless Concat & Audio Mux',
            statusMessage: `Muxing ${parallelSlices.length} GPU slices + mastering audio (${spec.shortLabel})...`,
          });
          pushJobEvent(job, 'muxing', `Joining ${parallelSlices.length} GPU slices & muxing audio stream`);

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
            '-fflags',
            '+genpts',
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

          concatArgs.push('-c:v', 'copy', '-avoid_negative_ts', 'make_zero');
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
            const paddedConcatAf = af ? `${af},apad` : 'asetpts=PTS-STARTPTS,apad';
            concatArgs.push('-af', paddedConcatAf);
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
            concatArgs.push('-video_track_timescale', '90000', '-movflags', '+faststart');
          }
          concatArgs.push(outputPath);

          const concatRun = await runSpawnWithProgress(ffmpegBin, concatArgs, {
            timeoutMs: exportTimeoutMs,
            activeProcs,
            isCancelled,
            onProgress: (sample) => {
              if (!job) return;
              const muxRatio =
                sample.outTimeSec !== null
                  ? Math.max(0, Math.min(1, sample.outTimeSec / Math.max(0.2, effDur)))
                  : 0.5;
              updateJobTelemetry(job, {
                phase: 'muxing',
                progressPct: Number((93 + muxRatio * 6).toFixed(1)),
                outputBytes: sample.totalSizeBytes ?? job.status.outputBytes,
              });
            },
          });
          if (concatRun.cancelled || isCancelled()) throw new Error('Export cancelled.');
          if (concatRun.code === 0) {
            const verifyMetrics = await probeStreamPacketMetrics(
              ffprobeBin,
              outputPath,
              targetFps,
              clipEffDur
            );
            const integrity = evaluateExportedVideoIntegrity({
              expectedDurationSec: clipEffDur,
              videoDurationSec: verifyMetrics.videoDurationSec,
              audioDurationSec: verifyMetrics.audioDurationSec,
              videoPacketCount: verifyMetrics.videoPacketCount,
              hasAudio: verifyMetrics.hasAudio,
              isReplacementAudio: useReplacementAudio,
            });
            if (integrity.ok) {
              parallelSucceeded = true;
            } else {
              console.warn(
                `Parallel GPU single-clip integrity check failed (${integrity.reason}); falling back to single-pass render.`
              );
              pushJobEvent(
                job,
                'encoding',
                `Parallel slice check flagged mismatch (${integrity.reason}); re-encoding cleanly in single pass`
              );
              await fs.promises.unlink(outputPath).catch(() => undefined);
            }
          }
        } catch (parallelErr) {
          if (isCancelled()) throw parallelErr;
          console.warn(
            'Parallel GPU single-clip transcode fell back to single-pass encode:',
            parallelErr
          );
          pushJobEvent(job, 'encoding', 'Stepping down to direct single-pass GPU encode');
        }
      }

      if (!parallelSucceeded) {
        const runSinglePass = async (backend: VideoEditorGpuBackend) => {
          const encLabel = getVideoEditorGpuEncoderLabel(spec.id, backend);
          updateJobTelemetry(job, {
            phase: 'encoding',
            backend,
            encoderName: encLabel,
            parallelWorkers: 1,
            activeSegmentLabel: `Direct ${backend === 'cpu' ? 'CPU' : 'GPU'} Pass`,
            slices: [],
            statusMessage: `Encoding with ${encLabel} (${manifest.exportOptions.width}×${manifest.exportOptions.height} @ ${targetFps}fps)...`,
          });
          const args = buildVideoEditorFfmpegArgs({
            inputPath: sourceFile.path,
            outputPath,
            replacementAudioPath: useReplacementAudio ? audioFile?.path ?? null : null,
            clip: effectiveClip,
            grade: manifest.grade,
            transform: manifest.transform,
            exportOptions: manifest.exportOptions,
            gpuBackend: backend,
            gpuUtilizationMode: gpuUtilMode,
            cfrFlag,
          });
          return runSpawnWithProgress(ffmpegBin, args, {
            timeoutMs: exportTimeoutMs,
            activeProcs,
            isCancelled,
            onProgress: (sample) => {
              if (!job) return;
              const outSec = sample.outTimeSec ?? job.status.encodedDurationSec;
              const ratio = Math.max(0, Math.min(1, outSec / clipEffDur));
              updateJobTelemetry(job, {
                phase: 'encoding',
                progressPct: Number((6 + ratio * 92).toFixed(1)),
                encodedDurationSec: Math.min(clipEffDur, outSec),
                framesRendered: sample.frame ?? Math.round(outSec * targetFps),
                currentFps: sample.fps !== null ? Number(sample.fps.toFixed(1)) : job.status.currentFps,
                speedX: sample.speedX !== null ? Number(sample.speedX.toFixed(2)) : job.status.speedX,
                bitrateKbps: sample.bitrateKbps ?? job.status.bitrateKbps,
                outputBytes: sample.totalSizeBytes ?? job.status.outputBytes,
                completedClips: sample.isEnd ? 1 : 0,
              });
            },
          });
        };

        let run = await runSinglePass(targetBackend);
        if (run.cancelled || isCancelled()) throw new Error('Export cancelled.');
        if (run.code !== 0 && targetBackend !== 'cpu') {
          usedBackend = 'cpu';
          pushJobEvent(job, 'encoding', `Hardware encoder unavailable; falling back to CPU (${getVideoEditorGpuEncoderLabel(spec.id, 'cpu')})`);
          run = await runSinglePass('cpu');
        }
        if (run.cancelled || isCancelled()) throw new Error('Export cancelled.');
        if (run.code !== 0) {
          throw new Error(
            `FFmpeg multi-format export failed (${spec.shortLabel}): ${run.stderr.slice(-400) || run.error?.message || 'Unknown error'}`
          );
        }
      }
    } else {
      const segPaths: string[] = new Array(clips.length);
      const hasAnyAudio =
        spec.supportsAudio && !useReplacementAudio && clips.some((c) => !c.muted);

      const buildIntermediateCodecArgs = (backend: VideoEditorGpuBackend): string[] => {
        // Closed GOP with zero B-frames (`-bf 0 -g targetFps`) guarantees every intermediate
        // segment starts at exact PTS 0.000 with zero frame-reordering duration bloat.
        const closedGopArgs = ['-bf', '0', '-g', String(targetFps)];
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
              ...closedGopArgs,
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
              ...closedGopArgs,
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
              ...closedGopArgs,
            ];
          case 'videotoolbox':
            return ['-c:v', 'h264_videotoolbox', '-q:v', '75', '-pix_fmt', 'yuv420p', ...closedGopArgs];
          case 'vaapi':
            return ['-c:v', 'h264_vaapi', '-qp', '19', '-pix_fmt', 'yuv420p', ...closedGopArgs];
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
              ...closedGopArgs,
            ];
        }
      };

      const segConcurrency = getVideoEditorMaxSegmentConcurrency(
        targetBackend,
        clips.length,
        gpuUtilMode
      );

      const clipStates = clips.map((c, idx) => ({
        index: idx,
        label: c.name ? `Clip ${idx + 1}: ${c.name.slice(0, 18)}` : `Clip #${idx + 1}`,
        durationSec: Math.max(0.2, computeClipEffectiveDurationSec(c)),
        outTimeSec: 0,
        frame: 0,
        fps: 0,
        speedX: 0,
        bytes: 0,
        done: false,
      }));

      const syncMultiClipStage1 = () => {
        if (!job) return;
        const totalDur = Math.max(
          0.2,
          clipStates.reduce((acc, s) => acc + s.durationSec, 0)
        );
        const encodedSec = clipStates.reduce(
          (acc, s) => acc + Math.min(s.durationSec, s.done ? s.durationSec : s.outTimeSec),
          0
        );
        const doneCount = clipStates.filter((s) => s.done).length;
        const activeFps = clipStates.reduce((acc, s) => acc + (s.done ? 0 : s.fps), 0);
        const activeSpeed = clipStates.reduce((acc, s) => acc + (s.done ? 0 : s.speedX), 0);
        const frames = Math.min(
          totalFrames,
          clipStates.reduce((acc, s) => acc + s.frame, 0)
        );
        const ratio = Math.max(0, Math.min(1, encodedSec / totalDur));
        const slices: VideoExportSliceStatus[] = clipStates.slice(0, 8).map((s) => ({
          index: s.index,
          label: s.label,
          progressPct: s.done
            ? 100
            : Math.min(99, Math.round((s.outTimeSec / Math.max(0.2, s.durationSec)) * 100)),
          fps: Number(s.fps.toFixed(1)),
          speedX: Number(s.speedX.toFixed(2)),
          done: s.done,
        }));

        updateJobTelemetry(job, {
          phase: 'encoding',
          progressPct: Number((6 + ratio * 52).toFixed(1)),
          encodedDurationSec: encodedSec * 0.55,
          framesRendered: Math.round(frames * 0.55),
          currentFps: Number(activeFps.toFixed(1)),
          speedX: Number((activeSpeed > 0 ? activeSpeed * 0.55 : job.status.speedX).toFixed(2)),
          outputBytes: clipStates.reduce((acc, s) => acc + s.bytes, 0),
          parallelWorkers: segConcurrency,
          completedClips: doneCount,
          activeSegmentLabel: `Pre-rendering Clips (${doneCount}/${clips.length})`,
          statusMessage: `Rendering clip ${Math.min(clips.length, doneCount + 1)} of ${clips.length} (${segConcurrency}× parallel)...`,
          slices,
        });
      };

      pushJobEvent(
        job,
        'encoding',
        `Rendering ${clips.length} timeline clip${clips.length === 1 ? '' : 's'} (${segConcurrency}× parallel workers)`
      );

      const renderClipSegment = async (i: number): Promise<void> => {
        if (isCancelled()) throw new Error('Export cancelled.');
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
            '-fflags',
            '+genpts',
            '-ss',
            trimStart.toFixed(3),
            '-t',
            trimDur.toFixed(3),
            '-i',
            sourceFile.path,
          ];

          const includeSegAudio = hasAnyAudio && sourceProbe.hasAudio && !clip.muted;
          const customV1Transform = isClipFrameCustomTransformed(clip);
          if (hasAnyAudio && !includeSegAudio) {
            segArgs.push(
              '-f',
              'lavfi',
              '-t',
              effDur.toFixed(3),
              '-i',
              'anullsrc=channel_layout=stereo:sample_rate=48000'
            );
          }

          if (customV1Transform) {
            const ft = buildV1FreeTransformFilterSteps(
              clip,
              manifest.exportOptions.width,
              manifest.exportOptions.height,
              '[v1_base]',
              `seg${i}`
            );
            const segFc = `[0:v]${vf}[v1_base];${ft.filterSteps.join(';')}`;
            segArgs.push('-filter_complex', segFc, '-map', ft.outLabel);
          } else {
            segArgs.push('-map', '0:v:0', '-vf', vf);
          }

          if (hasAnyAudio && !includeSegAudio) {
            segArgs.push('-map', '1:a:0');
          } else if (includeSegAudio) {
            segArgs.push('-map', '0:a:0');
          }

          segArgs.push(
            '-r',
            String(targetFps),
            ...buildFfmpegCfrArgs(cfrFlag),
            ...buildIntermediateCodecArgs(backend)
          );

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
              // Append `apad` so `-shortest` ALWAYS terminates at the exact end of the video
              // stream rather than truncating video early if a clip's audio stream is shorter.
              const paddedAf = af ? `${af},apad` : 'asetpts=PTS-STARTPTS,apad';
              segArgs.push('-af', paddedAf);
            }
            // Use lossless uncompressed PCM (zero priming delay / zero frame padding) for intermediate
            // MKV segments so crossfades between clips never hit AAC priming silence glitches or generation loss
            segArgs.push('-c:a', 'pcm_s16le', '-ar', '48000', '-ac', '2', '-shortest');
          } else {
            segArgs.push('-an');
          }

          segArgs.push(segPath);
          return segArgs;
        };

        const st = clipStates[i];
        const onSegProgress = (sample: FfmpegProgressSample) => {
          if (sample.outTimeSec !== null) st.outTimeSec = sample.outTimeSec;
          if (sample.frame !== null) st.frame = sample.frame;
          if (sample.fps !== null) st.fps = sample.fps;
          if (sample.speedX !== null) st.speedX = sample.speedX;
          if (sample.totalSizeBytes !== null) st.bytes = sample.totalSizeBytes;
          if (sample.isEnd) st.done = true;
          syncMultiClipStage1();
        };

        let segRun = await runSpawnWithProgress(ffmpegBin, buildSegArgs(targetBackend), {
          timeoutMs: exportTimeoutMs,
          activeProcs,
          isCancelled,
          onProgress: onSegProgress,
        });
        if (segRun.cancelled || isCancelled()) throw new Error('Export cancelled.');
        if (segRun.code !== 0 && targetBackend !== 'cpu') {
          usedBackend = 'cpu';
          segRun = await runSpawnWithProgress(ffmpegBin, buildSegArgs('cpu'), {
            timeoutMs: exportTimeoutMs,
            activeProcs,
            isCancelled,
            onProgress: onSegProgress,
          });
        }
        if (segRun.cancelled || isCancelled()) throw new Error('Export cancelled.');
        if (segRun.code !== 0) {
          throw new Error(
            `Segment ${i + 1} render failed: ${segRun.stderr.slice(-300) || segRun.error?.message}`
          );
        }
        st.done = true;
        st.outTimeSec = st.durationSec;
        syncMultiClipStage1();
        segPaths[i] = segPath;
      };

      let nextSegIdx = 0;
      const runSegWorker = async () => {
        while (nextSegIdx < clips.length) {
          if (isCancelled()) return;
          const idx = nextSegIdx;
          nextSegIdx += 1;
          await renderClipSegment(idx);
        }
      };
      await Promise.all(Array.from({ length: segConcurrency }, () => runSegWorker()));
      if (isCancelled()) throw new Error('Export cancelled.');

      const segDurations: number[] = [];
      for (let i = 0; i < segPaths.length; i++) {
        const fallbackDur = Math.max(0.2, computeClipEffectiveDurationSec(clips[i]));
        const segMetrics = await probeStreamPacketMetrics(
          ffprobeBin,
          segPaths[i],
          targetFps,
          fallbackDur
        );
        segDurations.push(
          resolveSegmentVideoDurationSec({
            videoPacketCount: segMetrics.videoPacketCount,
            targetFps,
            videoStreamDurationSec: segMetrics.videoDurationSec,
            formatDurationSec: segMetrics.formatDurationSec,
            fallbackSec: fallbackDur,
          })
        );
      }

      const includeInlineAudio = Boolean(hasAnyAudio && spec.supportsAudio && !useReplacementAudio);
      const transitionGraph = buildFfmpegXfadeFilterGraph(
        clips.map((c, idx) => ({
          durationSec: segDurations[idx] ?? computeClipEffectiveDurationSec(c),
          transitionInId: c.transitionInId,
          transitionDurationSec: c.transitionDurationSec,
          transitionOutId: c.transitionOutId,
          transitionOutDurationSec: c.transitionOutDurationSec,
          audioCrossfadeId: c.audioCrossfadeId,
          audioCrossfadeDurationSec: c.audioCrossfadeDurationSec,
        })),
        includeInlineAudio,
        {
          width: manifest.exportOptions.width,
          height: manifest.exportOptions.height,
          fps: targetFps,
        }
      );

      const plainConcatGraph = !transitionGraph.hasTransitions
        ? buildFfmpegPlainConcatFilterGraph(segDurations, includeInlineAudio, { fps: targetFps })
        : null;

      const baseV1DurSec = Math.max(
        0.2,
        transitionGraph.hasTransitions
          ? transitionGraph.expectedDurationSec ?? segDurations.reduce((a, b) => a + b, 0)
          : plainConcatGraph?.expectedDurationSec ?? segDurations.reduce((a, b) => a + b, 0)
      );
      const hiddenVisualTrackSet = new Set(
        manifest.visualTracks.filter((t) => !t.visible).map((t) => t.id.toLowerCase())
      );
      let maxVisibleOverlayEndSec = 0;
      for (const ov of manifest.brollClips) {
        if (
          ov.sourceKind !== 'upload' ||
          hiddenVisualTrackSet.has((ov.trackId ?? 'v2').toLowerCase())
        ) {
          continue;
        }
        maxVisibleOverlayEndSec = Math.max(
          maxVisibleOverlayEndSec,
          Math.max(0, ov.startSec) + Math.max(0.2, ov.durationSec)
        );
      }
      const overlayTailPadSec =
        maxVisibleOverlayEndSec > baseV1DurSec + 0.05
          ? maxVisibleOverlayEndSec - baseV1DurSec
          : 0;
      const finalTotalDur = Math.max(0.2, baseV1DurSec + overlayTailPadSec);
      const finalPhase: VideoExportPhase = transitionGraph.hasTransitions ? 'transitions' : 'muxing';
      pushJobEvent(
        job,
        finalPhase,
        transitionGraph.hasTransitions
          ? `Compositing transitions & mastering ${spec.shortLabel} (${getVideoEditorGpuEncoderLabel(spec.id, targetBackend)})`
          : `Concatenating ${clips.length} clips & mastering ${spec.shortLabel}`
      );

      const buildFinalPassArgs = async (backend: VideoEditorGpuBackend): Promise<string[]> => {
        // Software-decode pre-normalized intermediate `.mkv` segments uniformly in the multi-input
        // final pass (avoiding `-hwaccel auto` applying only to input 0 and mismatching input 1..N)
        // while keeping full GPU hardware encoding (`h264_nvenc` / `hevc_nvenc` / `h264_amf` / `h264_qsv`).
        const finalArgs: string[] = [
          '-y',
          '-hide_banner',
          '-loglevel',
          'error',
          '-threads',
          '0',
          '-filter_threads',
          '0',
          '-filter_complex_threads',
          '0',
          '-fflags',
          '+genpts',
        ];

        for (const p of segPaths) {
          finalArgs.push('-i', p);
        }
        let nextInputIdx = segPaths.length;
        const audioInputIdx = useReplacementAudio && audioFile?.path ? nextInputIdx++ : -1;
        if (useReplacementAudio && audioFile?.path) {
          finalArgs.push('-i', audioFile.path);
        }

        // Attach uploaded multi-video (V2, V3, V4+) AND picture (P1+, V2/V3 images) overlay inputs
        const hiddenTrackIds = new Set(
          manifest.visualTracks.filter((t) => !t.visible).map((t) => t.id.toLowerCase())
        );
        const resolvedOverlays: ResolvedExportOverlayClip[] = [];
        for (const ov of manifest.brollClips) {
          if (
            ov.sourceKind !== 'upload' ||
            hiddenTrackIds.has((ov.trackId ?? 'v2').toLowerCase())
          ) {
            continue;
          }
          if (ov.mediaKind === 'picture') {
            const imgIdx = typeof ov.imageFileIndex === 'number' ? ov.imageFileIndex : -1;
            const imgFile = imgIdx >= 0 ? overlayImageFiles[imgIdx] : undefined;
            if (!imgFile?.path || !fs.existsSync(imgFile.path)) continue;
            const loopDur = Math.max(0.25, ov.durationSec + 0.5);
            finalArgs.push('-loop', '1', '-t', loopDur.toFixed(3), '-i', imgFile.path);
            resolvedOverlays.push({ clip: ov, inputIndex: nextInputIdx++ });
            continue;
          }
          const ovSrc =
            resolvedSources[Math.min(ov.fileIndex, resolvedSources.length - 1)] ??
            resolvedSources[0];
          if (!ovSrc?.path) continue;
          finalArgs.push('-i', ovSrc.path);
          resolvedOverlays.push({ clip: ov, inputIndex: nextInputIdx++ });
        }

        const activeGraph = transitionGraph.hasTransitions ? transitionGraph : plainConcatGraph!;
        let filterComplex = activeGraph.filterComplex;
        let videoMap = activeGraph.videoOutLabel;
        let inlineAudioMap = activeGraph.audioOutLabel;

        // If staggered V2/V3/P1 overlays extend past V1, pad the V1 base canvas with black
        // (and pad inline A1 audio with silence) so multi-video staggered edits never clip early.
        if (overlayTailPadSec > 0.05) {
          filterComplex += `;${videoMap}tpad=stop_mode=add:stop_duration=${(overlayTailPadSec + 0.2).toFixed(3)}:color=black,trim=0:${finalTotalDur.toFixed(3)},setpts=PTS-STARTPTS[v_ext]`;
          videoMap = '[v_ext]';
          if (inlineAudioMap && spec.supportsAudio && !useReplacementAudio) {
            filterComplex += `;${inlineAudioMap}apad,atrim=0:${finalTotalDur.toFixed(3)},asetpts=PTS-STARTPTS[a_ext]`;
            inlineAudioMap = '[a_ext]';
          }
        }

        if (hasTimelineFxOrOverlays) {
          const fxGraph = buildFfmpegTimelineFxCompositeGraph({
            baseVideoLabel: videoMap,
            width: manifest.exportOptions.width,
            height: manifest.exportOptions.height,
            fps: targetFps,
            totalDurationSec: finalTotalDur,
            tracks: manifest.visualTracks,
            overlays: resolvedOverlays,
            gaussianBlurs: manifest.gaussianBlurs,
            colorWheels: manifest.colorWheels,
            toneCurves: manifest.toneCurves,
            chromaKey: manifest.chromaKey,
            frameMask: manifest.frameMask,
            stabilizeLens: manifest.stabilizeLens,
            cinemaFrameOverlay: manifest.cinemaFrameOverlay,
            titleClips: manifest.titleClips,
            titleOverlay: manifest.titleOverlay,
            captions: manifest.captions,
            captionsBurnIn: manifest.captionsBurnIn,
            fontFilePath: resolveSystemDrawtextFontPath(),
          });
          if (fxGraph.filterSteps.length > 0) {
            filterComplex += `;${fxGraph.filterSteps.join(';')}`;
            videoMap = fxGraph.outLabel;
          }
        }

        if (spec.id === 'gif-hq') {
          filterComplex += `;${videoMap}fps=${Math.min(24, targetFps)},split[gs0][gs1];[gs0]palettegen=max_colors=256:stats_mode=diff[gp];[gs1][gp]paletteuse=dither=floyd_steinberg[gout]`;
          videoMap = '[gout]';
        }

        let mappedAudioLabel: string | null = null;
        if (useReplacementAudio && audioFile?.path && audioInputIdx >= 0) {
          // Pad and trim Studio replacement audio to the exact video duration so shorter audio
          // NEVER truncates the exported video.
          filterComplex += `;[${audioInputIdx}:a:0]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,apad,atrim=0:${finalTotalDur.toFixed(3)},asetpts=PTS-STARTPTS[rep_aud]`;
          mappedAudioLabel = '[rep_aud]';
        } else if (inlineAudioMap && spec.supportsAudio) {
          mappedAudioLabel = inlineAudioMap;
        }

        finalArgs.push('-filter_complex', filterComplex, '-map', videoMap);

        if (mappedAudioLabel) {
          finalArgs.push('-map', mappedAudioLabel);
        } else {
          finalArgs.push('-an');
        }

        if (spec.id !== 'gif-hq' && spec.id !== 'webp-anim') {
          finalArgs.push('-r', String(targetFps), ...buildFfmpegCfrArgs(cfrFlag));
        }

        const codecArgs = buildFormatOutputCodecArgs(
          spec.id,
          manifest.exportOptions.bitrateMbps,
          targetFps,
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

        if (spec.extension === 'mp4' || spec.extension === 'mov') {
          finalArgs.push('-video_track_timescale', '90000');
        }

        finalArgs.push(outputPath);
        return finalArgs;
      };

      const runFinalPass = async (backend: VideoEditorGpuBackend) => {
        const encLabel = getVideoEditorGpuEncoderLabel(spec.id, backend);
        updateJobTelemetry(job, {
          phase: finalPhase,
          backend,
          encoderName: encLabel,
          activeSegmentLabel: transitionGraph.hasTransitions
            ? 'Transition Composite & Master Encode'
            : 'Final Master Encode & Mux',
          statusMessage: transitionGraph.hasTransitions
            ? `Compositing transitions & encoding master (${encLabel})...`
            : `Mastering final ${spec.shortLabel} (${encLabel})...`,
        });
        return runSpawnWithProgress(ffmpegBin, await buildFinalPassArgs(backend), {
          timeoutMs: exportTimeoutMs,
          activeProcs,
          isCancelled,
          onProgress: (sample) => {
            if (!job) return;
            const outSec = sample.outTimeSec ?? 0;
            const ratio = Math.max(0, Math.min(1, outSec / finalTotalDur));
            updateJobTelemetry(job, {
              phase: finalPhase,
              progressPct: Number((58 + ratio * 41).toFixed(1)),
              encodedDurationSec: Math.min(totalTimelineSec, totalTimelineSec * (0.55 + ratio * 0.45)),
              framesRendered: Math.min(
                totalFrames,
                sample.frame ?? Math.round(totalFrames * (0.55 + ratio * 0.45))
              ),
              currentFps: sample.fps !== null ? Number(sample.fps.toFixed(1)) : job.status.currentFps,
              speedX: sample.speedX !== null ? Number(sample.speedX.toFixed(2)) : job.status.speedX,
              bitrateKbps: sample.bitrateKbps ?? job.status.bitrateKbps,
              outputBytes: sample.totalSizeBytes ?? job.status.outputBytes,
            });
          },
        });
      };

      const verifyFinalOutput = async () => {
        if (spec.id === 'gif-hq' || spec.id === 'webp-anim') {
          return { ok: true as const };
        }
        const outMetrics = await probeStreamPacketMetrics(
          ffprobeBin,
          outputPath,
          targetFps,
          finalTotalDur
        );
        return evaluateExportedVideoIntegrity({
          expectedDurationSec: finalTotalDur,
          videoDurationSec: outMetrics.videoDurationSec,
          audioDurationSec: outMetrics.audioDurationSec,
          videoPacketCount: outMetrics.videoPacketCount,
          hasAudio: outMetrics.hasAudio,
          isReplacementAudio: useReplacementAudio,
        });
      };

      let finalRun = await runFinalPass(targetBackend);
      if (finalRun.cancelled || isCancelled()) throw new Error('Export cancelled.');
      let finalIntegrity = finalRun.code === 0 ? await verifyFinalOutput() : { ok: false, reason: '' };
      if ((finalRun.code !== 0 || !finalIntegrity.ok) && targetBackend !== 'cpu') {
        usedBackend = 'cpu';
        const fallbackNote =
          finalRun.code === 0 && !finalIntegrity.ok
            ? `Hardware master verification failed (${finalIntegrity.reason}); retrying with CPU (${getVideoEditorGpuEncoderLabel(spec.id, 'cpu')})`
            : `Hardware master encoder fallback → CPU (${getVideoEditorGpuEncoderLabel(spec.id, 'cpu')})`;
        pushJobEvent(job, finalPhase, fallbackNote);
        await fs.promises.unlink(outputPath).catch(() => undefined);
        finalRun = await runFinalPass('cpu');
        if (finalRun.cancelled || isCancelled()) throw new Error('Export cancelled.');
        finalIntegrity = finalRun.code === 0 ? await verifyFinalOutput() : { ok: false, reason: '' };
      }
      if (finalRun.cancelled || isCancelled()) throw new Error('Export cancelled.');
      if (finalRun.code !== 0) {
        throw new Error(
          `Final multi-format export failed (${spec.shortLabel}): ${finalRun.stderr.slice(-400) || finalRun.error?.message}`
        );
      }
      if (!finalIntegrity.ok) {
        throw new Error(
          `Export integrity check failed (${spec.shortLabel}): ${finalIntegrity.reason || 'Output video duration mismatch.'}`
        );
      }
    }

    // Multi-track Audio Mix Pass (lossless `-c:v copy` video mux combining A1 original/studio
    // + ALL A2/A3+ added/split audio clips + embedded audio from visible V2/V3+ overlay videos)
    if (spec.supportsAudio) {
      const sanitizedExtraClips = sanitizeExportableAudioClips(
        manifest.rawAudioClips,
        extraAudioFiles.length,
        64,
        resolvedSources.length
      );
      const audioMixMode = sanitizeAudioMixMode(manifest.exportOptions.audioMixMode);

      // Probe & collect embedded audio from visible uploaded V2/V3/V4+ overlay videos
      const hiddenVisualTrackIds = new Set(
        manifest.visualTracks.filter((t) => !t.visible).map((t) => t.id.toLowerCase())
      );
      const videoSourceAudioProbeCache = new Map<number, { hasAudio: boolean; durationSec: number }>();
      const getVideoSourceAudioInfo = async (srcIdx: number) => {
        if (videoSourceAudioProbeCache.has(srcIdx)) {
          return videoSourceAudioProbeCache.get(srcIdx)!;
        }
        const src = resolvedSources[srcIdx];
        if (!src?.path || !fs.existsSync(src.path)) {
          const empty = { hasAudio: false, durationSec: 0 };
          videoSourceAudioProbeCache.set(srcIdx, empty);
          return empty;
        }
        const p =
          srcIdx === 0
            ? primaryProbe
            : await probeMediaFile(ffprobeBin, src.path, src.originalname);
        const info = { hasAudio: p.hasAudio, durationSec: p.durationSec };
        videoSourceAudioProbeCache.set(srcIdx, info);
        return info;
      };

      const overlayVideoAudioClips: ExportableAudioLayerClip[] = [];
      for (const ov of manifest.brollClips) {
        if (
          ov.sourceKind !== 'upload' ||
          ov.mediaKind === 'picture' ||
          hiddenVisualTrackIds.has((ov.trackId ?? 'v2').toLowerCase())
        ) {
          continue;
        }
        const srcIdx = Math.min(Math.max(0, ov.fileIndex), resolvedSources.length - 1);
        const info = await getVideoSourceAudioInfo(srcIdx);
        if (!info.hasAudio) continue;
        overlayVideoAudioClips.push({
          id: `ov-aud-${ov.id}`,
          trackId: (ov.trackId ?? 'v2').toLowerCase(),
          audioFileIndex: -1,
          sourceVideoIndex: srcIdx,
          isOverlayVideoAudio: true,
          startSec: Math.max(0, ov.startSec),
          sourceOffsetSec: Math.max(0, ov.sourceOffsetSec ?? 0),
          durationSec: Math.max(0.2, ov.durationSec),
          sourceDurationSec: info.durationSec,
          volumePct: 100,
          fadeInSec: 0,
          fadeOutSec: 0,
          muted: false,
        });
      }

      const combinedExtraAudioClips: ExportableAudioLayerClip[] = [
        ...sanitizedExtraClips,
        ...overlayVideoAudioClips,
      ];

      const hasTrackMixAdjustments = manifest.audioTracks.some(
        (t) =>
          (t.kind === 'audio' || t.id.startsWith('a')) &&
          (t.muted || t.solo || (typeof t.volumePct === 'number' && Math.abs(t.volumePct - 100) > 0.5))
      );

      if (
        combinedExtraAudioClips.length > 0 ||
        audioMixMode === 'added-only' ||
        hasTrackMixAdjustments
      ) {
        const encodedProbe = await probeMediaFile(ffprobeBin, outputPath, `output.${spec.extension}`);
        const mixPlan = resolveAudioTrackMixPlan({
          audioClips: combinedExtraAudioClips,
          tracks: manifest.audioTracks,
          audioMixMode,
          hasOriginalAudio: encodedProbe.hasAudio,
        });

        // Probe every extraAudioFile once to verify audio presence & real duration
        const extraFileProbeCache = new Map<number, { hasAudio: boolean; durationSec: number }>();
        const getExtraAudioFileInfo = async (fileIdx: number) => {
          if (extraFileProbeCache.has(fileIdx)) return extraFileProbeCache.get(fileIdx)!;
          const f = extraAudioFiles[fileIdx];
          if (!f?.path || !fs.existsSync(f.path)) {
            const empty = { hasAudio: false, durationSec: 0 };
            extraFileProbeCache.set(fileIdx, empty);
            return empty;
          }
          const p = await probeMediaFile(ffprobeBin, f.path, f.originalname);
          const info = { hasAudio: p.hasAudio, durationSec: p.durationSec };
          extraFileProbeCache.set(fileIdx, info);
          return info;
        };

        // Attach a DEDICATED `-i <path>` input per audible clip so split/cut clips sharing
        // the same audio or video file NEVER collide or drop out in FFmpeg!
        const mixInputArgs: string[] = ['-y', '-i', outputPath];
        const extraInputIndexByClipIndex = new Map<number, number>();
        const verifiedAudibleClips = [];
        let nextInputIdx = 1;

        for (const clip of mixPlan.audibleExtraClips) {
          let clipPath: string | null = null;
          let sourceDur: number | undefined = clip.sourceDurationSec;

          if (clip.audioFileIndex >= 0 && extraAudioFiles[clip.audioFileIndex]?.path) {
            const info = await getExtraAudioFileInfo(clip.audioFileIndex);
            if (info.hasAudio) {
              clipPath = extraAudioFiles[clip.audioFileIndex].path;
              sourceDur = info.durationSec;
            }
          } else if (
            typeof clip.sourceVideoIndex === 'number' &&
            resolvedSources[clip.sourceVideoIndex]?.path
          ) {
            const info = await getVideoSourceAudioInfo(clip.sourceVideoIndex);
            if (info.hasAudio) {
              clipPath = resolvedSources[clip.sourceVideoIndex].path;
              sourceDur = info.durationSec;
            }
          }

          if (!clipPath || !fs.existsSync(clipPath)) continue;
          const verifiedIdx = verifiedAudibleClips.length;
          verifiedAudibleClips.push({
            ...clip,
            ...(sourceDur && sourceDur > 0.05 ? { sourceDurationSec: sourceDur } : {}),
          });
          mixInputArgs.push('-i', clipPath);
          extraInputIndexByClipIndex.set(verifiedIdx, nextInputIdx++);
        }

        const needsAudioMixPass =
          verifiedAudibleClips.length > 0 ||
          (encodedProbe.hasAudio &&
            (!mixPlan.includeOriginalAudio || Math.abs(mixPlan.originalTrackGain - 1) > 0.005));

        if (needsAudioMixPass) {
          if (isCancelled()) throw new Error('Export cancelled.');
          const addedTrackCount = verifiedAudibleClips.filter((c) => !c.isOverlayVideoAudio).length;
          const overlayAudioCount = verifiedAudibleClips.filter((c) => c.isOverlayVideoAudio).length;
          const partsLabel: string[] = [];
          if (mixPlan.includeOriginalAudio) partsLabel.push('A1 original');
          if (addedTrackCount > 0) {
            partsLabel.push(`${addedTrackCount} added audio clip${addedTrackCount === 1 ? '' : 's'}`);
          }
          if (overlayAudioCount > 0) {
            partsLabel.push(`${overlayAudioCount} overlay video audio`);
          }
          const mixLabel =
            partsLabel.length > 0
              ? `Mixing ${partsLabel.join(' + ')}...`
              : 'Applying timeline audio track mix...';
          updateJobTelemetry(job, {
            phase: 'muxing',
            progressPct: 95,
            activeSegmentLabel: 'Multi-Track Audio Mix',
            statusMessage: mixLabel,
          });
          pushJobEvent(job, 'muxing', mixLabel);

          const mixDurSec = Math.max(0.2, encodedProbe.durationSec || totalTimelineSec);
          const mixGraph = buildMultiTrackAudioMixFilterGraph({
            baseAudioStreamLabel: encodedProbe.hasAudio ? '[0:a:0]' : null,
            includeOriginalAudio: mixPlan.includeOriginalAudio,
            originalTrackGain: mixPlan.originalTrackGain,
            extraClips: verifiedAudibleClips,
            extraInputIndexByClipIndex,
            totalDurationSec: mixDurSec,
          });

          const mixedPath = path.join(workDir, `output-mixed.${spec.extension}`);
          const mixArgs: string[] = [...mixInputArgs];
          if (mixGraph.filterParts.length > 0 && mixGraph.audioOutLabel) {
            mixArgs.push(
              '-filter_complex',
              mixGraph.filterParts.join(';'),
              '-map',
              '0:v:0',
              '-map',
              mixGraph.audioOutLabel,
              '-c:v',
              'copy',
              ...buildFormatAudioCodecArgs(spec.id)
            );
          } else {
            mixArgs.push('-map', '0:v:0', '-c:v', 'copy', '-an');
          }
          if (spec.extension === 'mp4' || spec.extension === 'mov') {
            mixArgs.push('-movflags', '+faststart');
          }
          mixArgs.push(mixedPath);

          const mixRun = await runSpawnWithProgress(ffmpegBin, mixArgs, {
            timeoutMs: exportTimeoutMs,
            activeProcs,
            isCancelled,
          });
          if (mixRun.cancelled || isCancelled()) throw new Error('Export cancelled.');
          if (mixRun.code !== 0) {
            throw new Error(
              `Multi-track audio mix failed (${spec.shortLabel}): ${mixRun.stderr.slice(-400) || mixRun.error?.message}`
            );
          }
          await fs.promises.rename(mixedPath, outputPath);
        }
      }
    }

    const stat = await fs.promises.stat(outputPath);
    if (!stat || stat.size < 256) {
      throw new Error('Exported video file was empty.');
    }

    const encoderLabel = getVideoEditorGpuEncoderLabel(spec.id, usedBackend);
    return {
      outputPath,
      spec,
      clipsCount: clips.length,
      usedBackend,
      encoderLabel,
      sizeBytes: stat.size,
    };
  };

  /**
   * POST /api/video-editor/export/start
   * Launches a tracked background FFmpeg video export job with real-time ETA, FPS,
   * speed factor, live bitrate, output size, parallel slice breakdown, and cancel support.
   */
  app.post(
    '/api/video-editor/export/start',
    upload.fields([
      { name: 'video', maxCount: 128 },
      { name: 'videos', maxCount: 128 },
      { name: 'audio', maxCount: 1 },
      { name: 'extraAudio', maxCount: 64 },
      { name: 'overlayImages', maxCount: 64 },
    ]),
    async (req: Request, res: Response) => {
      pruneVideoExportJobs();
      const manifest = sanitizeManifest(req.body?.manifest);
      const { uploadedVideoFiles, audioFile, extraAudioFiles, overlayImageFiles, resolvedSources } =
        resolveRequestVideoSources(req, manifest);

      if (resolvedSources.length === 0) {
        for (const f of uploadedVideoFiles) {
          void fs.promises.unlink(f.path).catch(() => undefined);
        }
        if (audioFile?.path) void fs.promises.unlink(audioFile.path).catch(() => undefined);
        for (const f of extraAudioFiles) {
          void fs.promises.unlink(f.path).catch(() => undefined);
        }
        for (const f of overlayImageFiles) {
          void fs.promises.unlink(f.path).catch(() => undefined);
        }
        res.status(400).json({ error: 'No source video provided for Video Editor export.' });
        return;
      }

      const jobId = crypto.randomUUID();
      const workDir = path.join(os.tmpdir(), `trgvc-vedit-job-${jobId}`);
      const spec = getVideoEditorFormatSpec(manifest.exportOptions.formatId);
      const outputPath = path.join(workDir, `output.${spec.extension}`);
      const totalClips = Math.max(1, manifest.clips.length);
      const initialDurationSec = Math.max(
        1,
        manifest.clips.reduce((acc, c) => acc + Math.max(0.2, computeClipEffectiveDurationSec(c)), 0)
      );
      const targetFps = Math.max(1, manifest.exportOptions.fps || 30);
      const initialEst = estimatePreExportVideoRender({
        durationSec: initialDurationSec,
        width: manifest.exportOptions.width,
        height: manifest.exportOptions.height,
        fps: targetFps,
        bitrateMbps: manifest.exportOptions.bitrateMbps,
        backend: manifest.gpuAcceleration ? 'nvenc' : 'cpu',
        gpuUtilizationMode: manifest.gpuUtilizationMode,
        clipCount: totalClips,
        hasTransitions: manifest.clips.some(
          (c) =>
            (c.transitionInId && c.transitionInId !== 'tr-cut') ||
            (c.transitionOutId && c.transitionOutId !== 'tr-cut')
        ),
      });

      const jobRecord: VideoExportJobRecord = {
        jobId,
        workDir,
        outputPath,
        mimeType: spec.mimeType,
        filename: manifest.filename,
        formatId: spec.id,
        clipCount: totalClips,
        uploadedFiles: uploadedVideoFiles,
        audioFile,
        extraAudioFiles,
        overlayImageFiles,
        activeProcs: new Set(),
        cancelled: false,
        cleaned: false,
        startedAtMs: Date.now(),
        completedAtMs: null,
        lastAccessMs: Date.now(),
        status: {
          jobId,
          phase: 'preparing',
          statusMessage: 'Starting hardware video export job...',
          progressPct: 1,
          elapsedSec: 0,
          etaSec: initialEst.estimatedRenderSec,
          totalDurationSec: initialDurationSec,
          encodedDurationSec: 0,
          framesRendered: 0,
          totalFrames: initialEst.estimatedTotalFrames,
          currentFps: 0,
          speedX: 0,
          bitrateKbps: null,
          outputBytes: 0,
          estimatedTotalBytes: initialEst.estimatedOutputBytes,
          encoderName: getVideoEditorGpuEncoderLabel(spec.id, manifest.gpuAcceleration ? 'nvenc' : 'cpu'),
          backend: manifest.gpuAcceleration ? 'nvenc' : 'cpu',
          gpuUtilizationMode: manifest.gpuUtilizationMode,
          parallelWorkers: 1,
          activeSegmentLabel: 'Preparing sources',
          completedClips: 0,
          totalClips,
          slices: [],
          resolutionLabel: `${manifest.exportOptions.width}×${manifest.exportOptions.height}`,
          targetFps,
          formatLabel: spec.shortLabel,
          filename: manifest.filename,
          downloadUrl: null,
          error: null,
          events: [{ elapsedSec: 0, phase: 'preparing', message: 'Export job queued' }],
        },
      };

      activeVideoExportJobs.set(jobId, jobRecord);

      void executeVideoEditorRender({
        manifest,
        resolvedSources,
        audioFile,
        extraAudioFiles,
        overlayImageFiles,
        workDir,
        job: jobRecord,
      })
        .then((result) => {
          if (jobRecord.cancelled) {
            cleanupVideoExportJobFiles(jobRecord);
            return;
          }
          jobRecord.outputPath = result.outputPath;
          jobRecord.clipCount = result.clipsCount;
          jobRecord.completedAtMs = Date.now();
          jobRecord.lastAccessMs = Date.now();
          const finalElapsed = Math.max(0.1, (jobRecord.completedAtMs - jobRecord.startedAtMs) / 1000);
          const avgSpeedX = Number((jobRecord.status.totalDurationSec / finalElapsed).toFixed(2));
          const avgFps = Number((jobRecord.status.totalFrames / finalElapsed).toFixed(1));
          jobRecord.status = {
            ...jobRecord.status,
            phase: 'done',
            progressPct: 100,
            elapsedSec: finalElapsed,
            etaSec: 0,
            encodedDurationSec: jobRecord.status.totalDurationSec,
            framesRendered: jobRecord.status.totalFrames,
            currentFps: jobRecord.status.currentFps > 0 ? jobRecord.status.currentFps : avgFps,
            speedX: avgSpeedX > 0 ? avgSpeedX : jobRecord.status.speedX,
            outputBytes: result.sizeBytes,
            encoderName: result.encoderLabel,
            backend: result.usedBackend,
            completedClips: result.clipsCount,
            activeSegmentLabel: 'Export Complete',
            statusMessage: `Export complete · ${result.encoderLabel}`,
            downloadUrl: `/api/video-editor/export/${jobId}/download`,
            error: null,
          };
          pushJobEvent(
            jobRecord,
            'done',
            `Verified ${result.spec.shortLabel} master (${(result.sizeBytes / (1024 * 1024)).toFixed(1)} MB) in ${finalElapsed.toFixed(1)}s`
          );
          // Clean up uploaded source temp files early while retaining outputPath for download
          for (const f of jobRecord.uploadedFiles) {
            void fs.promises.unlink(f.path).catch(() => undefined);
          }
          jobRecord.uploadedFiles = [];
          if (jobRecord.audioFile?.path) {
            void fs.promises.unlink(jobRecord.audioFile.path).catch(() => undefined);
            jobRecord.audioFile = null;
          }
          for (const f of jobRecord.extraAudioFiles) {
            void fs.promises.unlink(f.path).catch(() => undefined);
          }
          jobRecord.extraAudioFiles = [];
          for (const f of jobRecord.overlayImageFiles) {
            void fs.promises.unlink(f.path).catch(() => undefined);
          }
          jobRecord.overlayImageFiles = [];
        })
        .catch((err) => {
          if (jobRecord.cancelled) {
            jobRecord.status.phase = 'cancelled';
            jobRecord.status.statusMessage = 'Export cancelled by user.';
            cleanupVideoExportJobFiles(jobRecord);
            return;
          }
          const message = err instanceof Error ? err.message : 'Video Editor export failed.';
          jobRecord.completedAtMs = Date.now();
          jobRecord.lastAccessMs = Date.now();
          jobRecord.status.phase = 'error';
          jobRecord.status.error = message;
          jobRecord.status.statusMessage = message;
          jobRecord.status.etaSec = null;
          pushJobEvent(jobRecord, 'error', message);
          cleanupVideoExportJobFiles(jobRecord);
        });

      res.status(202).json({
        jobId,
        status: jobRecord.status,
      });
    }
  );

  /**
   * GET /api/video-editor/export/:jobId/status
   * Returns live FFmpeg export progress, ETA, FPS, speed factor, output bytes, and events.
   */
  app.get('/api/video-editor/export/:jobId/status', (req: Request, res: Response) => {
    const jobId = String(req.params.jobId || '');
    if (!UUID_REGEX.test(jobId)) {
      res.status(400).json({ error: 'Invalid export job ID.' });
      return;
    }
    const job = activeVideoExportJobs.get(jobId);
    if (!job) {
      res.status(404).json({ error: 'Video export job not found or expired.' });
      return;
    }
    job.lastAccessMs = Date.now();
    if (
      job.status.phase !== 'done' &&
      job.status.phase !== 'error' &&
      job.status.phase !== 'cancelled'
    ) {
      job.status.elapsedSec = Math.max(0, (Date.now() - job.startedAtMs) / 1000);
    }
    res.setHeader('Cache-Control', 'no-store');
    res.json(job.status);
  });

  /**
   * POST /api/video-editor/export/:jobId/cancel
   * Immediately terminates all active FFmpeg processes for the export job and frees temp files.
   */
  app.post('/api/video-editor/export/:jobId/cancel', (req: Request, res: Response) => {
    const jobId = String(req.params.jobId || '');
    if (!UUID_REGEX.test(jobId)) {
      res.status(400).json({ error: 'Invalid export job ID.' });
      return;
    }
    const job = activeVideoExportJobs.get(jobId);
    if (!job) {
      res.json({ cancelled: true });
      return;
    }
    job.cancelled = true;
    job.lastAccessMs = Date.now();
    job.status.phase = 'cancelled';
    job.status.statusMessage = 'Export cancelled.';
    job.status.etaSec = null;
    pushJobEvent(job, 'cancelled', 'Export cancelled by user');
    cleanupVideoExportJobFiles(job);
    res.json({ cancelled: true });
  });

  /**
   * GET /api/video-editor/export/:jobId/download
   * Streams the finalized exported video directly from disk without buffering in browser RAM.
   */
  app.get('/api/video-editor/export/:jobId/download', async (req: Request, res: Response) => {
    const jobId = String(req.params.jobId || '');
    if (!UUID_REGEX.test(jobId)) {
      res.status(400).json({ error: 'Invalid export job ID.' });
      return;
    }
    const job = activeVideoExportJobs.get(jobId);
    if (!job || job.status.phase !== 'done' || !fs.existsSync(job.outputPath)) {
      res.status(404).json({ error: 'Exported video file is not ready or has expired.' });
      return;
    }
    try {
      job.lastAccessMs = Date.now();
      const stat = await fs.promises.stat(job.outputPath);
      const fileSize = stat.size;
      const parsedRange = parseHttpRangeHeader(req.headers.range, fileSize);
      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('Content-Type', job.mimeType);
      res.setHeader('Content-Disposition', `attachment; filename="${job.filename}"`);
      res.setHeader('X-Video-Editor-Format', job.formatId);
      res.setHeader('X-Video-Editor-Clips', String(job.clipCount));
      res.setHeader('X-Video-Encoder-Backend', job.status.backend);
      res.setHeader('X-Video-Encoder-Name', job.status.encoderName);

      if (parsedRange === 'invalid') {
        res.setHeader('Content-Range', `bytes */${fileSize}`);
        res.status(416).end();
        return;
      }

      if (parsedRange) {
        res.status(206);
        res.setHeader('Content-Range', `bytes ${parsedRange.start}-${parsedRange.end}/${fileSize}`);
        res.setHeader('Content-Length', String(parsedRange.chunkLength));
        const stream = fs.createReadStream(job.outputPath, {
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
      const stream = fs.createReadStream(job.outputPath, { highWaterMark: 256 * 1024 });
      stream.on('error', () => {
        if (!res.headersSent) res.status(500).end();
        else res.end();
      });
      stream.pipe(res);
    } catch {
      if (!res.headersSent) {
        res.status(500).json({ error: 'Failed to stream exported video file.' });
      }
    }
  });

  /**
   * POST /api/video-editor/export
   * Backwards-compatible synchronous multi-format export endpoint.
   */
  app.post(
    '/api/video-editor/export',
    upload.fields([
      { name: 'video', maxCount: 128 },
      { name: 'videos', maxCount: 128 },
      { name: 'audio', maxCount: 1 },
      { name: 'extraAudio', maxCount: 64 },
      { name: 'overlayImages', maxCount: 64 },
    ]),
    async (req: Request, res: Response) => {
      const manifest = sanitizeManifest(req.body?.manifest);
      const { uploadedVideoFiles, audioFile, extraAudioFiles, overlayImageFiles, resolvedSources } =
        resolveRequestVideoSources(req, manifest);

      if (resolvedSources.length === 0) {
        for (const f of uploadedVideoFiles) {
          void fs.promises.unlink(f.path).catch(() => undefined);
        }
        if (audioFile?.path) void fs.promises.unlink(audioFile.path).catch(() => undefined);
        for (const f of extraAudioFiles) {
          void fs.promises.unlink(f.path).catch(() => undefined);
        }
        for (const f of overlayImageFiles) {
          void fs.promises.unlink(f.path).catch(() => undefined);
        }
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
        for (const f of extraAudioFiles) {
          void fs.promises.unlink(f.path).catch(() => undefined);
        }
        for (const f of overlayImageFiles) {
          void fs.promises.unlink(f.path).catch(() => undefined);
        }
        void fs.promises.rm(workDir, { recursive: true, force: true }).catch(() => undefined);
      };

      try {
        const result = await executeVideoEditorRender({
          manifest,
          resolvedSources,
          audioFile,
          extraAudioFiles,
          overlayImageFiles,
          workDir,
          job: null,
        });

        res.setHeader('Content-Type', result.spec.mimeType);
        res.setHeader('Content-Length', String(result.sizeBytes));
        res.setHeader('Content-Disposition', `attachment; filename="${manifest.filename}"`);
        res.setHeader('X-Video-Editor-Format', result.spec.id);
        res.setHeader('X-Video-Editor-Clips', String(result.clipsCount));
        res.setHeader('X-Video-Encoder-Backend', result.usedBackend);
        res.setHeader('X-Video-Encoder-Name', result.encoderLabel);

        const stream = fs.createReadStream(result.outputPath);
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
