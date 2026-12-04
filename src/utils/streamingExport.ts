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
  segmentCount: number,
  gpuUtilizationMode: 'balanced' | 'max-gpu' = 'balanced',
  options?: { width?: number; height?: number }
): number {
  const safeSegments = Math.max(1, Math.floor(segmentCount));
  const turbo = gpuUtilizationMode === 'max-gpu';
  const pixels =
    typeof options?.width === 'number' &&
    typeof options?.height === 'number' &&
    Number.isFinite(options.width) &&
    Number.isFinite(options.height)
      ? Math.max(1, Math.round(options.width) * Math.round(options.height))
      : 0;
  const is4k = pixels >= 6_000_000;

  switch (backend) {
    case 'nvenc':
      // Modern NVIDIA RTX drivers (531+) support up to 8 concurrent NVENC sessions.
      // At 4K in Max GPU mode, running up to 4 parallel live NVENC pipes (with 16 surfaces &
      // 8 lookahead per pipe + automatic chunk-1 disk-spool self-healing if a driver caps lower)
      // feeds dual RTX NVENC engines simultaneously instead of spooling half the workers to disk.
      if (is4k) {
        return Math.min(safeSegments, turbo ? 4 : 2);
      }
      // At <= 2K, saturating up to 8 parallel pipes eliminates GPU encode idle time in Max GPU mode.
      return Math.min(safeSegments, turbo ? 8 : 4);
    case 'amf':
    case 'qsv':
    case 'videotoolbox':
    case 'vaapi':
      if (is4k) {
        return Math.min(safeSegments, turbo ? 2 : 1);
      }
      return Math.min(safeSegments, turbo ? 4 : 2);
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
  guardSensitivity?: 'aggressive' | 'standard' | 'relaxed';
  gpuUtilizationMode?: 'balanced' | 'max-gpu';
  cudaMjpegDecode?: boolean;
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
  const sensitivity = options.guardSensitivity ?? 'standard';
  const isMaxGpu = options.gpuUtilizationMode === 'max-gpu';
  const is4k = width * height >= 3840 * 2160 * 0.85;
  const targetBitrateBps =
    typeof options.videoBitrateBps === 'number' &&
    Number.isFinite(options.videoBitrateBps) &&
    options.videoBitrateBps > 0
      ? Math.round(options.videoBitrateBps)
      : resolveCbrTargetBitrateBps(width, height);

  // For GIF loops, encode intermediate MKV segments cleanly with H.264 and apply 2-pass palettegen on final concat.
  const segmentFormat: ExportVideoFormatId = videoFormat === 'gif-hq' ? 'mp4-h264' : videoFormat;
  const useCudaMjpegDecode = Boolean(
    options.cudaMjpegDecode &&
      options.gpuBackend === 'nvenc' &&
      segmentFormat !== 'webm-vp9' &&
      segmentFormat !== 'mov-prores'
  );

  const codecArgs = buildVideoCodecArgsForBackend(
    options.gpuBackend,
    width,
    height,
    fps,
    21,
    'veryfast',
    {
      skipScale: true,
      nvencPreset: options.nvencPreset ?? (isMaxGpu ? 'p4-hq' : 'p4'),
      videoFormat: segmentFormat,
      fromMjpeg: true,
      cudaMjpegDecode: useCudaMjpegDecode,
      videoBitrateBps: targetBitrateBps,
    }
  );

  // Strip MP4-specific `-tag:v hvc1` for intermediate Matroska (.mkv) segments;
  // `-tag:v hvc1` is applied cleanly during the final lossless MP4 concat mux.
  // In Max GPU Turbo mode (when sensitivity is not Aggressive):
  // - Single-session NVENC keeps full surfaces (32) & lookahead (16).
  // - Multi-session 4K NVENC caps surfaces (16) & lookahead (8) to halve per-pipe VRAM
  //   while keeping dual RTX NVENC engines fully saturated without mid-export VRAM OOM.
  const boundedNvencSurfaces =
    sensitivity === 'aggressive'
      ? '12'
      : isMaxGpu
        ? options.multiSession && is4k
          ? '16'
          : null
        : options.multiSession || is4k
          ? '16'
          : null;
  const boundedNvencLookahead =
    sensitivity === 'aggressive'
      ? '6'
      : isMaxGpu
        ? options.multiSession && is4k
          ? '8'
          : null
        : options.multiSession || is4k
          ? '8'
          : null;
  const boundedCpuThreads =
    sensitivity === 'aggressive'
      ? is4k
        ? '4'
        : '6'
      : !isMaxGpu && sensitivity === 'standard' && is4k
        ? '6'
        : null;

  const filteredOutArgs: string[] = [];
  for (let i = 0; i < codecArgs.outputArgs.length; i++) {
    const arg = codecArgs.outputArgs[i];
    if (arg === '-tag:v' && i + 1 < codecArgs.outputArgs.length) {
      i++;
      continue;
    }
    if (boundedNvencSurfaces && arg === '-surfaces' && i + 1 < codecArgs.outputArgs.length) {
      filteredOutArgs.push('-surfaces', boundedNvencSurfaces);
      i++;
      continue;
    }
    if (boundedNvencLookahead && arg === '-rc-lookahead' && i + 1 < codecArgs.outputArgs.length) {
      filteredOutArgs.push('-rc-lookahead', boundedNvencLookahead);
      i++;
      continue;
    }
    if (
      boundedCpuThreads &&
      arg === '-threads' &&
      i + 1 < codecArgs.outputArgs.length &&
      codecArgs.outputArgs[i + 1] === '0'
    ) {
      filteredOutArgs.push('-threads', boundedCpuThreads);
      i++;
      continue;
    }
    if (
      (sensitivity === 'aggressive' || (!isMaxGpu && sensitivity === 'standard' && is4k)) &&
      arg === '-x265-params' &&
      i + 1 < codecArgs.outputArgs.length
    ) {
      const existing = codecArgs.outputArgs[i + 1];
      const lookahead = sensitivity === 'aggressive' ? 8 : 12;
      const frameThreads = sensitivity === 'aggressive' ? 2 : 3;
      filteredOutArgs.push(
        '-x265-params',
        `${existing}:rc-lookahead=${lookahead}:frame-threads=${frameThreads}`
      );
      i++;
      continue;
    }
    filteredOutArgs.push(arg);
  }

  // Parallelize incoming MJPEG decode and BT.709 color-range conversion across all CPU cores
  // so hardware NVENC/AMF/QSV encoders are never starved waiting on single-threaded decode/swscale.
  const feederThreadArgs =
    sensitivity === 'aggressive'
      ? ['-threads', is4k ? '4' : '6', '-filter_threads', '2']
      : isMaxGpu
        ? ['-threads', '0', '-filter_threads', '0', '-filter_complex_threads', '0', '-thread_queue_size', '1024']
        : ['-threads', '0', '-filter_threads', '0', '-thread_queue_size', '512'];

  const muxQueueSize = isMaxGpu && sensitivity !== 'aggressive' ? '1024' : '256';

  return [
    '-y',
    '-hide_banner',
    '-loglevel',
    'error',
    ...codecArgs.preInputArgs,
    ...feederThreadArgs,
    '-probesize',
    '1000000',
    '-analyzeduration',
    '1000000',
    '-f',
    'image2pipe',
    '-vcodec',
    useCudaMjpegDecode ? 'mjpeg_cuvid' : 'mjpeg',
    '-framerate',
    String(fps),
    '-i',
    options.inputPath,
    '-an',
    ...filteredOutArgs,
    '-max_muxing_queue_size',
    muxQueueSize,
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
