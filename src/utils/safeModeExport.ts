import type {
  AspectRatioId,
  ExportResolutionId,
  SafeModeResolutionCap,
  VisualizerConfig,
} from '../types';
import { getResolutionDimensions } from './exportResolution';
import { DEFAULT_CINEMA_FX, normalizeCinemaFx } from './studioCinemaFx';

export type ResolutionDimensions = ReturnType<typeof getResolutionDimensions>;

export interface SafeModeExportOptions {
  enabled: boolean;
  maxResolution: SafeModeResolutionCap;
}

export const DEFAULT_SAFE_MODE_OPTIONS: SafeModeExportOptions = {
  enabled: false,
  maxResolution: '1080p',
};

export const SAFE_MODE_CAP_OPTIONS: ReadonlyArray<{
  id: SafeModeResolutionCap;
  label: string;
  targetResolutionId: ExportResolutionId;
  maxLongEdge: number;
  summary: string;
}> = [
  {
    id: '1080p',
    label: '1080p Full HD Cap',
    targetResolutionId: 'fhd',
    maxLongEdge: 1920,
    summary: 'Caps 2K/4K exports to 1080p (4× fewer pixels than 4K) for high stability.',
  },
  {
    id: '720p',
    label: '720p Ultra-Safe Cap',
    targetResolutionId: 'hd',
    maxLongEdge: 1280,
    summary: 'Caps exports to 720p (9× fewer pixels than 4K) for low-VRAM or integrated GPUs.',
  },
];

const RESOLUTION_ORDER: Record<ExportResolutionId, number> = {
  hd: 1,
  fhd: 2,
  '2k': 3,
  '4k': 4,
};

/**
 * Resolves the effective ExportResolutionId after applying Safe Mode's resolution cap.
 * Never upscales a lower user-selected resolution (e.g. 720p stays 720p when cap is 1080p).
 */
export function resolveSafeModeResolutionId(
  requested: ExportResolutionId,
  options: SafeModeExportOptions
): ExportResolutionId {
  if (!options.enabled) return requested;
  const capRes: ExportResolutionId = options.maxResolution === '720p' ? 'hd' : 'fhd';
  return RESOLUTION_ORDER[requested] > RESOLUTION_ORDER[capRes] ? capRes : requested;
}

/**
 * Computes effective export canvas dimensions under Safe Mode.
 */
export function resolveSafeModeDimensions(
  aspectRatio: AspectRatioId,
  requestedResolution: ExportResolutionId,
  options: SafeModeExportOptions
): {
  dimensions: ResolutionDimensions;
  effectiveResolutionId: ExportResolutionId;
  wasResolutionCapped: boolean;
  pixelReductionPct: number;
} {
  const originalDims = getResolutionDimensions(aspectRatio, requestedResolution);
  const effectiveResolutionId = resolveSafeModeResolutionId(requestedResolution, options);
  const dimensions = getResolutionDimensions(aspectRatio, effectiveResolutionId);
  const originalPixels = Math.max(1, originalDims.width * originalDims.height);
  const nextPixels = Math.max(1, dimensions.width * dimensions.height);
  const wasResolutionCapped = effectiveResolutionId !== requestedResolution;
  const pixelReductionPct = Math.max(
    0,
    Math.round(((originalPixels - nextPixels) / originalPixels) * 100)
  );

  return {
    dimensions,
    effectiveResolutionId,
    wasResolutionCapped,
    pixelReductionPct,
  };
}

export interface SafeModeSanitizeResult {
  config: VisualizerConfig;
  disabledEffects: string[];
}

/**
 * Returns a stability-hardened VisualizerConfig for Safe Mode exports by disabling
 * GPU-heavy multi-pass shaders: glow bloom, motion blur history trails, chromatic aberration,
 * screen-wide kick beat pulse overlay, outer shadow blur, background image blur, film grain,
 * scanlines, heavy ambient particles, and color grading CSS filters.
 */
export function applySafeModeToVisualizerConfig(
  config: VisualizerConfig,
  options: SafeModeExportOptions
): SafeModeSanitizeResult {
  if (!options.enabled) {
    return { config, disabledEffects: [] };
  }

  const disabledEffects: string[] = [];
  if (config.glowBloomEnabled) disabledEffects.push('Glow Bloom Shader');
  if (config.motionBlurEnabled && config.motionBlur > 0.01) disabledEffects.push('Motion Blur Trail Buffer');
  if (config.chromaticAberrationEnabled) disabledEffects.push('Chromatic Aberration');
  if (config.beatPulseOverlayEnabled) disabledEffects.push('Beat Pulse Overlay');
  if (config.outerGlowIntensity > 0.01) disabledEffects.push('Outer Glow Shadow Blur');
  if (config.backgroundImage.blurPx > 0.5) disabledEffects.push('Background Gaussian Blur');

  const cinema = normalizeCinemaFx(config.cinemaFx, DEFAULT_CINEMA_FX);
  const hasHeavyCinema =
    cinema.filmGrain > 0.01 ||
    cinema.vignette > 0.01 ||
    cinema.scanlines > 0.01 ||
    cinema.ambientParticles > 0.01 ||
    cinema.hueShiftDeg !== 0 ||
    cinema.saturationPct !== 100 ||
    cinema.mirrorMode !== 'off';

  if (hasHeavyCinema) {
    disabledEffects.push('Cinema Post-Process Passes');
  }

  const effectiveResolution = resolveSafeModeResolutionId(config.exportResolution, options);

  const sanitized: VisualizerConfig = {
    ...config,
    exportResolution: effectiveResolution,
    exportSafeMode: true,
    exportSafeModeMaxRes: options.maxResolution,
    glowBloomEnabled: false,
    glowBloomIntensity: 0,
    motionBlurEnabled: false,
    motionBlur: 0,
    chromaticAberrationEnabled: false,
    beatPulseOverlayEnabled: false,
    outerGlowIntensity: 0,
    strobeEnabled: false,
    backgroundImage: {
      ...config.backgroundImage,
      blurPx: 0,
    },
    textAppearance: {
      ...config.textAppearance,
      shadowIntensity: Math.min(0.45, config.textAppearance?.shadowIntensity ?? 0.45),
    },
    cinemaFx: {
      ...cinema,
      vignette: 0,
      filmGrain: 0,
      scanlines: 0,
      ambientParticles: 0,
      beatCameraShake: 0,
      beatCameraZoom: 0,
      mirrorMode: 'off',
      hueShiftDeg: 0,
      saturationPct: 100,
    },
  };

  return {
    config: sanitized,
    disabledEffects,
  };
}

export interface SafeModeWorkerPlan {
  maxWorkers: number;
  ringBufferSize: number;
  mjpegQuality: number;
  chunkFrameCount: number;
  maxFps: 30 | 60;
}

/**
 * Computes conservative GPU worker concurrency and buffer sizing for Safe Mode exports
 * so low-VRAM GPUs (2–4 GB) and integrated graphics avoid TDR resets or OOM crashes.
 */
export function getSafeModeWorkerPlan(
  requestedWorkers: number,
  requestedFps: 30 | 60,
  options: SafeModeExportOptions
): SafeModeWorkerPlan {
  if (!options.enabled) {
    return {
      maxWorkers: Math.max(1, requestedWorkers),
      ringBufferSize: 2,
      mjpegQuality: 0.9,
      chunkFrameCount: 24,
      maxFps: requestedFps,
    };
  }

  const maxWorkers = options.maxResolution === '720p' ? 1 : Math.min(2, Math.max(1, requestedWorkers));
  return {
    maxWorkers,
    ringBufferSize: 1,
    mjpegQuality: options.maxResolution === '720p' ? 0.84 : 0.86,
    chunkFrameCount: options.maxResolution === '720p' ? 16 : 20,
    maxFps: requestedFps,
  };
}

export interface SafeModeSavingsSummary {
  originalDimsLabel: string;
  effectiveDimsLabel: string;
  pixelReductionPct: number;
  estimatedVramBeforeMb: number;
  estimatedVramAfterMb: number;
  vramSavingsPct: number;
  disabledShaderCount: number;
  disabledEffects: string[];
}

/**
 * Calculates real mathematical pixel and GPU surface VRAM savings achieved by Safe Mode.
 */
export function summarizeSafeModeSavings(
  config: VisualizerConfig,
  options: SafeModeExportOptions,
  normalWorkerCount: number
): SafeModeSavingsSummary {
  const originalDims = getResolutionDimensions(config.aspectRatio, config.exportResolution);
  const resolved = resolveSafeModeDimensions(config.aspectRatio, config.exportResolution, options);
  const sanitized = applySafeModeToVisualizerConfig(config, options);

  // RGBA8 surface = 4 bytes/pixel. Normal mode allocates ring(2) + bloom/blur/history scratch (~5 surfaces/worker).
  const bytesPerNormalFrame = originalDims.width * originalDims.height * 4;
  const normalSurfacesPerWorker =
    2 +
    (config.glowBloomEnabled ? 2 : 0) +
    (config.motionBlurEnabled ? 3 : 0) +
    (config.chromaticAberrationEnabled ? 1 : 0) +
    (config.outerGlowIntensity > 0.01 ? 1 : 0);

  const safePlan = getSafeModeWorkerPlan(normalWorkerCount, config.exportFps, {
    enabled: true,
    maxResolution: options.maxResolution,
  });
  const bytesPerSafeFrame = resolved.dimensions.width * resolved.dimensions.height * 4;
  const safeSurfacesPerWorker = safePlan.ringBufferSize + 1; // 1 render surface + 1 lightweight scratch

  const estimatedVramBeforeMb = Math.max(
    16,
    Math.round((bytesPerNormalFrame * normalSurfacesPerWorker * Math.max(1, normalWorkerCount)) / (1024 * 1024))
  );
  const estimatedVramAfterMb = Math.max(
    8,
    Math.round((bytesPerSafeFrame * safeSurfacesPerWorker * safePlan.maxWorkers) / (1024 * 1024))
  );
  const vramSavingsPct = Math.max(
    0,
    Math.round(((estimatedVramBeforeMb - estimatedVramAfterMb) / Math.max(1, estimatedVramBeforeMb)) * 100)
  );

  return {
    originalDimsLabel: `${originalDims.width}×${originalDims.height}`,
    effectiveDimsLabel: `${resolved.dimensions.width}×${resolved.dimensions.height}`,
    pixelReductionPct: resolved.pixelReductionPct,
    estimatedVramBeforeMb,
    estimatedVramAfterMb,
    vramSavingsPct,
    disabledShaderCount: sanitized.disabledEffects.length,
    disabledEffects: sanitized.disabledEffects,
  };
}
