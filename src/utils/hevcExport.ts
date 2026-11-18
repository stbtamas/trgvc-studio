import type { ExportAudioQuality, ExportFps } from '../types';

export type GpuEncoderBackend = 'nvenc' | 'amf' | 'qsv' | 'videotoolbox' | 'vaapi' | 'cpu';

export interface ExportCapabilities {
  gpuAvailable: boolean;
  activeBackend: GpuEncoderBackend;
  encoder: string;
  label: string;
  detectedEncoders: string[];
  maxUploadMb: number;
  maxTranscribeMb: number;
}

export const EXPORT_FPS_OPTIONS: readonly ExportFps[] = [30, 60] as const;

export const DEFAULT_EXPORT_FPS: ExportFps = 30;
export const DEFAULT_EXPORT_AUDIO_QUALITY: ExportAudioQuality = 'original';

export const HEVC_EXPORT_SPEC = {
  extension: 'mp4',
  containerMimeType: 'video/mp4',
  videoCodec: 'hevc',
  codecTag: 'hvc1',
  audioCodec: 'original',
  fps: 30,
  displayLabel: '.mp4 · H.265 (HEVC)',
} as const;

export const CAPTURE_MIME_CANDIDATES = [
  'video/webm;codecs=vp9,opus',
  'video/webm;codecs=vp8,opus',
  'video/webm',
  'video/mp4',
] as const;

export function normalizeExportFps(value: unknown): ExportFps {
  const num = typeof value === 'number' ? value : Number(value);
  return num === 60 ? 60 : 30;
}

export function normalizeExportAudioQuality(value: unknown): ExportAudioQuality {
  return value === 'aac-320' ? 'aac-320' : 'original';
}

export function pickCaptureMimeType(
  isTypeSupported: (mimeType: string) => boolean
): string {
  for (const candidate of CAPTURE_MIME_CANDIDATES) {
    if (isTypeSupported(candidate)) {
      return candidate;
    }
  }
  return '';
}

export function buildMp4DownloadFilename(trackTitle: string): string {
  const safeSlug = (trackTitle || 'trgvc-clip')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return `${safeSlug || 'trgvc-clip'}.mp4`;
}

export function normalizeEvenDimension(value: unknown, fallback: number): number {
  const numeric = typeof value === 'number' ? value : Number(value);
  const base = Number.isFinite(numeric) && numeric > 0 ? numeric : fallback;
  const clamped = Math.min(4096, Math.max(64, Math.floor(base)));
  return clamped % 2 === 0 ? clamped : clamped - 1;
}

const MP4_STREAM_COPY_AUDIO_CODECS = new Set([
  'aac',
  'mp3',
  'alac',
  'flac',
  'opus',
]);

export type AudioEncodeModeLabel = 'stream-copy' | 'lossless-alac' | 'aac-320';

export function resolveMp4AudioEncodeArgs(
  audioQuality: ExportAudioQuality = 'original',
  sourceCodecName: string | null = null
): { args: string[]; modeLabel: AudioEncodeModeLabel } {
  const normalizedQuality = normalizeExportAudioQuality(audioQuality);
  if (normalizedQuality === 'aac-320') {
    return {
      args: ['-c:a', 'aac', '-b:a', '320k'],
      modeLabel: 'aac-320',
    };
  }

  const codec = (sourceCodecName ?? '').trim().toLowerCase();
  if (codec && MP4_STREAM_COPY_AUDIO_CODECS.has(codec)) {
    const args = ['-c:a', 'copy'];
    if (codec === 'flac' || codec === 'opus') {
      args.push('-strict', '-2');
    }
    return {
      args,
      modeLabel: 'stream-copy',
    };
  }

  // Uncompressed WAV/PCM/AIFF or non-MP4 audio: encode bit-exact Apple Lossless (ALAC)
  return {
    args: ['-c:a', 'alac'],
    modeLabel: 'lossless-alac',
  };
}

export function getEncoderNameForBackend(backend: GpuEncoderBackend): string {
  switch (backend) {
    case 'nvenc':
      return 'hevc_nvenc';
    case 'amf':
      return 'hevc_amf';
    case 'qsv':
      return 'hevc_qsv';
    case 'videotoolbox':
      return 'hevc_videotoolbox';
    case 'vaapi':
      return 'hevc_vaapi';
    case 'cpu':
    default:
      return 'libx265';
  }
}

export type BitstreamVideoCodec = 'hevc' | 'h264';
export type NvencPreset = 'p4' | 'fast';

function buildVideoCodecArgsForBackend(
  backend: GpuEncoderBackend,
  width: number | undefined,
  height: number | undefined,
  fps: number,
  crf: number,
  preset: 'ultrafast' | 'superfast' | 'veryfast' | 'faster' | 'fast' | 'medium',
  options?: { skipScale?: boolean; nvencPreset?: NvencPreset }
): { preInputArgs: string[]; outputArgs: string[] } {
  const hasDims = Boolean(width && height) && !options?.skipScale;
  const evenW = normalizeEvenDimension(width, 1920);
  const evenH = normalizeEvenDimension(height, 1080);
  const scaleFilter = hasDims ? `scale=${evenW}:${evenH}:flags=lanczos` : null;

  switch (backend) {
    case 'nvenc': {
      // Avoid -hwaccel auto on raw MJPEG inputs: NVDEC/CUVID MJPEG fails with software scale filters
      // on many Windows drivers and forces a silent fallback to CPU libx265.
      const nvPreset = options?.nvencPreset ?? 'p4';
      const out = [
        '-c:v',
        'hevc_nvenc',
        '-preset',
        nvPreset,
        ...(nvPreset === 'p4' ? ['-tune', 'hq'] : []),
        '-rc',
        'vbr',
        '-cq',
        String(crf),
        '-b:v',
        '0',
        '-pix_fmt',
        'yuv420p',
        '-tag:v',
        HEVC_EXPORT_SPEC.codecTag,
      ];
      if (scaleFilter) out.push('-vf', scaleFilter);
      out.push('-r', String(fps));
      return { preInputArgs: [], outputArgs: out };
    }
    case 'amf': {
      const out = [
        '-c:v',
        'hevc_amf',
        '-quality',
        'quality',
        '-rc',
        'cqp',
        '-qp_i',
        String(crf),
        '-qp_p',
        String(crf),
        '-pix_fmt',
        'yuv420p',
        '-tag:v',
        HEVC_EXPORT_SPEC.codecTag,
      ];
      if (scaleFilter) out.push('-vf', scaleFilter);
      out.push('-r', String(fps));
      return { preInputArgs: [], outputArgs: out };
    }
    case 'qsv': {
      const out = [
        '-c:v',
        'hevc_qsv',
        '-preset',
        'medium',
        '-global_quality',
        String(crf),
        '-pix_fmt',
        'yuv420p',
        '-tag:v',
        HEVC_EXPORT_SPEC.codecTag,
      ];
      if (scaleFilter) out.push('-vf', scaleFilter);
      out.push('-r', String(fps));
      return { preInputArgs: [], outputArgs: out };
    }
    case 'videotoolbox': {
      const out = [
        '-c:v',
        'hevc_videotoolbox',
        '-q:v',
        '68',
        '-pix_fmt',
        'yuv420p',
        '-tag:v',
        HEVC_EXPORT_SPEC.codecTag,
      ];
      if (scaleFilter) out.push('-vf', scaleFilter);
      out.push('-r', String(fps));
      return { preInputArgs: [], outputArgs: out };
    }
    case 'vaapi': {
      const vaapiFilter = scaleFilter
        ? `${scaleFilter},format=nv12,hwupload`
        : 'format=nv12,hwupload';
      return {
        preInputArgs: ['-vaapi_device', '/dev/dri/renderD128'],
        outputArgs: [
          '-vf',
          vaapiFilter,
          '-c:v',
          'hevc_vaapi',
          '-qp',
          String(crf),
          '-tag:v',
          HEVC_EXPORT_SPEC.codecTag,
          '-r',
          String(fps),
        ],
      };
    }
    case 'cpu':
    default: {
      const out = [
        '-c:v',
        'libx265',
        '-threads',
        '0',
        '-preset',
        preset,
        '-crf',
        String(crf),
        '-pix_fmt',
        'yuv420p',
        '-tag:v',
        HEVC_EXPORT_SPEC.codecTag,
        '-x265-params',
        'log-level=error',
      ];
      if (scaleFilter) out.push('-vf', scaleFilter);
      out.push('-r', String(fps));
      return { preInputArgs: [], outputArgs: out };
    }
  }
}

export interface HevcFfmpegOptions {
  inputPath: string;
  outputPath: string;
  width?: number;
  height?: number;
  fps?: number;
  crf?: number;
  preset?: 'ultrafast' | 'superfast' | 'veryfast' | 'faster' | 'fast' | 'medium';
  audioQuality?: ExportAudioQuality;
  sourceAudioCodec?: string | null;
  gpuBackend?: GpuEncoderBackend;
  nvencPreset?: NvencPreset;
}

export function buildHevcFfmpegArgs(options: HevcFfmpegOptions): string[] {
  const fps =
    typeof options.fps === 'number' && Number.isFinite(options.fps)
      ? Math.min(60, Math.max(15, Math.round(options.fps)))
      : HEVC_EXPORT_SPEC.fps;
  const crf =
    typeof options.crf === 'number' && Number.isFinite(options.crf)
      ? Math.min(34, Math.max(14, Math.round(options.crf)))
      : 22;
  const preset = options.preset ?? 'fast';
  const backend = options.gpuBackend ?? 'cpu';

  const videoArgs = buildVideoCodecArgsForBackend(
    backend,
    options.width,
    options.height,
    fps,
    crf,
    preset,
    { nvencPreset: options.nvencPreset }
  );
  const audioSpec = resolveMp4AudioEncodeArgs(
    options.audioQuality ?? 'original',
    options.sourceAudioCodec ?? null
  );

  return [
    '-y',
    ...videoArgs.preInputArgs,
    '-i',
    options.inputPath,
    '-map',
    '0:v:0',
    '-map',
    '0:a?',
    ...videoArgs.outputArgs,
    ...audioSpec.args,
    '-movflags',
    '+faststart',
    options.outputPath,
  ];
}

export interface HevcMjpegFfmpegOptions {
  framesPath: string;
  audioPath?: string | null;
  outputPath: string;
  width: number;
  height: number;
  fps?: number;
  clipStartSec?: number;
  clipDurationSec?: number;
  crf?: number;
  preset?: 'ultrafast' | 'superfast' | 'veryfast' | 'faster' | 'fast' | 'medium';
  audioQuality?: ExportAudioQuality;
  sourceAudioCodec?: string | null;
  gpuBackend?: GpuEncoderBackend;
  skipScale?: boolean;
  nvencPreset?: NvencPreset;
}

export function buildHevcMjpegFfmpegArgs(options: HevcMjpegFfmpegOptions): string[] {
  const fps =
    typeof options.fps === 'number' && Number.isFinite(options.fps)
      ? Math.min(60, Math.max(15, Math.round(options.fps)))
      : HEVC_EXPORT_SPEC.fps;
  const crf =
    typeof options.crf === 'number' && Number.isFinite(options.crf)
      ? Math.min(34, Math.max(14, Math.round(options.crf)))
      : 21;
  const preset = options.preset ?? 'veryfast';
  const backend = options.gpuBackend ?? 'cpu';
  const evenW = normalizeEvenDimension(options.width, 1920);
  const evenH = normalizeEvenDimension(options.height, 1080);

  const videoArgs = buildVideoCodecArgsForBackend(backend, evenW, evenH, fps, crf, preset, {
    skipScale: options.skipScale,
    nvencPreset: options.nvencPreset,
  });

  const args: string[] = [
    '-y',
    ...videoArgs.preInputArgs,
    '-f',
    'mjpeg',
    '-framerate',
    String(fps),
    '-i',
    options.framesPath,
  ];

  const hasAudio = Boolean(options.audioPath);
  if (hasAudio && options.audioPath) {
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
    args.push('-i', options.audioPath, '-map', '0:v:0', '-map', '1:a:0?');
  } else {
    args.push('-map', '0:v:0');
  }

  args.push(...videoArgs.outputArgs);

  if (hasAudio) {
    const audioSpec = resolveMp4AudioEncodeArgs(
      options.audioQuality ?? 'original',
      options.sourceAudioCodec ?? null
    );
    args.push(...audioSpec.args, '-shortest');
  }

  args.push('-movflags', '+faststart', options.outputPath);
  return args;
}

export interface BitstreamRemuxFfmpegOptions {
  bitstreamPath: string;
  codec: BitstreamVideoCodec;
  audioPath?: string | null;
  outputPath: string;
  fps?: number;
  clipStartSec?: number;
  clipDurationSec?: number;
  audioQuality?: ExportAudioQuality;
  sourceAudioCodec?: string | null;
}

/**
 * Remuxes a client GPU-encoded Annex-B elementary bitstream (H.265 or H.264) directly into
 * a faststart MP4 without any video re-encoding (-c:v copy).
 */
export function buildBitstreamRemuxFfmpegArgs(options: BitstreamRemuxFfmpegOptions): string[] {
  const fps =
    typeof options.fps === 'number' && Number.isFinite(options.fps)
      ? Math.min(60, Math.max(15, Math.round(options.fps)))
      : HEVC_EXPORT_SPEC.fps;
  const inputFormat = options.codec === 'hevc' ? 'hevc' : 'h264';

  const args: string[] = [
    '-y',
    '-fflags',
    '+genpts',
    '-r',
    String(fps),
    '-f',
    inputFormat,
    '-i',
    options.bitstreamPath,
  ];

  const hasAudio = Boolean(options.audioPath);
  if (hasAudio && options.audioPath) {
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
    args.push('-i', options.audioPath, '-map', '0:v:0', '-map', '1:a:0?');
  } else {
    args.push('-map', '0:v:0');
  }

  args.push('-c:v', 'copy');
  if (options.codec === 'hevc') {
    args.push('-tag:v', HEVC_EXPORT_SPEC.codecTag);
  }

  if (hasAudio) {
    const audioSpec = resolveMp4AudioEncodeArgs(
      options.audioQuality ?? 'original',
      options.sourceAudioCodec ?? null
    );
    args.push(...audioSpec.args, '-shortest');
  }

  args.push('-movflags', '+faststart', options.outputPath);
  return args;
}

export function formatExportFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) {
    return `${mb.toFixed(1)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}
