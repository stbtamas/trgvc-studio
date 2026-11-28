import type { ExportAudioQuality, ExportFps, ExportVideoFormatId } from '../types';
import { getVideoFormatSpec } from './exportFormats';
import { resolveCbrTargetBitrateBps } from './exportResolution';
import {
  buildVideoCodecArgsForBackend,
  HEVC_EXPORT_SPEC,
  normalizeEvenDimension,
  normalizeExportAudioQuality,
  normalizeExportFps,
  resolveMp4AudioEncodeArgs,
  type GpuEncoderBackend,
  type NvencPreset,
} from './hevcExport';

export const STREAM_SESSION_ID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const MAX_ACTIVE_STREAM_SESSIONS = 4;
export const STREAM_SESSION_TTL_MS = 20 * 60 * 1000; // 20 minutes idle timeout
export const STREAM_MAX_CHUNK_BYTES = 128 * 1024 * 1024; // 128 MB max per single chunk POST

export function isValidStreamSessionId(raw: unknown): raw is string {
  return typeof raw === 'string' && STREAM_SESSION_ID_REGEX.test(raw);
}

/**
 * Number of frames buffered per worker before flushing a compact binary chunk
 * straight to the server's live NVENC / disk streaming endpoint.
 * Keeps browser & worker RAM under ~15–25 MB per worker even for long 4K 60fps exports.
 */
export function getStreamChunkFrameCount(
  width: number,
  height: number,
  mode: 'mjpeg' | 'webcodecs'
): number {
  if (mode === 'webcodecs') {
    return 45;
  }
  const pixels = Math.max(1, Math.round(width) * Math.round(height));
  if (pixels >= 6_000_000) {
    // 4K (~8.3 MP): 10 JPEG frames (~3–4 MB) flushes rapidly so worker heap & VRAM never spike
    return 10;
  }
  if (pixels >= 3_000_000) {
    // 2K / 1440p (~3.7 MP): 16 JPEG frames (~3–4 MB)
    return 16;
  }
  // 1080p / 720p: 24 JPEG frames (~3–4 MB)
  return 24;
}

/**
 * Recommends parallel GPU OffscreenCanvas worker count when live streaming is enabled.
 * Strictly capped by pixel tier so concurrent OffscreenCanvas + effect scratch textures
 * remain well inside 8 GB VRAM budgets (even when OBS / DWM share the GPU on Windows).
 */
export function getRecommendedStreamingWorkerCount(
  hardwareConcurrency?: number,
  width: number = 1920,
  height: number = 1080,
  mode: 'mjpeg' | 'webcodecs' = 'mjpeg'
): number {
  const cores =
    typeof hardwareConcurrency === 'number' && Number.isFinite(hardwareConcurrency)
      ? Math.max(2, Math.floor(hardwareConcurrency))
      : typeof navigator !== 'undefined' && typeof navigator.hardwareConcurrency === 'number'
        ? Math.max(2, Math.floor(navigator.hardwareConcurrency))
        : 4;

  const pixels = Math.max(1, Math.round(width) * Math.round(height));

  if (mode === 'webcodecs') {
    // WebCodecs binds directly to hardware VideoEncoder sessions + D3D11 VideoFrame textures.
    // Cap at 1 worker for 4K and 2 workers for <= 2K to prevent GPU process OOM / black screens.
    if (pixels >= 6_000_000) {
      return 1;
    }
    return Math.max(1, Math.min(2, Math.floor(cores / 4) || 1));
  }

  if (pixels >= 6_000_000) {
    // At 4K (~33 MB per RGBA surface), cap at 2 workers max so D3D11 / ANGLE stays rock-solid
    return Math.max(1, Math.min(2, Math.floor(cores / 4) || 1));
  }
  if (pixels >= 3_000_000) {
    // At 2K / 1440p, cap at 2 workers
    return Math.max(1, Math.min(2, Math.floor(cores / 3) || 1));
  }
  // At 1080p / 720p, up to 3 workers balances speed and VRAM headroom
  return Math.max(2, Math.min(3, Math.floor(cores / 2)));
}

/**
 * Determines how many concurrent server-side FFmpeg encoders should run live in parallel
 * while the browser is rendering frames.
 * - NVIDIA NVENC (driver 531+): up to 4 concurrent live sessions (with automatic self-healing
 *   disk-spool fallback on chunk #0 if an older driver enforces a lower session cap).
 * - AMF / QSV / VideoToolbox / VAAPI: up to 2 concurrent live sessions.
 * - CPU: 1 live encoder so multi-threaded libx265/libx264 doesn't thrash CPU cores.
 */
export function getMaxConcurrentLiveServerEncoders(
  backend: GpuEncoderBackend,
  segmentCount: number
): number {
  const safeSegments = Math.max(1, Math.floor(segmentCount));
  switch (backend) {
    case 'nvenc':
      return Math.min(safeSegments, 4);
    case 'amf':
    case 'qsv':
    case 'videotoolbox':
    case 'vaapi':
      return Math.min(safeSegments, 2);
    case 'cpu':
    default:
      return 1;
  }
}

export function escapeFfmpegConcatPath(filePath: string): string {
  // FFmpeg concat demuxer uses single-quoted paths with '\'' escaping for literal quotes
  return filePath.replace(/\\/g, '/').replace(/'/g, "'\\''");
}

export interface StreamSegmentEncodeOptions {
  inputPath: string; // 'pipe:0' for live stdin streaming, or path to spooled .mjpeg file
  outputPath: string; // path to intermediate .mkv segment
  width: number;
  height: number;
  fps: ExportFps;
  gpuBackend: GpuEncoderBackend;
  nvencPreset?: NvencPreset;
  videoFormat?: ExportVideoFormatId;
  videoBitrateBps?: number;
  multiSession?: boolean;
}

/**
 * Builds FFmpeg arguments to encode a single streamed MJPEG segment directly into a
 * frame-accurate Matroska (.mkv) video-only segment using hardware NVENC / GPU or CPU.
 * Later concatenated with `-c:v copy` (zero re-encoding) and muxed with mastered audio.
 */
export function buildStreamSegmentFfmpegArgs(options: StreamSegmentEncodeOptions): string[] {
  const width = normalizeEvenDimension(options.width, 1920);
  const height = normalizeEvenDimension(options.height, 1080);
  const fps = normalizeExportFps(options.fps);
  const videoFormat = options.videoFormat ?? 'mp4-hevc';
  const targetBitrateBps =
    typeof options.videoBitrateBps === 'number' &&
    Number.isFinite(options.videoBitrateBps) &&
    options.videoBitrateBps > 0
      ? Math.round(options.videoBitrateBps)
      : resolveCbrTargetBitrateBps(width, height);

  // For GIF loops, encode intermediate MKV segments cleanly with H.264 and apply 2-pass palettegen on final concat.
  const segmentFormat: ExportVideoFormatId = videoFormat === 'gif-hq' ? 'mp4-h264' : videoFormat;

  const codecArgs = buildVideoCodecArgsForBackend(
    options.gpuBackend,
    width,
    height,
    fps,
    21,
    'veryfast',
    {
      skipScale: true,
      nvencPreset: options.nvencPreset ?? 'p4',
      videoFormat: segmentFormat,
      fromMjpeg: true,
      videoBitrateBps: targetBitrateBps,
    }
  );

  // Strip MP4-specific `-tag:v hvc1` for intermediate Matroska (.mkv) segments;
  // `-tag:v hvc1` is applied cleanly during the final lossless MP4 concat mux.
  // Also trim NVENC lookahead/surface VRAM footprint when running multiple concurrent 4K sessions.
  const filteredOutArgs: string[] = [];
  for (let i = 0; i < codecArgs.outputArgs.length; i++) {
    const arg = codecArgs.outputArgs[i];
    if (arg === '-tag:v' && i + 1 < codecArgs.outputArgs.length) {
      i++;
      continue;
    }
    if (options.multiSession && arg === '-surfaces' && i + 1 < codecArgs.outputArgs.length) {
      filteredOutArgs.push('-surfaces', '16');
      i++;
      continue;
    }
    if (options.multiSession && arg === '-rc-lookahead' && i + 1 < codecArgs.outputArgs.length) {
      filteredOutArgs.push('-rc-lookahead', '8');
      i++;
      continue;
    }
    filteredOutArgs.push(arg);
  }

  return [
    '-y',
    '-hide_banner',
    '-loglevel',
    'error',
    ...codecArgs.preInputArgs,
    '-f',
    'image2pipe',
    '-vcodec',
    'mjpeg',
    '-framerate',
    String(fps),
    '-i',
    options.inputPath,
    '-an',
    ...filteredOutArgs,
    '-f',
    'matroska',
    options.outputPath,
  ];
}

export interface StreamConcatMuxOptions {
  concatListPath: string;
  audioPath: string | null;
  outputPath: string;
  clipStartSec?: number;
  clipDurationSec?: number;
  audioQuality?: ExportAudioQuality;
  sourceAudioCodec?: string | null;
  videoFormat?: ExportVideoFormatId;
  includeAudio?: boolean;
  audioFilter?: string | null;
}

/**
 * Losslessly concatenates encoded `.mkv` segments (`-c:v copy`, ~1–2s total even for 4K)
 * and muxes the original or mastered audio track into the final `.mp4` / `.mov` / `.webm`.
 */
export function buildStreamConcatMuxFfmpegArgs(options: StreamConcatMuxOptions): string[] {
  const videoFormat = options.videoFormat ?? 'mp4-hevc';
  const formatSpec = getVideoFormatSpec(videoFormat);
  const includeAudio = options.includeAudio !== false && Boolean(options.audioPath);
  const audioFilter = options.audioFilter?.trim() || null;

  const args: string[] = [
    '-y',
    '-hide_banner',
    '-loglevel',
    'error',
    '-f',
    'concat',
    '-safe',
    '0',
    '-i',
    options.concatListPath,
  ];

  if (includeAudio && options.audioPath) {
    if (
      typeof options.clipStartSec === 'number' &&
      Number.isFinite(options.clipStartSec) &&
      options.clipStartSec > 0
    ) {
      args.push('-ss', options.clipStartSec.toFixed(3));
    }
    if (
      typeof options.clipDurationSec === 'number' &&
      Number.isFinite(options.clipDurationSec) &&
      options.clipDurationSec > 0
    ) {
      args.push('-t', options.clipDurationSec.toFixed(3));
    }
    args.push('-i', options.audioPath);
  }

  const effectiveIncludeAudio = includeAudio && videoFormat !== 'gif-hq';

  args.push('-map', '0:v:0');
  if (effectiveIncludeAudio) {
    args.push('-map', '1:a:0?');
  } else {
    args.push('-an');
  }

  if (videoFormat === 'gif-hq') {
    args.push(
      '-vf',
      'fps=20,split[s0][s1];[s0]palettegen=max_colors=256:stats_mode=diff[p];[s1][p]paletteuse=dither=floyd_steinberg',
      '-loop',
      '0'
    );
  } else {
    args.push('-c:v', 'copy');
    if (videoFormat === 'mp4-hevc') {
      args.push('-tag:v', HEVC_EXPORT_SPEC.codecTag);
    }
    if (videoFormat === 'ts-mpeg') {
      args.push('-bsf:v', 'h264_mp4toannexb');
    }
  }

  if (effectiveIncludeAudio) {
    if (audioFilter) {
      args.push('-af', audioFilter);
    }
    const audioPlan = resolveMp4AudioEncodeArgs(
      normalizeExportAudioQuality(options.audioQuality),
      options.sourceAudioCodec ?? null,
      { videoFormat, hasAudioFilter: Boolean(audioFilter) }
    );
    args.push(...audioPlan.args);
    args.push('-shortest');
  }

  if (videoFormat === 'ts-mpeg') {
    args.push('-f', 'mpegts');
  } else if (formatSpec.extension === 'mp4' || formatSpec.extension === 'mov') {
    args.push('-movflags', '+faststart');
  }

  args.push(options.outputPath);
  return args;
}
