import { VISUALIZER_TEMPLATES } from '../constants/presets';
import type {
  VisualizerAutoChangeMode,
  VisualizerChangesConfig,
  VisualizerTemplateId,
} from '../types';
import { computeShiftedBeatPhase } from './beatAlignment';

export const VISUALIZER_CHANGES_LIMITS = {
  minScale: 0.5,
  maxScale: 3.0,
  scaleStep: 0.05,
  minRotationDeg: -180,
  maxRotationDeg: 180,
  rotationStep: 5,
  minOpacity: 0.25,
  maxOpacity: 1.0,
  opacityStep: 0.05,
} as const;

export const VISUALIZER_SCALE_PRESETS: readonly number[] = [0.5, 1.0, 1.5, 2.0, 3.0] as const;

export const DEFAULT_VISUALIZER_CHANGES: VisualizerChangesConfig = {
  autoChangeMode: 'off',
  scale: 1,
  rotationDeg: 0,
  opacity: 1,
};

export const VISUALIZER_AUTO_CHANGE_OPTIONS: Array<{
  id: VisualizerAutoChangeMode;
  label: string;
  description: string;
}> = [
  { id: 'off', label: 'Fixed', description: 'Keep selected template static' },
  { id: 'every-15s', label: '15s', description: 'Switch template every 15 seconds' },
  { id: 'every-30s', label: '30s', description: 'Switch template every 30 seconds' },
  { id: 'every-16-beats', label: '16 Beats', description: 'Switch template every 16 beats' },
  { id: 'every-32-beats', label: '32 Beats', description: 'Switch template every 32 beats' },
];

const VALID_AUTO_MODES = new Set<VisualizerAutoChangeMode>(
  VISUALIZER_AUTO_CHANGE_OPTIONS.map((o) => o.id)
);

export function clampVisualizerScale(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return DEFAULT_VISUALIZER_CHANGES.scale;
  }
  const clamped = Math.min(
    VISUALIZER_CHANGES_LIMITS.maxScale,
    Math.max(VISUALIZER_CHANGES_LIMITS.minScale, value)
  );
  return Number(clamped.toFixed(2));
}

export function stepVisualizerScale(currentScale: unknown, delta: number): number {
  const base = clampVisualizerScale(currentScale);
  return clampVisualizerScale(base + (Number.isFinite(delta) ? delta : 0));
}

export function clampVisualizerRotation(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return DEFAULT_VISUALIZER_CHANGES.rotationDeg;
  }
  const clamped = Math.min(
    VISUALIZER_CHANGES_LIMITS.maxRotationDeg,
    Math.max(VISUALIZER_CHANGES_LIMITS.minRotationDeg, value)
  );
  return Math.round(clamped);
}

export function clampVisualizerOpacity(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return DEFAULT_VISUALIZER_CHANGES.opacity;
  }
  const clamped = Math.min(
    VISUALIZER_CHANGES_LIMITS.maxOpacity,
    Math.max(VISUALIZER_CHANGES_LIMITS.minOpacity, value)
  );
  return Number(clamped.toFixed(2));
}

export function normalizeVisualizerChanges(
  raw: unknown,
  fallback: VisualizerChangesConfig = DEFAULT_VISUALIZER_CHANGES
): VisualizerChangesConfig {
  const safeFallback =
    fallback && typeof fallback === 'object' ? fallback : DEFAULT_VISUALIZER_CHANGES;

  if (!raw || typeof raw !== 'object') {
    return {
      autoChangeMode: VALID_AUTO_MODES.has(safeFallback.autoChangeMode)
        ? safeFallback.autoChangeMode
        : DEFAULT_VISUALIZER_CHANGES.autoChangeMode,
      scale: clampVisualizerScale(safeFallback.scale),
      rotationDeg: clampVisualizerRotation(safeFallback.rotationDeg),
      opacity: clampVisualizerOpacity(safeFallback.opacity),
    };
  }

  const candidate = raw as Partial<VisualizerChangesConfig>;
  return {
    autoChangeMode:
      typeof candidate.autoChangeMode === 'string' &&
      VALID_AUTO_MODES.has(candidate.autoChangeMode as VisualizerAutoChangeMode)
        ? (candidate.autoChangeMode as VisualizerAutoChangeMode)
        : VALID_AUTO_MODES.has(safeFallback.autoChangeMode)
          ? safeFallback.autoChangeMode
          : DEFAULT_VISUALIZER_CHANGES.autoChangeMode,
    scale:
      typeof candidate.scale === 'number' && Number.isFinite(candidate.scale)
        ? clampVisualizerScale(candidate.scale)
        : clampVisualizerScale(safeFallback.scale),
    rotationDeg:
      typeof candidate.rotationDeg === 'number' && Number.isFinite(candidate.rotationDeg)
        ? clampVisualizerRotation(candidate.rotationDeg)
        : clampVisualizerRotation(safeFallback.rotationDeg),
    opacity:
      typeof candidate.opacity === 'number' && Number.isFinite(candidate.opacity)
        ? clampVisualizerOpacity(candidate.opacity)
        : clampVisualizerOpacity(safeFallback.opacity),
  };
}

export function isDefaultVisualizerChanges(changes: VisualizerChangesConfig): boolean {
  const normalized = normalizeVisualizerChanges(changes);
  return (
    normalized.autoChangeMode === DEFAULT_VISUALIZER_CHANGES.autoChangeMode &&
    Math.abs(normalized.scale - DEFAULT_VISUALIZER_CHANGES.scale) < 0.001 &&
    normalized.rotationDeg === DEFAULT_VISUALIZER_CHANGES.rotationDeg &&
    Math.abs(normalized.opacity - DEFAULT_VISUALIZER_CHANGES.opacity) < 0.001
  );
}

/**
 * Deterministically resolves which visualizer template should render at `currentTimeSec`
 * so live stage playback, Fast Render Preview, and offline MP4 export stay synchronized.
 */
export function resolveActiveVisualizerTemplate(
  baseTemplate: VisualizerTemplateId,
  autoChangeMode: VisualizerAutoChangeMode,
  currentTimeSec: number,
  bpm: number = 120,
  beatPhaseOffsetMs: number = 0
): VisualizerTemplateId {
  if (autoChangeMode === 'off') {
    return baseTemplate;
  }

  const baseIdx = Math.max(
    0,
    VISUALIZER_TEMPLATES.findIndex((t) => t.id === baseTemplate)
  );
  const safeTime = Number.isFinite(currentTimeSec) ? Math.max(0, currentTimeSec) : 0;

  let step = 0;
  if (autoChangeMode === 'every-15s') {
    step = Math.floor(safeTime / 15);
  } else if (autoChangeMode === 'every-30s') {
    step = Math.floor(safeTime / 30);
  } else if (autoChangeMode === 'every-16-beats' || autoChangeMode === 'every-32-beats') {
    const beatsPerSwitch = autoChangeMode === 'every-16-beats' ? 16 : 32;
    const phaseInfo = computeShiftedBeatPhase(safeTime * 1000, bpm, beatPhaseOffsetMs);
    step = Math.floor(Math.max(0, phaseInfo.beatIndex) / beatsPerSwitch);
  }

  const nextIdx = (baseIdx + step) % VISUALIZER_TEMPLATES.length;
  return VISUALIZER_TEMPLATES[nextIdx].id;
}
