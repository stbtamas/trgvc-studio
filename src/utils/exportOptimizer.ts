import type {
  AspectRatioId,
  ExportAudioQuality,
  ExportFps,
  ExportResolutionId,
  ExportVideoFormatId,
} from '../types';
import type { ExportOrientationId, StillExportFormatId } from './unifiedExportStudio';
import type { VideoEditorFormatId } from './videoEditorPro200';
import type { GpuUtilizationMode, MemoryGuardSensitivity } from './exportResourceGuard';

export interface SmartVideoDeliveryPreset {
  id: string;
  label: string;
  shortLabel: string;
  platformHint: string;
  videoEditorFormatId: VideoEditorFormatId;
  visualizerFormatId: ExportVideoFormatId;
  orientation: ExportOrientationId;
  visualizerAspect: AspectRatioId;
  resolutionId: ExportResolutionId;
  fps: 24 | 30 | 60;
  visualizerFps: ExportFps;
  bitrateMbps: number;
  audioQuality: ExportAudioQuality;
  targetMaxMb?: number;
}

export const SMART_VIDEO_DELIVERY_PRESETS: readonly SmartVideoDeliveryPreset[] = [
  {
    id: 'youtube-4k60',
    label: 'YouTube 4K 60',
    shortLabel: 'YT 4K60',
    platformHint: '16:9 · 2160p · 60fps · 45 Mbps',
    videoEditorFormatId: 'mp4-h264',
    visualizerFormatId: 'mp4-h264',
    orientation: '16:9',
    visualizerAspect: '16:9',
    resolutionId: '4k',
    fps: 60,
    visualizerFps: 60,
    bitrateMbps: 45,
    audioQuality: 'aac-320',
  },
  {
    id: 'youtube-1080p',
    label: 'YouTube 1080p',
    shortLabel: 'YT 1080p',
    platformHint: '16:9 · 1080p · 30fps · 16 Mbps',
    videoEditorFormatId: 'mp4-h264',
    visualizerFormatId: 'mp4-h264',
    orientation: '16:9',
    visualizerAspect: '16:9',
    resolutionId: 'fhd',
    fps: 30,
    visualizerFps: 30,
    bitrateMbps: 16,
    audioQuality: 'aac-320',
  },
  {
    id: 'reels-tiktok-9-16',
    label: 'TikTok / Reels',
    shortLabel: 'Reels 9:16',
    platformHint: '9:16 · 1080×1920 · 60fps · 18 Mbps',
    videoEditorFormatId: 'mp4-h264',
    visualizerFormatId: 'mp4-h264',
    orientation: '9:16',
    visualizerAspect: '9:16',
    resolutionId: 'fhd',
    fps: 60,
    visualizerFps: 60,
    bitrateMbps: 18,
    audioQuality: 'aac-320',
  },
  {
    id: 'instagram-square',
    label: 'Square 1:1',
    shortLabel: 'Square 1:1',
    platformHint: '1:1 · 1080×1080 · 30fps · 12 Mbps',
    videoEditorFormatId: 'mp4-h264',
    visualizerFormatId: 'mp4-h264',
    orientation: '1:1',
    visualizerAspect: '1:1',
    resolutionId: 'fhd',
    fps: 30,
    visualizerFps: 30,
    bitrateMbps: 12,
    audioQuality: 'aac-320',
  },
  {
    id: 'hevc-4k-compact',
    label: 'HEVC 4K Compact',
    shortLabel: 'HEVC 4K',
    platformHint: '16:9 · H.265 · 2160p · 28 Mbps',
    videoEditorFormatId: 'mp4-hevc',
    visualizerFormatId: 'mp4-hevc',
    orientation: '16:9',
    visualizerAspect: '16:9',
    resolutionId: '4k',
    fps: 30,
    visualizerFps: 30,
    bitrateMbps: 28,
    audioQuality: 'original',
  },
  {
    id: 'discord-10mb',
    label: 'Discord 10 MB',
    shortLabel: 'Discord 10M',
    platformHint: '16:9 · 720p · 30fps · Size-capped',
    videoEditorFormatId: 'mp4-h264',
    visualizerFormatId: 'mp4-h264',
    orientation: '16:9',
    visualizerAspect: '16:9',
    resolutionId: 'hd',
    fps: 30,
    visualizerFps: 30,
    bitrateMbps: 6,
    audioQuality: 'aac-320',
    targetMaxMb: 10,
  },
  {
    id: 'prores-master',
    label: 'ProRes 422 Master',
    shortLabel: 'ProRes 422',
    platformHint: '16:9 · 10-bit MOV · 90 Mbps',
    videoEditorFormatId: 'mov-prores',
    visualizerFormatId: 'mov-prores',
    orientation: '16:9',
    visualizerAspect: '16:9',
    resolutionId: '4k',
    fps: 30,
    visualizerFps: 30,
    bitrateMbps: 90,
    audioQuality: 'original',
  },
  {
    id: 'web-vp9',
    label: 'Web VP9 Fast',
    shortLabel: 'WebM VP9',
    platformHint: '16:9 · 1080p · 30fps · 10 Mbps',
    videoEditorFormatId: 'webm-vp9',
    visualizerFormatId: 'webm-vp9',
    orientation: '16:9',
    visualizerAspect: '16:9',
    resolutionId: 'fhd',
    fps: 30,
    visualizerFps: 30,
    bitrateMbps: 10,
    audioQuality: 'aac-320',
  },
] as const;

export interface StillDeliveryPreset {
  id: string;
  label: string;
  shortLabel: string;
  hint: string;
  aspectRatio: AspectRatioId;
  resolutionId: ExportResolutionId;
  formatId: StillExportFormatId;
  qualityPct: number;
}

export const STILL_DELIVERY_PRESETS: readonly StillDeliveryPreset[] = [
  {
    id: 'yt-thumb-hd',
    label: 'YouTube Thumbnail',
    shortLabel: 'YT Thumb',
    hint: '1280×720 · JPEG 92% · <2 MB',
    aspectRatio: '16:9',
    resolutionId: 'hd',
    formatId: 'jpeg',
    qualityPct: 92,
  },
  {
    id: 'wallpaper-4k',
    label: '4K Master Still',
    shortLabel: '4K PNG',
    hint: '3840×2160 · Lossless PNG',
    aspectRatio: '16:9',
    resolutionId: '4k',
    formatId: 'png',
    qualityPct: 100,
  },
  {
    id: 'album-cover-square',
    label: 'Album Cover 1:1',
    shortLabel: 'Cover 1:1',
    hint: '2160×2160 · Lossless PNG',
    aspectRatio: '1:1',
    resolutionId: '4k',
    formatId: 'png',
    qualityPct: 100,
  },
  {
    id: 'story-cover-vertical',
    label: 'Reels / Story Cover',
    shortLabel: 'Story 9:16',
    hint: '1080×1920 · WebP 94%',
    aspectRatio: '9:16',
    resolutionId: 'fhd',
    formatId: 'webp',
    qualityPct: 94,
  },
  {
    id: 'web-fast-webp',
    label: 'Fast Web Card',
    shortLabel: 'WebP Fast',
    hint: '1920×1080 · WebP 86%',
    aspectRatio: '16:9',
    resolutionId: 'fhd',
    formatId: 'webp',
    qualityPct: 86,
  },
] as const;

export interface TargetSizeSolution {
  targetMb: number;
  durationSec: number;
  videoBitrateMbps: number;
  audioKbps: number;
  recommendedResolution: ExportResolutionId;
  recommendedFps: 30 | 60;
  estimatedFinalMb: number;
  tightBudget: boolean;
}

/**
 * Computes exact video bitrate (Mbps) and optimal resolution tier to fit a
 * target upload size limit (e.g. 10 MB Discord, 25 MB Email, 50 MB / 100 MB Social).
 */
export function solveBitrateForTargetSize(input: {
  targetMb: number;
  durationSec: number;
  audioKbps?: number;
  fps?: number;
}): TargetSizeSolution {
  const targetMb = Math.max(2, Math.min(4096, Number.isFinite(input.targetMb) ? input.targetMb : 25));
  const durationSec = Math.max(1, Number.isFinite(input.durationSec) ? input.durationSec : 15);
  // Reserve 4% container/mux overhead so finalized MP4 stays strictly under cap
  const usableBits = targetMb * 0.96 * 8 * 1_000_000;
  const totalKbps = usableBits / durationSec / 1000;
  const requestedAudioKbps = input.audioKbps ?? (totalKbps < 900 ? 96 : totalKbps < 2200 ? 128 : 192);
  const audioKbps = Math.min(320, Math.max(64, Math.round(requestedAudioKbps)));
  const videoKbps = Math.max(400, totalKbps - audioKbps);
  // Snap to slider range 4..120 Mbps if >= 4, otherwise keep fractional Mbps down to 0.5 Mbps
  const rawMbps = videoKbps / 1000;
  const videoBitrateMbps =
    rawMbps >= 4
      ? Math.min(120, Math.max(4, Math.round(rawMbps)))
      : Math.max(0.5, Number(rawMbps.toFixed(1)));

  let recommendedResolution: ExportResolutionId = 'fhd';
  if (videoBitrateMbps < 5) {
    recommendedResolution = 'hd';
  } else if (videoBitrateMbps < 18) {
    recommendedResolution = 'fhd';
  } else if (videoBitrateMbps < 34) {
    recommendedResolution = '2k';
  } else {
    recommendedResolution = '4k';
  }

  const recommendedFps: 30 | 60 =
    (input.fps ?? 30) >= 60 && videoBitrateMbps >= 14 ? 60 : 30;

  const estimatedFinalMb = Number(
    ((((videoBitrateMbps * 1000 + audioKbps) * 1000) / 8) * durationSec / 1_000_000).toFixed(1)
  );

  return {
    targetMb,
    durationSec,
    videoBitrateMbps,
    audioKbps,
    recommendedResolution,
    recommendedFps,
    estimatedFinalMb,
    tightBudget: rawMbps < 3.5,
  };
}

/**
 * Sanitizes a user-editable export base filename cleanly across Windows/macOS/Linux.
 */
export function sanitizeExportBaseName(raw: string, fallback = 'trgvc-export'): string {
  const cleaned = (raw || '')
    .trim()
    .replace(/\.[^/.]+$/, '')
    .replace(/[<>:"/\\|?*\x00-\x1F]+/g, '-')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[-.]+|[-.]+$/g, '')
    .slice(0, 72);
  return cleaned || fallback;
}

export type ExportPreflightSeverity = 'optimal' | 'tip' | 'warn';

export interface ExportPreflightIssue {
  id: string;
  severity: ExportPreflightSeverity;
  title: string;
  detail: string;
}

export interface ExportPreflightInput {
  sourceWidth?: number;
  sourceHeight?: number;
  targetWidth: number;
  targetHeight: number;
  fps: number;
  bitrateMbps: number;
  isCpuOnlyFormat: boolean;
  gpuAccelerationEnabled: boolean;
  gpuAvailable: boolean;
  gpuUtilizationMode: GpuUtilizationMode;
  guardSensitivity: MemoryGuardSensitivity;
  clipDurationSec: number;
}

export interface ExportPreflightPatch {
  gpuAccelerationEnabled?: boolean;
  guardSensitivity?: MemoryGuardSensitivity;
  bitrateMbps?: number;
  resolutionId?: ExportResolutionId;
}

export interface ExportPreflightReport {
  status: ExportPreflightSeverity;
  headline: string;
  issues: ExportPreflightIssue[];
  canAutoOptimize: boolean;
  patch: ExportPreflightPatch;
}

/**
 * Recommends an ideal balanced bitrate (Mbps) for a given output pixel count & frame rate.
 */
export function getRecommendedBitrateMbps(width: number, height: number, fps: number): number {
  const pixels = Math.max(1, width * height);
  const fpsBoost = fps >= 50 ? 1.45 : 1.0;
  if (pixels >= 3840 * 2160 * 0.85) return Math.round(32 * fpsBoost);
  if (pixels >= 2560 * 1440 * 0.85) return Math.round(20 * fpsBoost);
  if (pixels >= 1920 * 1080 * 0.85) return Math.round(14 * fpsBoost);
  return Math.round(8 * fpsBoost);
}

/**
 * Analyzes current export settings for render speed, GPU readiness, bitrate efficiency,
 * and upscaling waste — returning actionable preflight tips and a 1-click Auto-Optimize patch.
 */
export function analyzeExportPreflight(input: ExportPreflightInput): ExportPreflightReport {
  const issues: ExportPreflightIssue[] = [];
  const patch: ExportPreflightPatch = {};

  if (!input.isCpuOnlyFormat && input.gpuAvailable && !input.gpuAccelerationEnabled) {
    issues.push({
      id: 'gpu-off',
      severity: 'warn',
      title: 'Hardware GPU encoder is off',
      detail: 'Enabling GPU encoding speeds up rendering by 3×–6× with identical quality.',
    });
    patch.gpuAccelerationEnabled = true;
  }

  if (
    !input.isCpuOnlyFormat &&
    input.gpuUtilizationMode === 'max-gpu' &&
    input.guardSensitivity === 'aggressive'
  ) {
    issues.push({
      id: 'guard-throttle',
      severity: 'tip',
      title: 'Aggressive Memory Guard throttles Max GPU',
      detail: 'Switching Memory Guard to Standard unlocks full multi-worker GPU throughput.',
    });
    patch.guardSensitivity = 'standard';
  }

  const idealMbps = getRecommendedBitrateMbps(input.targetWidth, input.targetHeight, input.fps);
  if (!input.isCpuOnlyFormat && input.bitrateMbps > idealMbps * 2.1 && input.bitrateMbps >= 40) {
    issues.push({
      id: 'bitrate-oversized',
      severity: 'tip',
      title: `Bitrate (${input.bitrateMbps} Mbps) exceeds visual sweet spot`,
      detail: `${idealMbps} Mbps preserves crisp detail at ${input.targetWidth}×${input.targetHeight} @ ${input.fps}fps with much smaller files.`,
    });
    patch.bitrateMbps = idealMbps;
  } else if (!input.isCpuOnlyFormat && input.bitrateMbps < Math.max(4, Math.round(idealMbps * 0.35))) {
    issues.push({
      id: 'bitrate-low',
      severity: 'warn',
      title: `Bitrate (${input.bitrateMbps} Mbps) may show banding`,
      detail: `Raising target bitrate to ~${idealMbps} Mbps prevents compression artifacts in motion.`,
    });
    patch.bitrateMbps = idealMbps;
  }

  if (
    input.sourceWidth &&
    input.sourceHeight &&
    input.targetWidth * input.targetHeight > input.sourceWidth * input.sourceHeight * 2.4
  ) {
    const srcShort = Math.min(input.sourceWidth, input.sourceHeight);
    const nativeTier: ExportResolutionId =
      srcShort >= 2000 ? '4k' : srcShort >= 1350 ? '2k' : srcShort >= 960 ? 'fhd' : 'hd';
    issues.push({
      id: 'upscale-overhead',
      severity: 'tip',
      title: `Upscaling ${input.sourceWidth}×${input.sourceHeight} → ${input.targetWidth}×${input.targetHeight}`,
      detail: `Matching native ${nativeTier.toUpperCase()} tier renders significantly faster without inventing pixels.`,
    });
    patch.resolutionId = nativeTier;
  }

  const hasWarn = issues.some((i) => i.severity === 'warn');
  const hasTip = issues.some((i) => i.severity === 'tip');
  const status: ExportPreflightSeverity = hasWarn ? 'warn' : hasTip ? 'tip' : 'optimal';
  const canAutoOptimize = Object.keys(patch).length > 0;

  const headline =
    status === 'optimal'
      ? `Optimal pipeline · ${idealMbps} Mbps sweet spot`
      : hasWarn
        ? `${issues.length} optimization${issues.length === 1 ? '' : 's'} recommended`
        : `${issues.length} speed/size tip${issues.length === 1 ? '' : 's'} available`;

  return {
    status,
    headline,
    issues,
    canAutoOptimize,
    patch,
  };
}
