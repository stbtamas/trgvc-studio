import type { ExportAudioQuality, ExportFps, ExportVideoFormatId } from '../types';
import { resolveCbrTargetBitrateBps } from './exportResolution';

export type GpuEncoderBackend = 'nvenc' | 'amf' | 'qsv' | 'videotoolbox' | 'vaapi' | 'cpu';

export interface ExportCapabilities {
  gpuAvailable: boolean;
  activeBackend: GpuEncoderBackend;
  encoder: string;
  label: string;
  detectedEncoders: string[];
  cudaMjpegDecode?: boolean;
  maxUploadMb: number;
  maxTranscribeMb: number;
}

export const EXPORT_FPS_OPTIONS: readonly ExportFps[] = [30, 60] as const;

export const EXPORT_MAX_UPLOAD_GB = 1024;
export const EXPORT_MAX_UPLOAD_MB = EXPORT_MAX_UPLOAD_GB * 1024; // 1,048,576 MB (1 TB)
export const EXPORT_MAX_UPLOAD_BYTES = EXPORT_MAX_UPLOAD_MB * 1024 * 1024; // 1 TB bytes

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
  sourceCodecName: string | null = null,
  options?: {
    videoFormat?: ExportVideoFormatId;
    hasAudioFilter?: boolean;
  }
): { args: string[]; modeLabel: AudioEncodeModeLabel } {
  const videoFormat = options?.videoFormat ?? 'mp4-hevc';
  const hasFilter = Boolean(options?.hasAudioFilter);

  if (videoFormat === 'webm-vp9') {
    return {
      args: ['-c:a', 'libopus', '-b:a', '256k'],
      modeLabel: 'aac-320',
    };
  }

  if (videoFormat === 'mov-studio' || videoFormat === 'mov-prores') {
    return {
      args: ['-c:a', 'pcm_s24le'],
      modeLabel: 'lossless-alac',
    };
  }

  if (videoFormat === 'mkv-hevc') {
    return {
      args: ['-c:a', 'flac'],
      modeLabel: 'lossless-alac',
    };
  }

  if (videoFormat === 'ts-mpeg') {
    return {
      args: ['-c:a', 'aac', '-b:a', '256k'],
      modeLabel: 'aac-320',
    };
  }

  if (videoFormat === 'gif-hq') {
    return {
      args: ['-an'],
      modeLabel: 'aac-320',
    };
  }

  const normalizedQuality = normalizeExportAudioQuality(audioQuality);
  if (normalizedQuality === 'aac-320') {
    return {
      args: ['-c:a', 'aac', '-b:a', '320k'],
      modeLabel: 'aac-320',
    };
  }

  const codec = (sourceCodecName ?? '').trim().toLowerCase();
  // FFmpeg forbids stream-copying audio when a Mastering -af filter graph is active
  if (!hasFilter && codec && MP4_STREAM_COPY_AUDIO_CODECS.has(codec)) {
    const args = ['-c:a', 'copy'];
    if (codec === 'flac' || codec === 'opus') {
      args.push('-strict', '-2');
    }
    return {
      args,
      modeLabel: 'stream-copy',
    };
  }

  // Uncompressed WAV/PCM/AIFF or mastered audio: encode bit-exact Apple Lossless (ALAC)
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
export type NvencPreset = 'p4-hq' | 'p4' | 'fast';

/**
 * Explicit BT.709 color tags prevent desktop/web players from misinterpreting
 * full-range sRGB canvas frames as darker BT.601 or crushed-black video.
 */
export const BT709_COLOR_METADATA_ARGS = [
  '-colorspace',
  'bt709',
  '-color_primaries',
  'bt709',
  '-color_trc',
  'bt709',
  '-color_range',
  'tv',
] as const;

export function buildVideoCodecArgsForBackend(
  backend: GpuEncoderBackend,
  width: number | undefined,
  height: number | undefined,
  fps: number,
  _crf: number,
  preset: 'ultrafast' | 'superfast' | 'veryfast' | 'faster' | 'fast' | 'medium',
  options?: {
    skipScale?: boolean;
    nvencPreset?: NvencPreset;
    videoFormat?: ExportVideoFormatId;
    fromMjpeg?: boolean;
    cudaMjpegDecode?: boolean;
    videoBitrateBps?: number;
  }
): { preInputArgs: string[]; outputArgs: string[] } {
  const videoFormat = options?.videoFormat ?? 'mp4-hevc';
  const hasDims = Boolean(width && height) && !options?.skipScale;
  const evenW = normalizeEvenDimension(width, 1920);
  const evenH = normalizeEvenDimension(height, 1080);

  // Strict Constant Bitrate (CBR) target identical for horizontal (16:9), vertical (9:16), and square (1:1):
  // HD: 15 Mbps | Full HD: 30 Mbps | 2K: 40 Mbps | 4K: 50 Mbps
  const targetBitrateBps =
    typeof options?.videoBitrateBps === 'number' &&
    Number.isFinite(options.videoBitrateBps) &&
    options.videoBitrateBps > 0
      ? Math.round(options.videoBitrateBps)
      : resolveCbrTargetBitrateBps(evenW, evenH);
  const kbps = Math.max(1000, Math.round(targetBitrateBps / 1000));
  const rateArg = `${kbps}k`;
  const cbrRateArgs = ['-b:v', rateArg, '-minrate', rateArg, '-maxrate', rateArg, '-bufsize', rateArg];

  // Convert full-range JPEG/sRGB canvas frames accurately to BT.709 TV range so blacks & glow stay identical to preview.
  // When skipScale is true (no pixel resize), fast_bilinear avoids expensive software resampling at 4K.
  const colorNormalizeScale = options?.fromMjpeg
    ? 'scale=in_range=full:out_range=tv:out_color_matrix=bt709:flags=fast_bilinear'
    : null;
  const scaleFilter = hasDims
    ? options?.fromMjpeg
      ? `scale=${evenW}:${evenH}:flags=lanczos:in_range=full:out_range=tv:out_color_matrix=bt709`
      : `scale=${evenW}:${evenH}:flags=lanczos`
    : colorNormalizeScale;

  if (videoFormat === 'webm-vp9') {
    const out = [
      '-c:v',
      'libvpx-vp9',
      ...cbrRateArgs,
      '-row-mt',
      '1',
      '-deadline',
      'realtime',
      '-cpu-used',
      '5',
      '-pix_fmt',
      'yuv420p',
      ...BT709_COLOR_METADATA_ARGS,
    ];
    if (scaleFilter) out.push('-vf', scaleFilter);
    out.push('-r', String(fps));
    return { preInputArgs: [], outputArgs: out };
  }

  if (videoFormat === 'mov-prores') {
    const out = [
      '-c:v',
      'prores_ks',
      '-profile:v',
      '2',
      '-vendor',
      'apl0',
      '-pix_fmt',
      'yuv422p10le',
      ...BT709_COLOR_METADATA_ARGS,
    ];
    if (scaleFilter) out.push('-vf', scaleFilter);
    out.push('-r', String(fps));
    return { preInputArgs: [], outputArgs: out };
  }

  if (videoFormat === 'gif-hq') {
    const gifFps = Math.min(24, fps);
    const gifBase = scaleFilter
      ? `${scaleFilter},fps=${gifFps}`
      : `fps=${gifFps}`;
    const out = [
      '-vf',
      `${gifBase},split[s0][s1];[s0]palettegen=max_colors=256:stats_mode=diff[p];[s1][p]paletteuse=dither=floyd_steinberg`,
      '-loop',
      '0',
    ];
    return { preInputArgs: [], outputArgs: out };
  }

  const useH264 =
    videoFormat === 'mp4-h264' ||
    videoFormat === 'mov-studio' ||
    videoFormat === 'ts-mpeg';

  switch (backend) {
    case 'nvenc': {
      // Avoid -hwaccel auto on raw MJPEG inputs: only enable explicit CUDA hardware MJPEG decode
      // when mjpeg_cuvid + scale_cuda have been verified via startup probe (zero CPU decode/swscale).
      const nvPreset = options?.nvencPreset ?? 'p4';
      const ffmpegPreset = nvPreset === 'fast' ? 'fast' : 'p4';
      const useCudaMjpeg = Boolean(options?.cudaMjpegDecode && options?.fromMjpeg);
      const cudaScaleFilter = hasDims
        ? `scale_cuda=${evenW}:${evenH}:format=nv12`
        : 'scale_cuda=format=nv12';
      const out = [
        '-c:v',
        useH264 ? 'h264_nvenc' : 'hevc_nvenc',
        '-preset',
        ffmpegPreset,
        ...(nvPreset === 'p4-hq'
          ? [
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
            ]
          : nvPreset === 'p4'
            ? ['-tune', 'hq']
            : []),
        '-rc',
        'cbr',
        ...cbrRateArgs,
        ...(useCudaMjpeg ? [] : ['-pix_fmt', 'yuv420p']),
        ...BT709_COLOR_METADATA_ARGS,
        ...(useH264 ? ['-profile:v', 'high'] : ['-tag:v', HEVC_EXPORT_SPEC.codecTag]),
      ];
      if (useCudaMjpeg) {
        out.push('-vf', cudaScaleFilter);
      } else if (scaleFilter) {
        out.push('-vf', scaleFilter);
      }
      out.push('-r', String(fps));
      return {
        preInputArgs: useCudaMjpeg ? ['-hwaccel', 'cuda', '-hwaccel_output_format', 'cuda'] : [],
        outputArgs: out,
      };
    }
    case 'amf': {
      const out = [
        '-c:v',
        useH264 ? 'h264_amf' : 'hevc_amf',
        '-quality',
        'quality',
        '-rc',
        'cbr',
        ...cbrRateArgs,
        '-pix_fmt',
        'yuv420p',
        ...BT709_COLOR_METADATA_ARGS,
        ...(useH264 ? [] : ['-tag:v', HEVC_EXPORT_SPEC.codecTag]),
      ];
      if (scaleFilter) out.push('-vf', scaleFilter);
      out.push('-r', String(fps));
      return { preInputArgs: [], outputArgs: out };
    }
    case 'qsv': {
      const out = [
        '-c:v',
        useH264 ? 'h264_qsv' : 'hevc_qsv',
        '-preset',
        'medium',
        ...cbrRateArgs,
        '-pix_fmt',
        'yuv420p',
        ...BT709_COLOR_METADATA_ARGS,
        ...(useH264 ? [] : ['-tag:v', HEVC_EXPORT_SPEC.codecTag]),
      ];
      if (scaleFilter) out.push('-vf', scaleFilter);
      out.push('-r', String(fps));
      return { preInputArgs: [], outputArgs: out };
    }
    case 'videotoolbox': {
      const out = [
        '-c:v',
        useH264 ? 'h264_videotoolbox' : 'hevc_videotoolbox',
        '-b:v',
        rateArg,
        '-maxrate',
        rateArg,
        '-bufsize',
        rateArg,
        '-pix_fmt',
        'yuv420p',
        ...BT709_COLOR_METADATA_ARGS,
        ...(useH264 ? [] : ['-tag:v', HEVC_EXPORT_SPEC.codecTag]),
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
          useH264 ? 'h264_vaapi' : 'hevc_vaapi',
          '-rc_mode',
          'CBR',
          '-b:v',
          rateArg,
          '-maxrate',
          rateArg,
          '-bufsize',
          rateArg,
          ...BT709_COLOR_METADATA_ARGS,
          ...(useH264 ? [] : ['-tag:v', HEVC_EXPORT_SPEC.codecTag]),
          '-r',
          String(fps),
        ],
      };
    }
    case 'cpu':
    default: {
      if (useH264) {
        const out = [
          '-c:v',
          'libx264',
          '-threads',
          '0',
          '-preset',
          preset,
          ...cbrRateArgs,
          '-x264-params',
          'nal-hrd=cbr',
          '-pix_fmt',
          'yuv420p',
          '-profile:v',
          'high',
          ...BT709_COLOR_METADATA_ARGS,
        ];
        if (scaleFilter) out.push('-vf', scaleFilter);
        out.push('-r', String(fps));
        return { preInputArgs: [], outputArgs: out };
      }

      const out = [
        '-c:v',
        'libx265',
        '-threads',
        '0',
        '-preset',
        preset,
        ...cbrRateArgs,
        '-pix_fmt',
        'yuv420p',
        ...BT709_COLOR_METADATA_ARGS,
        '-tag:v',
        HEVC_EXPORT_SPEC.codecTag,
        '-x265-params',
        `log-level=error:colorprim=bt709:transfer=bt709:colormatrix=bt709:vbv-maxrate=${kbps}:vbv-bufsize=${kbps}:strict-cbr=1`,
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
  videoBitrateBps?: number;
  preset?: 'ultrafast' | 'superfast' | 'veryfast' | 'faster' | 'fast' | 'medium';
  audioQuality?: ExportAudioQuality;
  sourceAudioCodec?: string | null;
  gpuBackend?: GpuEncoderBackend;
  nvencPreset?: NvencPreset;
  videoFormat?: ExportVideoFormatId;
  includeAudio?: boolean;
  audioFilter?: string | null;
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
  const videoFormat = options.videoFormat ?? 'mp4-hevc';
  const includeAudio = options.includeAudio !== false;

  const videoArgs = buildVideoCodecArgsForBackend(
    backend,
    options.width,
    options.height,
    fps,
    crf,
    preset,
    {
      nvencPreset: options.nvencPreset,
      videoFormat,
      videoBitrateBps: options.videoBitrateBps,
    }
  );
  const audioSpec = resolveMp4AudioEncodeArgs(
    options.audioQuality ?? 'original',
    options.sourceAudioCodec ?? null,
    { videoFormat, hasAudioFilter: Boolean(options.audioFilter) }
  );

  const args: string[] = [
    '-y',
    ...videoArgs.preInputArgs,
    '-i',
    options.inputPath,
    '-map',
    '0:v:0',
  ];

  if (includeAudio) {
    args.push('-map', '0:a?');
  }

  args.push(...videoArgs.outputArgs);

  const effectiveIncludeAudio = includeAudio && videoFormat !== 'gif-hq';
  if (effectiveIncludeAudio) {
    if (options.audioFilter) {
      args.push('-af', options.audioFilter);
    }
    args.push(...audioSpec.args);
  } else {
    args.push('-an');
  }

  if (videoFormat === 'ts-mpeg') {
    args.push('-f', 'mpegts');
  } else if (
    videoFormat === 'mp4-hevc' ||
    videoFormat === 'mp4-h264' ||
    videoFormat === 'mov-studio' ||
    videoFormat === 'mov-prores'
  ) {
    args.push('-movflags', '+faststart');
  }
  args.push(options.outputPath);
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
  videoBitrateBps?: number;
  preset?: 'ultrafast' | 'superfast' | 'veryfast' | 'faster' | 'fast' | 'medium';
  audioQuality?: ExportAudioQuality;
  sourceAudioCodec?: string | null;
  gpuBackend?: GpuEncoderBackend;
  skipScale?: boolean;
  normalizeColorRange?: boolean;
  nvencPreset?: NvencPreset;
  videoFormat?: ExportVideoFormatId;
  includeAudio?: boolean;
  audioFilter?: string | null;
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
  const videoFormat = options.videoFormat ?? 'mp4-hevc';
  const evenW = normalizeEvenDimension(options.width, 1920);
  const evenH = normalizeEvenDimension(options.height, 1080);

  const videoArgs = buildVideoCodecArgsForBackend(backend, evenW, evenH, fps, crf, preset, {
    skipScale: options.skipScale,
    nvencPreset: options.nvencPreset,
    videoFormat,
    fromMjpeg: options.normalizeColorRange ?? !options.skipScale,
    videoBitrateBps: options.videoBitrateBps,
  });

  const args: string[] = [
    '-y',
    ...videoArgs.preInputArgs,
    '-threads',
    '0',
    '-f',
    'mjpeg',
    '-framerate',
    String(fps),
    '-i',
    options.framesPath,
  ];

  const hasAudio = options.includeAudio !== false && Boolean(options.audioPath);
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
    args.push('-i', options.audioPath, '-map', '0:v:0', '-map', '1:a:0');
  } else {
    args.push('-map', '0:v:0');
  }

  args.push(...videoArgs.outputArgs);

  if (hasAudio && videoFormat !== 'gif-hq') {
    if (options.audioFilter) {
      args.push('-af', options.audioFilter);
    }
    const audioSpec = resolveMp4AudioEncodeArgs(
      options.audioQuality ?? 'original',
      options.sourceAudioCodec ?? null,
      { videoFormat, hasAudioFilter: Boolean(options.audioFilter) }
    );
    args.push(...audioSpec.args, '-shortest');
  } else {
    args.push('-an');
  }

  if (videoFormat === 'ts-mpeg') {
    args.push('-f', 'mpegts');
  } else if (
    videoFormat === 'mp4-hevc' ||
    videoFormat === 'mp4-h264' ||
    videoFormat === 'mov-studio' ||
    videoFormat === 'mov-prores'
  ) {
    args.push('-movflags', '+faststart');
  }
  args.push(options.outputPath);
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
  videoFormat?: ExportVideoFormatId;
  includeAudio?: boolean;
  audioFilter?: string | null;
  /**
   * Moves repeated in-band VPS/SPS/PPS parameter sets out of media samples into container
   * extradata (`hvcC`/`avcC`) so `hvc1`/`avc1` MP4s never stall hardware decoders at the
   * 2-second keyframe boundary or parallel worker segment boundaries.
   */
  stripInBandHeaders?: boolean;
}

/**
 * Remuxes a client GPU-encoded Annex-B elementary bitstream (H.265 or H.264) directly into
 * a faststart MP4/MOV without any video re-encoding (-c:v copy).
 *
 * Uses input `-r <fps>` with `-fflags +genpts` (instead of `-bsf:v setts` with hardcoded
 * 90 kHz ticks, which breaks by 13.3x on FFmpeg 6/7/8 where `setts` runs in the raw
 * demuxer's 1/1,200,000 timebase) and `extract_extradata=remove=1` so `hvc1` never carries
 * illegal in-band parameter sets at keyframe boundaries.
 */
export function buildBitstreamRemuxFfmpegArgs(options: BitstreamRemuxFfmpegOptions): string[] {
  const fps =
    typeof options.fps === 'number' && Number.isFinite(options.fps)
      ? Math.min(60, Math.max(15, Math.round(options.fps)))
      : HEVC_EXPORT_SPEC.fps;
  const inputFormat = options.codec === 'hevc' ? 'hevc' : 'h264';
  const videoFormat = options.videoFormat ?? 'mp4-hevc';
  const stripInBandHeaders = options.stripInBandHeaders !== false;
  const hasDuration =
    typeof options.clipDurationSec === 'number' &&
    Number.isFinite(options.clipDurationSec) &&
    options.clipDurationSec > 0;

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

  const hasAudio = options.includeAudio !== false && Boolean(options.audioPath);
  if (hasAudio && options.audioPath) {
    if (
      typeof options.clipStartSec === 'number' &&
      Number.isFinite(options.clipStartSec) &&
      options.clipStartSec > 0
    ) {
      args.push('-ss', options.clipStartSec.toFixed(3));
    }
    if (hasDuration && options.clipDurationSec) {
      args.push('-t', options.clipDurationSec.toFixed(3));
    }
    args.push('-i', options.audioPath, '-map', '0:v:0', '-map', '1:a:0');
  } else {
    args.push('-map', '0:v:0');
  }

  const isMkv = videoFormat === 'mkv-hevc';
  const isMpegTs = videoFormat === 'ts-mpeg';
  const isMp4Family = !isMkv && !isMpegTs;
  // MPEG-TS requires in-band Annex-B parameter sets on keyframes; never strip them for TS.
  const effectiveStripInBandHeaders = stripInBandHeaders && !isMpegTs;

  args.push('-c:v', 'copy');
  if (effectiveStripInBandHeaders) {
    args.push('-bsf:v', 'extract_extradata=remove=1');
  }
  if (isMp4Family) {
    args.push('-video_track_timescale', '90000');
  }
  args.push(...BT709_COLOR_METADATA_ARGS);
  if (options.codec === 'hevc' && isMp4Family) {
    // ISO/IEC 14496-15: `hvc1` forbids in-band VPS/SPS/PPS; `hev1` permits them if not stripped.
    args.push('-tag:v', effectiveStripInBandHeaders ? HEVC_EXPORT_SPEC.codecTag : 'hev1');
  }

  if (hasAudio) {
    if (options.audioFilter) {
      args.push('-af', options.audioFilter);
    }
    const audioSpec = resolveMp4AudioEncodeArgs(
      options.audioQuality ?? 'original',
      options.sourceAudioCodec ?? null,
      { videoFormat, hasAudioFilter: Boolean(options.audioFilter) }
    );
    args.push(...audioSpec.args);
    // Avoid -shortest on raw elementary streams when clipDurationSec is explicitly known:
    // FFmpeg 6/7/8 can prematurely truncate audio if video packet PTS is synthesized lazily.
    if (!hasDuration) {
      args.push('-shortest');
    }
  } else {
    args.push('-an');
  }

  if (isMpegTs) {
    args.push('-f', 'mpegts', options.outputPath);
  } else if (isMkv) {
    args.push(options.outputPath);
  } else {
    args.push('-movflags', '+faststart', options.outputPath);
  }
  return args;
}

/**
 * Step 1 of two-step safe bitstream fallback: wraps a raw Annex-B bitstream into a valid
 * standalone MP4 video container with explicit 90 kHz timescale and zero re-encoding.
 */
export function buildBitstreamVideoWrapArgs(options: {
  bitstreamPath: string;
  codec: BitstreamVideoCodec;
  outputPath: string;
  fps?: number;
  stripInBandHeaders?: boolean;
}): string[] {
  const fps =
    typeof options.fps === 'number' && Number.isFinite(options.fps)
      ? Math.min(60, Math.max(15, Math.round(options.fps)))
      : HEVC_EXPORT_SPEC.fps;
  const inputFormat = options.codec === 'hevc' ? 'hevc' : 'h264';
  const stripInBandHeaders = options.stripInBandHeaders !== false;
  const args = [
    '-y',
    '-fflags',
    '+genpts',
    '-r',
    String(fps),
    '-f',
    inputFormat,
    '-i',
    options.bitstreamPath,
    '-map',
    '0:v:0',
    '-c:v',
    'copy',
    ...(stripInBandHeaders ? ['-bsf:v', 'extract_extradata=remove=1'] : []),
    '-video_track_timescale',
    '90000',
    ...BT709_COLOR_METADATA_ARGS,
  ];
  if (options.codec === 'hevc') {
    args.push('-tag:v', stripInBandHeaders ? HEVC_EXPORT_SPEC.codecTag : 'hev1');
  }
  args.push('-an', options.outputPath);
  return args;
}

/**
 * Step 2 of two-step safe bitstream fallback: muxes an already containerized MP4 video
 * with the audio track using clean container timestamps and explicit audio mapping.
 */
export function buildContainerAudioMuxArgs(options: {
  videoContainerPath: string;
  codec: BitstreamVideoCodec;
  audioPath: string;
  outputPath: string;
  clipStartSec?: number;
  clipDurationSec?: number;
  audioQuality?: ExportAudioQuality;
  sourceAudioCodec?: string | null;
  videoFormat?: ExportVideoFormatId;
  audioFilter?: string | null;
  forceUniversalAac?: boolean;
  hevcTag?: 'hvc1' | 'hev1';
}): string[] {
  const videoFormat = options.videoFormat ?? 'mp4-hevc';
  const args: string[] = ['-y', '-i', options.videoContainerPath];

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

  args.push('-i', options.audioPath, '-map', '0:v:0', '-map', '1:a:0', '-c:v', 'copy');
  args.push(...BT709_COLOR_METADATA_ARGS);
  if (options.codec === 'hevc') {
    args.push('-tag:v', options.hevcTag ?? HEVC_EXPORT_SPEC.codecTag);
  }

  if (options.audioFilter) {
    args.push('-af', options.audioFilter);
  }
  if (options.forceUniversalAac) {
    args.push('-c:a', 'aac', '-b:a', '320k', '-ar', '48000', '-ac', '2');
  } else {
    const audioSpec = resolveMp4AudioEncodeArgs(
      options.audioQuality ?? 'original',
      options.sourceAudioCodec ?? null,
      { videoFormat, hasAudioFilter: Boolean(options.audioFilter) }
    );
    args.push(...audioSpec.args);
  }

  args.push('-movflags', '+faststart', options.outputPath);
  return args;
}

export interface ExportedMediaProbe {
  probeAvailable: boolean;
  hasVideo: boolean;
  videoDurationSec: number;
  videoFrames: number;
  hasAudio: boolean;
  audioCodec: string | null;
  audioDurationSec: number;
  audioFrames: number;
}

export interface ExportedMediaHealthResult {
  ok: boolean;
  videoOk: boolean;
  audioOk: boolean;
  reason: string | null;
}

/**
 * Strictly validates that an exported media file contains a complete video track
 * matching the expected clip duration & frame count (catching truncated 2-second freezes
 * or timestamp-scale mismatches) and a complete audio track when audio was requested.
 */
export function evaluateExportedMediaHealth(
  probe: ExportedMediaProbe,
  options: {
    clipDurationSec?: number;
    fps?: number;
    includeAudio: boolean;
  }
): ExportedMediaHealthResult {
  if (!probe.probeAvailable) {
    return { ok: true, videoOk: true, audioOk: true, reason: null };
  }
  if (!probe.hasVideo) {
    return { ok: false, videoOk: false, audioOk: !options.includeAudio || probe.hasAudio, reason: 'missing-video-stream' };
  }

  const clipDur =
    typeof options.clipDurationSec === 'number' &&
    Number.isFinite(options.clipDurationSec) &&
    options.clipDurationSec > 0
      ? options.clipDurationSec
      : 0;
  const fps =
    typeof options.fps === 'number' && Number.isFinite(options.fps) && options.fps > 0
      ? options.fps
      : HEVC_EXPORT_SPEC.fps;

  let videoOk = true;
  let videoReason: string | null = null;

  if (clipDur >= 1.5) {
    if (probe.videoDurationSec <= 0.1) {
      videoOk = false;
      videoReason = 'video-duration-empty';
    } else if (probe.videoDurationSec < clipDur * 0.9) {
      videoOk = false;
      videoReason = `video-duration-truncated (${probe.videoDurationSec.toFixed(2)}s < ${clipDur.toFixed(2)}s)`;
    } else if (probe.videoDurationSec > clipDur * 1.15 && probe.videoDurationSec - clipDur > 1.0) {
      videoOk = false;
      videoReason = `video-duration-stretched (${probe.videoDurationSec.toFixed(2)}s > ${clipDur.toFixed(2)}s)`;
    }

    const expectedFrames = Math.round(clipDur * fps);
    if (videoOk && probe.videoFrames > 0 && expectedFrames >= 15 && probe.videoFrames < expectedFrames * 0.9) {
      videoOk = false;
      videoReason = `video-frames-truncated (${probe.videoFrames} < ${expectedFrames})`;
    }
  }

  let audioOk = true;
  let audioReason: string | null = null;
  if (options.includeAudio) {
    if (!probe.hasAudio) {
      audioOk = false;
      audioReason = 'missing-audio-stream';
    } else if (probe.audioDurationSec <= 0.05 && probe.audioFrames <= 0) {
      audioOk = false;
      audioReason = 'empty-audio-stream';
    } else if (clipDur >= 2.0 && probe.audioDurationSec > 0 && probe.audioDurationSec < clipDur * 0.85) {
      audioOk = false;
      audioReason = `audio-duration-truncated (${probe.audioDurationSec.toFixed(2)}s < ${clipDur.toFixed(2)}s)`;
    }
  }

  return {
    ok: videoOk && audioOk,
    videoOk,
    audioOk,
    reason: videoReason ?? audioReason,
  };
}

export function formatExportFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  const gb = bytes / (1024 * 1024 * 1024);
  if (gb >= 1) {
    return `${gb.toFixed(gb >= 10 ? 1 : 2)} GB`;
  }
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) {
    return `${mb.toFixed(1)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}
