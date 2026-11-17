export const HEVC_EXPORT_SPEC = {
  extension: 'mp4',
  containerMimeType: 'video/mp4',
  videoCodec: 'hevc',
  codecTag: 'hvc1',
  audioCodec: 'aac',
  fps: 30,
  displayLabel: '.mp4 · H.265 (HEVC)',
} as const;

export const CAPTURE_MIME_CANDIDATES = [
  'video/webm;codecs=vp9,opus',
  'video/webm;codecs=vp8,opus',
  'video/webm',
  'video/mp4',
] as const;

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

export interface HevcFfmpegOptions {
  inputPath: string;
  outputPath: string;
  width?: number;
  height?: number;
  fps?: number;
  crf?: number;
  preset?: 'ultrafast' | 'superfast' | 'veryfast' | 'faster' | 'fast' | 'medium';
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

  const args: string[] = [
    '-y',
    '-i',
    options.inputPath,
    '-map',
    '0:v:0',
    '-map',
    '0:a?',
    '-c:v',
    'libx265',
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

  if (options.width && options.height) {
    const evenW = normalizeEvenDimension(options.width, 1920);
    const evenH = normalizeEvenDimension(options.height, 1080);
    args.push('-vf', `scale=${evenW}:${evenH}:flags=lanczos`);
  }

  args.push(
    '-r',
    String(fps),
    '-c:a',
    'aac',
    '-b:a',
    '192k',
    '-movflags',
    '+faststart',
    options.outputPath
  );

  return args;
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
  const evenW = normalizeEvenDimension(options.width, 1920);
  const evenH = normalizeEvenDimension(options.height, 1080);

  const args: string[] = [
    '-y',
    '-f',
    'mjpeg',
    '-framerate',
    String(fps),
    '-i',
    options.framesPath,
  ];

  const hasAudio = Boolean(options.audioPath);
  if (hasAudio && options.audioPath) {
    if (typeof options.clipStartSec === 'number' && Number.isFinite(options.clipStartSec) && options.clipStartSec > 0) {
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

  args.push(
    '-c:v',
    'libx265',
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
    '-vf',
    `scale=${evenW}:${evenH}:flags=lanczos`,
    '-r',
    String(fps)
  );

  if (hasAudio) {
    args.push('-c:a', 'aac', '-b:a', '192k', '-shortest');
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
