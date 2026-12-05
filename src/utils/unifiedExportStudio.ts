import type { ExportStreamMode } from '../types';
import {
  createVideoClip,
  DEFAULT_VIDEO_COLOR_GRADE,
  DEFAULT_VIDEO_EXPORT_OPTIONS,
  DEFAULT_VIDEO_TRANSFORM,
} from './videoEditorPro200';
import { DEFAULT_TIMELINE_TRACKS } from './videoTimelinePro';
import type { VideoEditorExportJob } from './videoEditorExportBridge';

export type ExportStudioTabId = 'visualizer' | 'video-sequence' | 'audio-master' | 'still-frame';

export type StillExportFormatId = 'png' | 'webp' | 'jpeg';

export interface StillExportFormatSpec {
  id: StillExportFormatId;
  label: string;
  shortLabel: string;
  extension: string;
  mimeType: string;
  description: string;
  supportsQuality: boolean;
}

export const STILL_EXPORT_FORMATS: readonly StillExportFormatSpec[] = [
  {
    id: 'png',
    label: 'PNG Lossless',
    shortLabel: 'PNG',
    extension: 'png',
    mimeType: 'image/png',
    description: 'Lossless 24-bit RGBA master for cover art, thumbnails, and print.',
    supportsQuality: false,
  },
  {
    id: 'webp',
    label: 'WebP Studio',
    shortLabel: 'WebP',
    extension: 'webp',
    mimeType: 'image/webp',
    description: 'Compact modern web delivery with crisp typography and gradients.',
    supportsQuality: true,
  },
  {
    id: 'jpeg',
    label: 'JPEG High',
    shortLabel: 'JPEG',
    extension: 'jpg',
    mimeType: 'image/jpeg',
    description: 'Universal social and streaming cover image with tunable compression.',
    supportsQuality: true,
  },
] as const;

export interface ExportStudioTabMeta {
  id: ExportStudioTabId;
  label: string;
  shortLabel: string;
  description: string;
}

export const EXPORT_STUDIO_TABS: readonly ExportStudioTabMeta[] = [
  {
    id: 'visualizer',
    label: 'Visualizer Video',
    shortLabel: 'Visualizer',
    description: 'Beat-reactive song visualizer video with optional audio track.',
  },
  {
    id: 'video-sequence',
    label: 'Video Export',
    shortLabel: 'Video',
    description: 'Multi-track NLE sequence or direct video file GPU transcode.',
  },
  {
    id: 'audio-master',
    label: 'Audio Master',
    shortLabel: 'Audio',
    description: 'Lossless WAV, FLAC, AIFF, or streaming MP3/AAC/Opus masters.',
  },
  {
    id: 'still-frame',
    label: 'Still / Cover',
    shortLabel: 'Still',
    description: 'High-resolution PNG, WebP, or JPEG cover art and frame grabs.',
  },
] as const;

export interface ResolveInitialExportTabInput {
  initialStreamMode?: ExportStreamMode;
  hasVideoExportJob: boolean;
  hasAudio: boolean;
  activeStudioMode?: 'home' | 'audio' | 'video' | 'photo' | 'ai' | string;
}

/**
 * Deterministically picks which tab of the unified Export Studio should open
 * based on how the user entered (Video Editor, Audio Studio, Visualizer, or File menu).
 */
export function resolveInitialExportStudioTab(
  input: ResolveInitialExportTabInput
): ExportStudioTabId {
  if (input.hasVideoExportJob) {
    return 'video-sequence';
  }
  if (input.initialStreamMode === 'audio-only') {
    return 'audio-master';
  }
  if (input.activeStudioMode === 'video') {
    return 'video-sequence';
  }
  if (input.activeStudioMode === 'audio') {
    return 'audio-master';
  }
  if (input.activeStudioMode === 'photo') {
    return 'still-frame';
  }
  if (!input.hasAudio) {
    return 'video-sequence';
  }
  return 'visualizer';
}

export interface DirectVideoFileInput {
  name: string;
  sizeBytes: number;
  durationSec: number;
  width: number;
  height: number;
  fps?: number;
  file?: File | null;
  serverMediaId?: string | null;
}

/**
 * Builds a ready-to-encode VideoEditorExportJob directly from one or more
 * locally selected video files inside the unified Export Studio.
 */
export function createDirectVideoFileExportJob(
  files: readonly DirectVideoFileInput[],
  studioAudioBlob: Blob | null = null,
  studioTrackTitle = ''
): VideoEditorExportJob {
  const safeFiles = files.length > 0 ? files : [];
  const first = safeFiles[0];
  const baseName = first
    ? first.name.replace(/\.[^/.]+$/, '').trim() || 'Direct Video'
    : 'Direct Video';

  const clips = safeFiles.map((item, idx) => {
    const dur = Math.max(0.5, Number.isFinite(item.durationSec) && item.durationSec > 0 ? item.durationSec : 10);
    return createVideoClip({
      id: `direct-clip-${idx + 1}`,
      name: item.name,
      sourceKind: 'upload',
      fileIndex: idx,
      durationSec: dur,
      colorIndex: idx,
    });
  });

  const assets = safeFiles.map((item, idx) => ({
    fileIndex: idx,
    name: item.name,
    sizeBytes: Math.max(0, Math.round(item.sizeBytes || 0)),
    durationSec: Math.max(0.5, Number.isFinite(item.durationSec) && item.durationSec > 0 ? item.durationSec : 10),
    width: Math.max(16, Math.round(item.width || 1920)),
    height: Math.max(16, Math.round(item.height || 1080)),
    fps: Math.max(1, Math.round(item.fps || 30)),
    codecLabel: 'Direct File',
    serverMediaId: item.serverMediaId ?? null,
    localFilePath: null,
    file: item.file ?? null,
  }));

  const targetWidth = first?.width && first.width > 0 ? first.width : DEFAULT_VIDEO_EXPORT_OPTIONS.width;
  const targetHeight = first?.height && first.height > 0 ? first.height : DEFAULT_VIDEO_EXPORT_OPTIONS.height;
  const targetFps: 24 | 25 | 30 | 50 | 60 =
    first?.fps && first.fps >= 55
      ? 60
      : first?.fps && first.fps >= 28
        ? 30
        : 24;

  return {
    id: `direct-video-job-${Date.now()}`,
    sequenceName: baseName,
    clips,
    assets,
    grade: { ...DEFAULT_VIDEO_COLOR_GRADE },
    transform: { ...DEFAULT_VIDEO_TRANSFORM },
    exportOptions: {
      ...DEFAULT_VIDEO_EXPORT_OPTIONS,
      width: targetWidth,
      height: targetHeight,
      fps: targetFps,
      replaceWithStudioAudio: false,
    },
    tracks: DEFAULT_TIMELINE_TRACKS.map((t) => ({ ...t })),
    brollClipsCount: 0,
    audioClipsCount: 0,
    studioAudioBlob,
    studioTrackTitle: studioTrackTitle || baseName,
  };
}

/**
 * Estimates exported still/cover image size in bytes based on pixel dimensions,
 * format compression profile, and quality setting (0.5..1.0).
 */
export function estimateStillFrameExportBytes(
  width: number,
  height: number,
  formatId: StillExportFormatId,
  quality = 0.92
): number {
  const safeW = Math.max(16, Math.round(width || 1920));
  const safeH = Math.max(16, Math.round(height || 1080));
  const pixels = safeW * safeH;
  const q = Math.max(0.5, Math.min(1, Number.isFinite(quality) ? quality : 0.92));

  if (formatId === 'png') {
    // Rich studio artwork/visualizer PNG typically compresses to ~1.45 bytes/pixel
    return Math.round(pixels * 1.45);
  }
  if (formatId === 'webp') {
    const bpp = 0.14 + (q - 0.5) * 0.42;
    return Math.round(pixels * bpp);
  }
  // JPEG
  const bpp = 0.22 + (q - 0.5) * 0.58;
  return Math.round(pixels * bpp);
}

export function getStillExportFormatSpec(id: StillExportFormatId): StillExportFormatSpec {
  return STILL_EXPORT_FORMATS.find((f) => f.id === id) ?? STILL_EXPORT_FORMATS[0];
}

export type ExportOrientationId = '16:9' | '9:16' | '1:1' | '4:5';

export interface ExportOrientationSpec {
  id: ExportOrientationId;
  label: string;
  shortLabel: string;
  ratioLabel: string;
  platformHint: string;
  kind: 'horizontal' | 'vertical' | 'square';
}

export const EXPORT_ORIENTATION_OPTIONS: readonly ExportOrientationSpec[] = [
  {
    id: '16:9',
    label: 'Horizontal',
    shortLabel: 'Horizontal 16:9',
    ratioLabel: '16:9',
    platformHint: 'YouTube · Cinema · Desktop',
    kind: 'horizontal',
  },
  {
    id: '9:16',
    label: 'Vertical',
    shortLabel: 'Vertical 9:16',
    ratioLabel: '9:16',
    platformHint: 'Reels · TikTok · Shorts',
    kind: 'vertical',
  },
  {
    id: '1:1',
    label: 'Square',
    shortLabel: 'Square 1:1',
    ratioLabel: '1:1',
    platformHint: 'Feed · Cover Art',
    kind: 'square',
  },
  {
    id: '4:5',
    label: 'Portrait',
    shortLabel: 'Portrait 4:5',
    ratioLabel: '4:5',
    platformHint: 'Instagram Portrait',
    kind: 'vertical',
  },
] as const;

export function resolveOrientedDimensions(
  orientation: ExportOrientationId,
  resolution: 'hd' | 'fhd' | '2k' | '4k'
): { width: number; height: number } {
  const shortEdgeByTier: Record<'hd' | 'fhd' | '2k' | '4k', number> = {
    hd: 720,
    fhd: 1080,
    '2k': 1440,
    '4k': 2160,
  };
  const shortEdge = shortEdgeByTier[resolution] ?? 1080;
  const roundEven = (n: number) => Math.max(256, Math.round(n / 2) * 2);

  if (orientation === '16:9') {
    return { width: roundEven((shortEdge * 16) / 9), height: shortEdge };
  }
  if (orientation === '9:16') {
    return { width: shortEdge, height: roundEven((shortEdge * 16) / 9) };
  }
  if (orientation === '4:5') {
    return { width: shortEdge, height: roundEven((shortEdge * 5) / 4) };
  }
  return { width: shortEdge, height: shortEdge };
}

export function inferOrientationFromDimensions(
  width: number,
  height: number,
  targetAspect?: string
): ExportOrientationId {
  if (
    targetAspect === '16:9' ||
    targetAspect === '9:16' ||
    targetAspect === '1:1' ||
    targetAspect === '4:5'
  ) {
    return targetAspect;
  }
  const safeW = Math.max(1, width || 1920);
  const safeH = Math.max(1, height || 1080);
  const ratio = safeW / safeH;
  if (ratio > 1.25) return '16:9';
  if (ratio < 0.7) return '9:16';
  if (ratio < 0.92) return '4:5';
  return '1:1';
}

