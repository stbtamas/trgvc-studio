import type {
  AudioMasterConfig,
  ExportAudioFormatId,
  ExportStreamMode,
  ExportVideoFormatId,
} from '../types';
import { buildFfmpegAudioMasterFilter, DEFAULT_AUDIO_MASTER } from './audioMaster';

export interface VideoFormatSpec {
  id: ExportVideoFormatId;
  label: string;
  shortLabel: string;
  extension: 'mp4' | 'webm' | 'mov' | 'mkv' | 'ts' | 'gif';
  mimeType: string;
  description: string;
  codecLabel: string;
  supportsWebCodecsCopy: boolean;
  /** Relative encoding speed factor compared to MP4 HEVC (higher = faster) */
  encodeSpeedFactor: number;
}

export interface AudioFormatSpec {
  id: ExportAudioFormatId;
  label: string;
  shortLabel: string;
  extension: 'wav' | 'flac' | 'mp3' | 'm4a' | 'ogg';
  mimeType: string;
  description: string;
  qualityLabel: string;
  /** Relative encoding speed factor for audio-only export (higher = faster) */
  speedMultiplier: number;
}

export const EXPORT_VIDEO_FORMATS: readonly VideoFormatSpec[] = [
  {
    id: 'mp4-hevc',
    label: 'MP4 · H.265 (HEVC)',
    shortLabel: 'MP4 HEVC',
    extension: 'mp4',
    mimeType: 'video/mp4',
    description: 'High-efficiency 4K/60fps standard with GPU NVENC & crisp dark-scene gradations.',
    codecLabel: 'H.265 / HEVC',
    supportsWebCodecsCopy: true,
    encodeSpeedFactor: 1.0,
  },
  {
    id: 'mp4-h264',
    label: 'MP4 · H.264 (AVC)',
    shortLabel: 'MP4 H.264',
    extension: 'mp4',
    mimeType: 'video/mp4',
    description: 'Maximum compatibility across social platforms, phones, and video editors.',
    codecLabel: 'H.264 / AVC',
    supportsWebCodecsCopy: true,
    encodeSpeedFactor: 1.35,
  },
  {
    id: 'webm-vp9',
    label: 'WebM · VP9',
    shortLabel: 'WebM VP9',
    extension: 'webm',
    mimeType: 'video/webm',
    description: 'Open web & YouTube streaming format with high visual fidelity.',
    codecLabel: 'VP9 + Opus',
    supportsWebCodecsCopy: false,
    encodeSpeedFactor: 0.55,
  },
  {
    id: 'mov-studio',
    label: 'MOV · Studio Master',
    shortLabel: 'MOV Studio',
    extension: 'mov',
    mimeType: 'video/quicktime',
    description: 'QuickTime container with high-bitrate H.264 + uncompressed PCM audio for NLEs.',
    codecLabel: 'MOV H.264 + PCM',
    supportsWebCodecsCopy: true,
    encodeSpeedFactor: 1.2,
  },
  {
    id: 'mov-prores',
    label: 'MOV · Apple ProRes 422',
    shortLabel: 'ProRes 422',
    extension: 'mov',
    mimeType: 'video/quicktime',
    description: '10-bit 4:2:2 intra-frame mezzanine master + 24-bit PCM for Premiere & Resolve.',
    codecLabel: 'ProRes 422 + PCM',
    supportsWebCodecsCopy: false,
    encodeSpeedFactor: 0.9,
  },
  {
    id: 'mkv-hevc',
    label: 'MKV · Matroska HEVC',
    shortLabel: 'MKV HEVC',
    extension: 'mkv',
    mimeType: 'video/x-matroska',
    description: 'Archival open Matroska container pairing H.265 video with lossless FLAC audio.',
    codecLabel: 'MKV H.265 + FLAC',
    supportsWebCodecsCopy: false,
    encodeSpeedFactor: 1.0,
  },
  {
    id: 'ts-mpeg',
    label: 'MPEG-TS · Broadcast',
    shortLabel: 'MPEG-TS',
    extension: 'ts',
    mimeType: 'video/mp2t',
    description: 'Packetized H.264 transport stream for IPTV, HLS live playout & broadcast decks.',
    codecLabel: 'TS H.264 + AAC',
    supportsWebCodecsCopy: false,
    encodeSpeedFactor: 1.25,
  },
  {
    id: 'gif-hq',
    label: 'GIF · Adaptive Loop',
    shortLabel: 'GIF Loop',
    extension: 'gif',
    mimeType: 'image/gif',
    description: '256-color adaptive palette animated GIF with Floyd-Steinberg dithering (silent).',
    codecLabel: 'GIF Palettegen',
    supportsWebCodecsCopy: false,
    encodeSpeedFactor: 0.7,
  },
];

export const EXPORT_AUDIO_FORMATS: readonly AudioFormatSpec[] = [
  {
    id: 'wav',
    label: 'WAV · 24-bit Master',
    shortLabel: 'WAV 24-bit',
    extension: 'wav',
    mimeType: 'audio/wav',
    description: 'Uncompressed studio master PCM with zero generational loss.',
    qualityLabel: 'Lossless 24-bit PCM',
    speedMultiplier: 1.4,
  },
  {
    id: 'flac',
    label: 'FLAC · Lossless',
    shortLabel: 'FLAC',
    extension: 'flac',
    mimeType: 'audio/flac',
    description: 'Bit-exact lossless compression (~50% smaller than WAV).',
    qualityLabel: 'Lossless Compressed',
    speedMultiplier: 1.15,
  },
  {
    id: 'mp3-320',
    label: 'MP3 · 320 kbps',
    shortLabel: 'MP3 320k',
    extension: 'mp3',
    mimeType: 'audio/mpeg',
    description: 'Highest-bitrate universal MP3 for DJs, streaming, and sharing.',
    qualityLabel: '320 kbps CBR',
    speedMultiplier: 1.0,
  },
  {
    id: 'm4a-aac',
    label: 'M4A · AAC 320 kbps',
    shortLabel: 'M4A AAC',
    extension: 'm4a',
    mimeType: 'audio/mp4',
    description: 'Modern Apple / streaming AAC container with crisp highs.',
    qualityLabel: '320 kbps AAC',
    speedMultiplier: 1.1,
  },
  {
    id: 'ogg',
    label: 'OGG · Vorbis HQ',
    shortLabel: 'OGG Vorbis',
    extension: 'ogg',
    mimeType: 'audio/ogg',
    description: 'Compact open-source format ideal for web apps & games.',
    qualityLabel: 'Vorbis Q8 (~256k)',
    speedMultiplier: 1.05,
  },
];

export function getVideoFormatSpec(id: unknown): VideoFormatSpec {
  return (
    EXPORT_VIDEO_FORMATS.find((f) => f.id === id) ?? EXPORT_VIDEO_FORMATS[0]
  );
}

export function getAudioFormatSpec(id: unknown): AudioFormatSpec {
  return (
    EXPORT_AUDIO_FORMATS.find((f) => f.id === id) ?? EXPORT_AUDIO_FORMATS[0]
  );
}

export function normalizeExportStreamMode(value: unknown): ExportStreamMode {
  if (value === 'video-only' || value === 'audio-only') return value;
  return 'both';
}

export function buildMediaExportFilename(
  trackTitle: string,
  extension: string,
  suffix?: string
): string {
  const safeSlug = (trackTitle || 'signal-export')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  const base = safeSlug || 'signal-export';
  const cleanExt = extension.replace(/^\./, '').toLowerCase() || 'mp4';
  return suffix ? `${base}-${suffix}.${cleanExt}` : `${base}.${cleanExt}`;
}

export interface AudioOnlyFfmpegOptions {
  audioPath: string;
  outputPath: string;
  format: ExportAudioFormatId;
  clipStartSec?: number;
  clipDurationSec?: number;
  audioMaster?: AudioMasterConfig;
}

export function buildAudioOnlyFfmpegArgs(options: AudioOnlyFfmpegOptions): string[] {
  const spec = getAudioFormatSpec(options.format);
  const args: string[] = ['-y'];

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

  args.push('-i', options.audioPath, '-vn');

  const afFilter = buildFfmpegAudioMasterFilter(
    options.audioMaster ?? DEFAULT_AUDIO_MASTER,
    options.clipDurationSec
  );
  if (afFilter) {
    args.push('-af', afFilter);
  }

  switch (spec.id) {
    case 'wav':
      args.push('-c:a', 'pcm_s24le');
      break;
    case 'flac':
      args.push('-c:a', 'flac', '-compression_level', '5');
      break;
    case 'mp3-320':
      args.push('-c:a', 'libmp3lame', '-b:a', '320k');
      break;
    case 'm4a-aac':
      args.push('-c:a', 'aac', '-b:a', '320k', '-movflags', '+faststart');
      break;
    case 'ogg':
      args.push('-c:a', 'libvorbis', '-q:a', '8');
      break;
  }

  args.push(options.outputPath);
  return args;
}
