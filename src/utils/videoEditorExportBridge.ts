import {
  computeTimelineTotalDurationSec,
  VIDEO_TRANSITION_PRESETS,
} from './videoEditorPro200';
import type {
  VideoClipItem,
  VideoColorGradeSettings,
  VideoEditorExportOptions,
  VideoEditorFormatId,
  VideoTitleOverlaySettings,
  VideoTransformSettings,
} from './videoEditorPro200';
import type {
  AudioTrackClip,
  BrollOverlayClip,
  GaussianBlurClip,
  TimelineTrackState,
  TitleTrackClip,
} from './videoTimelinePro';
import type {
  CaptionVisualStyleId,
  VideoCaptionCue,
  VideoColorWheelsState,
} from './videoNleProSuite';
import { isColorWheelsModified } from './videoNleProSuite';
import type { VideoToneCurvesState } from './videoNleStudioPlus';
import type {
  VideoChromaKeySettings,
  VideoFrameMaskSettings,
} from './videoProTools';
import type {
  CinemaFrameOverlaySettings,
  StabilizeLensSettings,
} from './videoNleWave3';
import { STUDIO_VIDEO_TRANSITIONS } from './videoTransitionsEngine';
import type { ExportResolutionId, ExportVideoFormatId } from '../types';

export interface VideoEditorExportAudioAssetRef {
  id: string;
  name: string;
  file: File | null;
  previewUrl?: string;
  durationSec: number;
}

export interface VideoEditorExportPictureAssetRef {
  id: string;
  name: string;
  file: File | null;
  previewUrl?: string;
}

export interface VideoEditorExportAssetRef {
  fileIndex?: number;
  name: string;
  file: File | null;
  serverMediaId: string | null;
  localFilePath: string | null;
  sizeBytes: number;
  durationSec?: number;
  width: number;
  height: number;
  fps?: number;
  codecLabel: string;
}

export interface VideoEditorExportJob {
  id: string;
  sequenceName: string;
  clips: VideoClipItem[];
  assets: VideoEditorExportAssetRef[];
  grade: VideoColorGradeSettings;
  transform: VideoTransformSettings;
  exportOptions: VideoEditorExportOptions;
  tracks?: readonly TimelineTrackState[];
  brollClips?: BrollOverlayClip[];
  brollClipsCount?: number;
  pictureAssets?: VideoEditorExportPictureAssetRef[];
  gaussianBlurs?: GaussianBlurClip[];
  colorWheels?: VideoColorWheelsState;
  toneCurves?: VideoToneCurvesState;
  chromaKey?: VideoChromaKeySettings;
  frameMask?: VideoFrameMaskSettings;
  stabilizeLens?: StabilizeLensSettings;
  cinemaFrameOverlay?: CinemaFrameOverlaySettings;
  titleClips?: TitleTrackClip[];
  titleOverlay?: VideoTitleOverlaySettings;
  captions?: VideoCaptionCue[];
  captionStyle?: CaptionVisualStyleId;
  captionsBurnIn?: boolean;
  audioClips?: AudioTrackClip[];
  audioAssets?: VideoEditorExportAudioAssetRef[];
  audioClipsCount?: number;
  studioAudioBlob: Blob | null;
  studioTrackTitle?: string;
  totalDurationSec?: number;
  trackCount?: number;
  videoTrackCount?: number;
  pictureTrackCount?: number;
  audioTrackCount?: number;
  transitionCount?: number;
  transitionNames?: string[];
  captureDemoBlob?: () => Promise<Blob>;
}

export interface VideoSequenceExportSummary {
  sequenceName: string;
  clipCount: number;
  addedAudioClipCount: number;
  activeOverlayCount: number;
  activeFxCount: number;
  transitionCount: number;
  transitionNames: string[];
  trackCount: number;
  videoTrackCount: number;
  pictureTrackCount: number;
  audioTrackCount: number;
  trackSummary: string;
  totalDurationSec: number;
  sourceSizeBytes: number;
  zeroCopySourceCount: number;
  hasZeroCopySources: boolean;
}

function isToneCurvesActive(tc?: VideoToneCurvesState): boolean {
  if (!tc) return false;
  const check = (p: { blacks: number; mids: number; whites: number }) =>
    Math.abs(p.blacks) > 0.5 || Math.abs(p.mids) > 0.5 || Math.abs(p.whites) > 0.5;
  return (
    check(tc.rgb) ||
    check(tc.red) ||
    check(tc.green) ||
    check(tc.blue) ||
    Math.abs(tc.skinWarmth) > 0.5 ||
    Math.abs(tc.shadowTint) > 0.5 ||
    Math.abs(tc.clarity) > 0.5
  );
}

export function summarizeVideoSequenceForExportModal(
  job: VideoEditorExportJob
): VideoSequenceExportSummary {
  const sourceSizeBytes = job.assets.reduce((sum, a) => sum + Math.max(0, a.sizeBytes || 0), 0);
  const zeroCopySourceCount = job.assets.filter((a) => Boolean(a.serverMediaId || a.localFilePath)).length;
  const hasZeroCopySources = zeroCopySourceCount > 0;

  const tracks = job.tracks ?? [];
  const videoTrackCount =
    job.videoTrackCount ??
    (tracks.length > 0 ? tracks.filter((t) => t.kind === 'video').length : 1);
  const pictureTrackCount =
    job.pictureTrackCount ??
    (tracks.length > 0 ? tracks.filter((t) => t.kind === 'picture').length : 0);
  const audioTrackCount =
    job.audioTrackCount ??
    (tracks.length > 0 ? tracks.filter((t) => t.kind === 'audio').length : 1);
  const trackCount =
    job.trackCount ??
    (tracks.length > 0 ? tracks.length : Math.max(1, videoTrackCount + pictureTrackCount + audioTrackCount));

  const computedTransitionNames: string[] = [];
  const pushTrName = (trId: string | undefined, suffix?: string) => {
    if (!trId || trId === 'tr-cut' || trId === 'tr-none') return;
    const studioTr = STUDIO_VIDEO_TRANSITIONS.find((t) => t.id === trId);
    const preset = VIDEO_TRANSITION_PRESETS.find((p) => p.id === trId);
    const base = studioTr?.name ?? preset?.name ?? trId;
    computedTransitionNames.push(suffix ? `${base} (${suffix})` : base);
  };
  if (job.clips.length > 0) {
    pushTrName(job.clips[0].transitionInId, 'Intro');
  }
  for (let i = 1; i < job.clips.length; i++) {
    const inId = job.clips[i].transitionInId;
    if (inId && inId !== 'tr-cut' && inId !== 'tr-none') {
      pushTrName(inId);
    } else {
      pushTrName(job.clips[i - 1].transitionOutId);
    }
  }
  if (job.clips.length > 0) {
    pushTrName(job.clips[job.clips.length - 1].transitionOutId, 'Outro');
  }
  const transitionNames = job.transitionNames ?? computedTransitionNames;
  const transitionCount = job.transitionCount ?? transitionNames.length;
  const hiddenTrackIds = new Set(tracks.filter((t) => t.visible === false).map((t) => t.id.toLowerCase()));
  let maxVisibleOverlayEndSec = 0;
  for (const ov of job.brollClips ?? []) {
    if (hiddenTrackIds.has((ov.trackId ?? 'v2').toLowerCase())) continue;
    maxVisibleOverlayEndSec = Math.max(
      maxVisibleOverlayEndSec,
      Math.max(0, ov.startSec || 0) + Math.max(0.2, ov.durationSec || 0)
    );
  }
  const totalDurationSec = Math.max(
    0.5,
    job.totalDurationSec ?? Math.max(computeTimelineTotalDurationSec(job.clips), maxVisibleOverlayEndSec)
  );

  const parts: string[] = [];
  if (videoTrackCount > 0) parts.push(`${videoTrackCount}V`);
  if (pictureTrackCount > 0) parts.push(`${pictureTrackCount}P`);
  if (audioTrackCount > 0) parts.push(`${audioTrackCount}A`);

  const activeOverlayCount = job.brollClips?.length ?? job.brollClipsCount ?? 0;
  const enabledGaussCount = (job.gaussianBlurs ?? []).filter(
    (g) => g.enabled && g.blurriness > 0.25
  ).length;
  const clipVfxCount = job.clips.reduce((acc, c) => {
    const stacked = Array.isArray(c.vfxIds) ? c.vfxIds.filter((id) => id && id !== 'vfx-none').length : 0;
    if (stacked > 0) return acc + stacked;
    return acc + (c.vfxId && c.vfxId !== 'vfx-none' ? 1 : 0);
  }, 0);
  const wheelFxCount = job.colorWheels && isColorWheelsModified(job.colorWheels) ? 1 : 0;
  const curvesFxCount = isToneCurvesActive(job.toneCurves) ? 1 : 0;
  const chromaFxCount = job.chromaKey?.enabled ? 1 : 0;
  const maskFxCount =
    job.frameMask && (job.frameMask.shape !== 'none' || job.frameMask.opacityPct < 99.5) ? 1 : 0;
  const stabFxCount =
    job.stabilizeLens && Math.abs(job.stabilizeLens.horizonTiltDeg) > 0.1 ? 1 : 0;
  const matteFxCount =
    job.cinemaFrameOverlay &&
    (job.cinemaFrameOverlay.matteRatio !== 'none' ||
      (job.cinemaFrameOverlay.watermarkEnabled && job.cinemaFrameOverlay.watermarkText.trim().length > 0))
      ? 1
      : 0;
  const titleFxCount =
    (job.titleClips ?? []).filter((t) => !t.hidden && (t.headline.trim() || t.subtitle.trim())).length +
    (job.titleOverlay?.enabled && (job.titleOverlay.headline.trim() || job.titleOverlay.subtitle.trim()) ? 1 : 0);
  const captionFxCount =
    job.captionsBurnIn && (job.captions ?? []).some((c) => c.text.trim().length > 0) ? 1 : 0;

  const activeFxCount =
    enabledGaussCount +
    clipVfxCount +
    wheelFxCount +
    curvesFxCount +
    chromaFxCount +
    maskFxCount +
    stabFxCount +
    matteFxCount +
    titleFxCount +
    captionFxCount;

  return {
    sequenceName: job.sequenceName || job.studioTrackTitle || 'Sequence 01',
    clipCount: job.clips.length,
    addedAudioClipCount: job.audioClips?.length ?? job.audioClipsCount ?? 0,
    activeOverlayCount,
    activeFxCount,
    transitionCount,
    transitionNames,
    trackCount,
    videoTrackCount,
    pictureTrackCount,
    audioTrackCount,
    trackSummary: parts.join(' · ') || `${trackCount} Tracks`,
    totalDurationSec,
    sourceSizeBytes,
    zeroCopySourceCount,
    hasZeroCopySources,
  };
}

export function mapExportModalFormatToVideoEditorFormat(
  formatId: ExportVideoFormatId
): VideoEditorFormatId {
  switch (formatId) {
    case 'mp4-hevc':
      return 'mp4-hevc';
    case 'mp4-h264':
      return 'mp4-h264';
    case 'mov-studio':
      return 'mov-studio';
    case 'mov-prores':
      return 'mov-prores';
    case 'mkv-hevc':
      return 'mkv-hevc';
    case 'webm-vp9':
      return 'webm-vp9';
    case 'ts-mpeg':
      return 'ts-mpeg';
    case 'gif-hq':
      return 'gif-hq';
    default:
      return 'mp4-hevc';
  }
}

export function mapVideoEditorDimensionsToResolutionId(
  width: number,
  height: number
): ExportResolutionId {
  const maxDim = Math.max(width, height);
  if (maxDim >= 3200) return '4k';
  if (maxDim >= 2200) return '2k';
  if (maxDim >= 1600) return 'fhd';
  return 'hd';
}

export function resolveVideoEditorDimensionsForTier(
  tier: ExportResolutionId,
  targetAspect: VideoTransformSettings['targetAspect']
): { width: number; height: number; bitrateMbps: number } {
  const longEdge =
    tier === '4k' ? 3840 : tier === '2k' ? 2560 : tier === 'fhd' ? 1920 : 1280;
  const bitrateMbps =
    tier === '4k' ? 50 : tier === '2k' ? 40 : tier === 'fhd' ? 30 : 15;

  const even = (n: number) => Math.max(256, Math.round(n / 2) * 2);

  switch (targetAspect) {
    case '9:16':
      return { width: even((longEdge * 9) / 16), height: even(longEdge), bitrateMbps };
    case '1:1': {
      const side = tier === '4k' ? 2160 : tier === '2k' ? 1440 : tier === 'fhd' ? 1080 : 720;
      return { width: even(side), height: even(side), bitrateMbps };
    }
    case '4:5': {
      const h = tier === '4k' ? 2700 : tier === '2k' ? 1800 : tier === 'fhd' ? 1350 : 900;
      return { width: even((h * 4) / 5), height: even(h), bitrateMbps };
    }
    case '21:9':
      return { width: even(longEdge), height: even((longEdge * 9) / 21), bitrateMbps };
    case '16:9':
    case 'source':
    default:
      return { width: even(longEdge), height: even((longEdge * 9) / 16), bitrateMbps };
  }
}
