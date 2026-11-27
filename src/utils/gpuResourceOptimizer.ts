import type {
  GpuPerformanceProfile,
  VisualizerConfig,
} from '../types';
import { applySafeModeToVisualizerConfig } from './safeModeExport';

export interface GpuProfileSpec {
  id: GpuPerformanceProfile;
  label: string;
  shortLabel: string;
  previewMaxLongEdge: number;
  maxCanvasDpr: number;
  activeFpsCap: number;
  idleFpsCap: number;
  shadowBlurScale: number;
  disableLiveBloom: boolean;
  disableLiveMotionBlur: boolean;
  description: string;
}

export const GPU_PERFORMANCE_PROFILES: readonly GpuProfileSpec[] = [
  {
    id: 'performance',
    label: 'Full Quality',
    shortLabel: 'Full',
    previewMaxLongEdge: 1920,
    maxCanvasDpr: 2,
    activeFpsCap: 60,
    idleFpsCap: 12,
    shadowBlurScale: 1,
    disableLiveBloom: false,
    disableLiveMotionBlur: false,
    description: 'Native 1080p live stage preview with all bloom, blur, and 60fps shaders.',
  },
  {
    id: 'balanced',
    label: 'Balanced GPU',
    shortLabel: 'Balanced',
    previewMaxLongEdge: 1280,
    maxCanvasDpr: 1.5,
    activeFpsCap: 60,
    idleFpsCap: 6,
    shadowBlurScale: 0.65,
    disableLiveBloom: false,
    disableLiveMotionBlur: false,
    description: '720p live stage preview (~55% less GPU fill-rate) while keeping full export fidelity.',
  },
  {
    id: 'eco',
    label: 'Eco / Low-VRAM',
    shortLabel: 'Eco',
    previewMaxLongEdge: 960,
    maxCanvasDpr: 1,
    activeFpsCap: 30,
    idleFpsCap: 2,
    shadowBlurScale: 0,
    disableLiveBloom: true,
    disableLiveMotionBlur: true,
    description: 'Minimal VRAM & 30fps live preview with heavy bloom/blur bypassed for laptops & iGPUs.',
  },
];

export const DEFAULT_GPU_PERFORMANCE_PROFILE: GpuPerformanceProfile = 'balanced';

export function getGpuProfileSpec(profile?: GpuPerformanceProfile | null): GpuProfileSpec {
  return (
    GPU_PERFORMANCE_PROFILES.find((p) => p.id === profile) ??
    GPU_PERFORMANCE_PROFILES[1]
  );
}

/**
 * Computes capped Device Pixel Ratio for live canvas elements based on GPU profile.
 */
export function computeEffectiveCanvasDpr(
  devicePixelRatio: number,
  profile: GpuPerformanceProfile
): number {
  const safeDpr = Number.isFinite(devicePixelRatio) && devicePixelRatio > 0 ? devicePixelRatio : 1;
  const spec = getGpuProfileSpec(profile);
  return Math.min(safeDpr, spec.maxCanvasDpr);
}

/**
 * Returns the minimum frame interval (ms) between live stage renders.
 * Suspends rendering completely (Infinity) when the browser tab is hidden,
 * an export is active, or a full-screen studio modal covers the stage.
 */
export function resolvePreviewFrameIntervalMs(options: {
  profile: GpuPerformanceProfile;
  isPlaying: boolean;
  isDocumentHidden: boolean;
  isExporting: boolean;
  isOccludedByModal?: boolean;
  hasActiveTransition?: boolean;
}): number {
  if (options.isExporting || options.isDocumentHidden || options.isOccludedByModal) {
    return Number.POSITIVE_INFINITY;
  }
  const spec = getGpuProfileSpec(options.profile);
  const fps =
    options.isPlaying || options.hasActiveTransition ? spec.activeFpsCap : spec.idleFpsCap;
  return Math.max(16, Math.round(1000 / Math.max(1, fps)));
}

/**
 * Recommends the ideal GPU performance profile from live hardware telemetry
 * (CPU thread count, device memory, and rolling p95 frame time).
 */
export function recommendHardwareGpuProfile(options: {
  hardwareConcurrency: number;
  deviceMemoryGb?: number | null;
  p95FrameMs?: number | null;
  isSoftwareRenderer?: boolean;
}): {
  profile: GpuPerformanceProfile;
  reason: string;
} {
  const cores = Math.max(1, Math.round(options.hardwareConcurrency || 4));
  const memGb =
    typeof options.deviceMemoryGb === 'number' && Number.isFinite(options.deviceMemoryGb)
      ? options.deviceMemoryGb
      : null;
  const p95 =
    typeof options.p95FrameMs === 'number' && Number.isFinite(options.p95FrameMs)
      ? options.p95FrameMs
      : null;

  if (options.isSoftwareRenderer || cores <= 4 || (memGb !== null && memGb <= 4) || (p95 !== null && p95 > 34)) {
    return {
      profile: 'eco',
      reason: 'Low-VRAM / high frame-time budget detected — Eco cuts live fill-rate by ~75% while preserving full exports.',
    };
  }
  if (cores >= 12 && (memGb === null || memGb >= 16) && (p95 === null || p95 <= 18)) {
    return {
      profile: 'performance',
      reason: 'High-core workstation headroom detected — Full Quality 1080p 60fps live preview enabled.',
    };
  }
  return {
    profile: 'balanced',
    reason: 'Balanced 720p live preview (~55% less GPU fill-rate) with full-resolution export pipeline.',
  };
}

/**
 * Applies lightweight live-preview GPU optimizations without altering the user's saved export config.
 * Optionally scales heavy glow/blur passes dynamically when rolling p95 frame time rises.
 */
export function optimizeConfigForLivePreview(
  config: VisualizerConfig,
  profile: GpuPerformanceProfile,
  adaptiveQualityScale = 1
): VisualizerConfig {
  const spec = getGpuProfileSpec(profile);
  const qScale = Math.max(0.45, Math.min(1, Number.isFinite(adaptiveQualityScale) ? adaptiveQualityScale : 1));
  if (profile === 'performance' && qScale >= 0.95) {
    return config;
  }
  if (profile === 'eco' || qScale <= 0.6) {
    return applySafeModeToVisualizerConfig(config, {
      enabled: true,
      maxResolution: '720p',
    }).config;
  }
  // Balanced / adaptive throttle: tighten heavy shadow blur & bloom intensity in live preview only
  const combinedGlowScale = spec.shadowBlurScale * qScale;
  return {
    ...config,
    outerGlowIntensity: Number((config.outerGlowIntensity * combinedGlowScale).toFixed(2)),
    glowBloomIntensity: Number((config.glowBloomIntensity * 0.8 * qScale).toFixed(2)),
    motionBlur:
      qScale < 0.8
        ? Number((config.motionBlur * qScale).toFixed(2))
        : config.motionBlur,
  };
}

/**
 * Estimates peak browser + GPU backing-store VRAM footprint (MB) for an export configuration.
 */
export function estimateExportVramMb(options: {
  width: number;
  height: number;
  workerCount: number;
  ringBufferSize: number;
  glowBloomEnabled: boolean;
  motionBlurEnabled: boolean;
  chromaticAberrationEnabled: boolean;
  safeMode: boolean;
}): number {
  const pixels = Math.max(1, Math.round(options.width) * Math.round(options.height));
  const surfaceBytes = pixels * 4;
  const scratchSurfaces = options.safeMode
    ? 1
    : 1 +
      (options.glowBloomEnabled ? 2 : 0) +
      (options.motionBlurEnabled ? 3 : 0) +
      (options.chromaticAberrationEnabled ? 1 : 0);
  const totalSurfaces = Math.max(1, options.workerCount) * (Math.max(1, options.ringBufferSize) + scratchSurfaces);
  return Math.max(8, Math.round((surfaceBytes * totalSurfaces) / (1024 * 1024)));
}

/**
 * Heuristic recommending Safe Mode when a user selects 2K/4K on low-core or software-GPU machines,
 * or when estimated GPU surface VRAM exceeds 650 MB.
 */
export function shouldRecommendSafeMode(options: {
  width: number;
  height: number;
  fps: number;
  isHardwareGpu: boolean;
  hardwareConcurrency: number;
  estimatedVramMb: number;
}): { recommended: boolean; reason: string | null } {
  const pixels = options.width * options.height;
  if (!options.isHardwareGpu && pixels >= 2_000_000) {
    return {
      recommended: true,
      reason: 'Software GPU renderer detected — Safe Mode prevents slowdowns and memory crashes.',
    };
  }
  if (options.estimatedVramMb >= 650) {
    return {
      recommended: true,
      reason: `Estimated ${options.estimatedVramMb} MB GPU surface memory — enable Safe Mode for stability on 4–6 GB GPUs.`,
    };
  }
  if (pixels >= 6_000_000 && options.hardwareConcurrency <= 4) {
    return {
      recommended: true,
      reason: '4K export on ≤4 CPU threads — Safe Mode keeps thermals and VRAM within safe bounds.',
    };
  }
  return { recommended: false, reason: null };
}

/**
 * Explicitly shrinks a canvas or OffscreenCanvas backing store to 0×0 / 1×1 to prompt
 * immediate GPU texture deallocation in Chromium/Skia.
 */
export function releaseCanvasSurface(
  surface: { width: number; height: number } | null | undefined
): void {
  if (!surface) return;
  try {
    surface.width = 0;
    surface.height = 0;
  } catch {
    try {
      surface.width = 1;
      surface.height = 1;
    } catch {
      // Ignore already-detached canvas
    }
  }
}

/**
 * Computes the optimal scratch-buffer downscale ratio for effect passes (bloom/blur)
 * given canvas dimensions and GPU performance profile.
 */
export function computeScratchBufferScale(
  width: number,
  height: number,
  profile: GpuPerformanceProfile
): number {
  const longEdge = Math.max(width, height);
  if (profile === 'eco') return 0.25;
  if (profile === 'balanced') return longEdge >= 1920 ? 0.35 : 0.5;
  return longEdge >= 2560 ? 0.35 : 0.5;
}
