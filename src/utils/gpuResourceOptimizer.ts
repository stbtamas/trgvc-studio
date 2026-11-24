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
 * Suspends rendering completely (Infinity) when the browser tab is hidden or an export is active.
 */
export function resolvePreviewFrameIntervalMs(options: {
  profile: GpuPerformanceProfile;
  isPlaying: boolean;
  isDocumentHidden: boolean;
  isExporting: boolean;
  hasActiveTransition?: boolean;
}): number {
  if (options.isExporting || options.isDocumentHidden) {
    return Number.POSITIVE_INFINITY;
  }
  const spec = getGpuProfileSpec(options.profile);
  const fps =
    options.isPlaying || options.hasActiveTransition ? spec.activeFpsCap : spec.idleFpsCap;
  return Math.max(16, Math.round(1000 / Math.max(1, fps)));
}

/**
 * Applies lightweight live-preview GPU optimizations without altering the user's saved export config.
 */
export function optimizeConfigForLivePreview(
  config: VisualizerConfig,
  profile: GpuPerformanceProfile
): VisualizerConfig {
  const spec = getGpuProfileSpec(profile);
  if (profile === 'performance') {
    return config;
  }
  if (profile === 'eco') {
    return applySafeModeToVisualizerConfig(config, {
      enabled: true,
      maxResolution: '720p',
    }).config;
  }
  // Balanced: modestly tighten heavy shadow blur & bloom intensity in live preview only
  return {
    ...config,
    outerGlowIntensity: Number((config.outerGlowIntensity * spec.shadowBlurScale).toFixed(2)),
    glowBloomIntensity: Number((config.glowBloomIntensity * 0.8).toFixed(2)),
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
