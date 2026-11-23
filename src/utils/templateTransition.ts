import { VISUALIZER_TEMPLATES } from '../constants/presets';
import type {
  TemplateTransitionConfig,
  TemplateTransitionType,
  VisualizerAutoChangeMode,
  VisualizerTemplateId,
} from '../types';
import { computeShiftedBeatPhase } from './beatAlignment';

export const TEMPLATE_TRANSITION_LIMITS = {
  minDurationSec: 0.15,
  maxDurationSec: 2.5,
  stepSec: 0.05,
  defaultDurationSec: 0.6,
} as const;

export const TEMPLATE_TRANSITION_DURATION_PRESETS: readonly number[] = [
  0.3,
  0.6,
  1.0,
  1.8,
] as const;

export const DEFAULT_TEMPLATE_TRANSITION: TemplateTransitionConfig = {
  type: 'fade',
  durationSec: TEMPLATE_TRANSITION_LIMITS.defaultDurationSec,
};

export interface TemplateTransitionOption {
  id: TemplateTransitionType;
  label: string;
  shortLabel: string;
  description: string;
}

export const TEMPLATE_TRANSITION_OPTIONS: readonly TemplateTransitionOption[] = [
  {
    id: 'none',
    label: 'Instant Cut',
    shortLabel: 'Cut',
    description: 'Switch immediately to the new visualizer template with no transition.',
  },
  {
    id: 'fade',
    label: 'Crossfade',
    shortLabel: 'Fade',
    description: 'Smoothly dissolve from the previous template into the next.',
  },
  {
    id: 'zoom',
    label: 'Zoom Morph',
    shortLabel: 'Zoom',
    description: 'Expand the outgoing template away while the incoming template zooms into focus.',
  },
  {
    id: 'slide',
    label: 'Stage Slide',
    shortLabel: 'Slide',
    description: 'Glide the outgoing template off stage as the incoming template slides in.',
  },
] as const;

const VALID_TRANSITION_TYPES = new Set<TemplateTransitionType>(
  TEMPLATE_TRANSITION_OPTIONS.map((o) => o.id)
);

export interface ActiveTemplateTransition {
  fromTemplate: VisualizerTemplateId;
  toTemplate: VisualizerTemplateId;
  type: TemplateTransitionType;
  /** Normalized linear progress in [0, 1]. */
  progress: number;
  /** +1 slides forward (right-to-left incoming), -1 slides backward (left-to-right incoming). */
  direction?: 1 | -1;
}

export interface TransitionLayerTransform {
  alpha: number;
  scale: number;
  translateX: number;
  translateY: number;
}

export interface TransitionCompositePlan {
  active: boolean;
  easedProgress: number;
  outgoing: TransitionLayerTransform;
  incoming: TransitionLayerTransform;
}

export function clampTemplateTransitionDuration(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return TEMPLATE_TRANSITION_LIMITS.defaultDurationSec;
  }
  const clamped = Math.min(
    TEMPLATE_TRANSITION_LIMITS.maxDurationSec,
    Math.max(TEMPLATE_TRANSITION_LIMITS.minDurationSec, value)
  );
  return Number(clamped.toFixed(2));
}

export function normalizeTemplateTransitionType(
  value: unknown,
  fallback: TemplateTransitionType = DEFAULT_TEMPLATE_TRANSITION.type
): TemplateTransitionType {
  if (typeof value === 'string' && VALID_TRANSITION_TYPES.has(value as TemplateTransitionType)) {
    return value as TemplateTransitionType;
  }
  return VALID_TRANSITION_TYPES.has(fallback) ? fallback : DEFAULT_TEMPLATE_TRANSITION.type;
}

export function normalizeTemplateTransition(
  raw: unknown,
  fallback: TemplateTransitionConfig = DEFAULT_TEMPLATE_TRANSITION
): TemplateTransitionConfig {
  const safeFallback: TemplateTransitionConfig =
    fallback && typeof fallback === 'object'
      ? {
          type: normalizeTemplateTransitionType(fallback.type, DEFAULT_TEMPLATE_TRANSITION.type),
          durationSec: clampTemplateTransitionDuration(fallback.durationSec),
        }
      : { ...DEFAULT_TEMPLATE_TRANSITION };

  if (!raw || typeof raw !== 'object') {
    return safeFallback;
  }

  const candidate = raw as Partial<TemplateTransitionConfig>;
  return {
    type: normalizeTemplateTransitionType(candidate.type, safeFallback.type),
    durationSec:
      typeof candidate.durationSec === 'number' && Number.isFinite(candidate.durationSec)
        ? clampTemplateTransitionDuration(candidate.durationSec)
        : safeFallback.durationSec,
  };
}

export function isDefaultTemplateTransition(config: TemplateTransitionConfig | undefined): boolean {
  const normalized = normalizeTemplateTransition(config);
  return (
    normalized.type === DEFAULT_TEMPLATE_TRANSITION.type &&
    Math.abs(normalized.durationSec - DEFAULT_TEMPLATE_TRANSITION.durationSec) < 0.005
  );
}

export function formatTransitionDuration(durationSec: number): string {
  const clamped = clampTemplateTransitionDuration(durationSec);
  return `${clamped.toFixed(2).replace(/0$/, '')}s`;
}

export function getTemplateTransitionOption(type: TemplateTransitionType): TemplateTransitionOption {
  return (
    TEMPLATE_TRANSITION_OPTIONS.find((opt) => opt.id === type) ?? TEMPLATE_TRANSITION_OPTIONS[1]
  );
}

export function getSlideDirectionForTemplates(
  fromTemplate: VisualizerTemplateId,
  toTemplate: VisualizerTemplateId
): 1 | -1 {
  const fromIdx = VISUALIZER_TEMPLATES.findIndex((t) => t.id === fromTemplate);
  const toIdx = VISUALIZER_TEMPLATES.findIndex((t) => t.id === toTemplate);
  if (fromIdx < 0 || toIdx < 0 || toIdx === fromIdx) return 1;
  return toIdx > fromIdx ? 1 : -1;
}

export function getNeighborTemplateId(currentTemplate: VisualizerTemplateId): VisualizerTemplateId {
  const idx = VISUALIZER_TEMPLATES.findIndex((t) => t.id === currentTemplate);
  if (idx < 0) return VISUALIZER_TEMPLATES[1]?.id ?? 'spectrum-bars';
  return VISUALIZER_TEMPLATES[(idx + 1) % VISUALIZER_TEMPLATES.length].id;
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function clampUnit(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

/**
 * Computes per-layer alpha, scale, and translation transforms for compositing an outgoing
 * and incoming visualizer template frame cleanly at normalized progress `t` in [0, 1].
 */
export function computeTransitionLayerStates(
  type: TemplateTransitionType,
  rawProgress: number,
  width: number,
  height: number,
  direction: 1 | -1 = 1
): TransitionCompositePlan {
  const t = clampUnit(rawProgress);
  const safeWidth = Number.isFinite(width) && width > 0 ? width : 1280;
  void height;

  if (type === 'none' || t >= 0.999) {
    return {
      active: false,
      easedProgress: 1,
      outgoing: { alpha: 0, scale: 1, translateX: 0, translateY: 0 },
      incoming: { alpha: 1, scale: 1, translateX: 0, translateY: 0 },
    };
  }

  if (t <= 0.001) {
    const dir = direction === -1 ? -1 : 1;
    return {
      active: true,
      easedProgress: 0,
      outgoing: { alpha: 1, scale: 1, translateX: 0, translateY: 0 },
      incoming: {
        alpha: 0,
        scale: type === 'zoom' ? 0.68 : 1,
        translateX: type === 'slide' ? dir * safeWidth * 0.68 : 0,
        translateY: 0,
      },
    };
  }

  const eased = easeInOutCubic(t);
  const easedOut = easeOutCubic(t);

  if (type === 'fade') {
    return {
      active: true,
      easedProgress: eased,
      outgoing: {
        alpha: clampUnit(1 - eased),
        scale: 1,
        translateX: 0,
        translateY: 0,
      },
      incoming: {
        alpha: clampUnit(eased),
        scale: 1,
        translateX: 0,
        translateY: 0,
      },
    };
  }

  if (type === 'zoom') {
    return {
      active: true,
      easedProgress: eased,
      outgoing: {
        alpha: clampUnit(1 - easedOut * 1.12),
        scale: Number((1 + 0.36 * eased).toFixed(4)),
        translateX: 0,
        translateY: 0,
      },
      incoming: {
        alpha: clampUnit(eased * 1.08),
        scale: Number((0.68 + 0.32 * easedOut).toFixed(4)),
        translateX: 0,
        translateY: 0,
      },
    };
  }

  // Slide transition: outgoing glides off-stage as incoming glides in from opposite side
  const dir = direction === -1 ? -1 : 1;
  const travelPx = safeWidth * 0.68;
  return {
    active: true,
    easedProgress: eased,
    outgoing: {
      alpha: clampUnit(1 - eased * 1.05),
      scale: 1,
      translateX: Number((-dir * travelPx * eased).toFixed(2)),
      translateY: 0,
    },
    incoming: {
      alpha: clampUnit(eased * 1.15),
      scale: 1,
      translateX: Number((dir * travelPx * (1 - eased)).toFixed(2)),
      translateY: 0,
    },
  };
}

/**
 * Deterministically computes an active template transition when Auto-Switch mode is enabled,
 * ensuring live playback, Preview Export, and multi-worker MP4/WebM/MOV exports render identical
 * fade, zoom, or slide transitions across every template boundary.
 */
export function resolveAutoChangeTransition(params: {
  baseTemplate: VisualizerTemplateId;
  autoChangeMode: VisualizerAutoChangeMode;
  currentTimeSec: number;
  bpm?: number;
  beatPhaseOffsetMs?: number;
  transition: TemplateTransitionConfig | undefined;
}): ActiveTemplateTransition | null {
  const {
    baseTemplate,
    autoChangeMode,
    currentTimeSec,
    bpm = 120,
    beatPhaseOffsetMs = 0,
    transition,
  } = params;

  if (autoChangeMode === 'off') return null;

  const normalized = normalizeTemplateTransition(transition);
  if (normalized.type === 'none') return null;

  const safeTime = Number.isFinite(currentTimeSec) ? Math.max(0, currentTimeSec) : 0;
  const safeBpm = Number.isFinite(bpm) && bpm > 0 ? bpm : 120;
  const baseIdx = Math.max(
    0,
    VISUALIZER_TEMPLATES.findIndex((t) => t.id === baseTemplate)
  );

  let step = 0;
  let elapsedInStepSec = 0;
  let intervalSec = 15;

  if (autoChangeMode === 'every-15s' || autoChangeMode === 'every-30s') {
    intervalSec = autoChangeMode === 'every-15s' ? 15 : 30;
    step = Math.floor(safeTime / intervalSec);
    elapsedInStepSec = safeTime - step * intervalSec;
  } else {
    const beatsPerSwitch = autoChangeMode === 'every-16-beats' ? 16 : 32;
    const beatSec = 60 / safeBpm;
    intervalSec = beatsPerSwitch * beatSec;
    const phaseInfo = computeShiftedBeatPhase(safeTime * 1000, safeBpm, beatPhaseOffsetMs);
    const totalBeats = Math.max(0, phaseInfo.beatIndex) + clampUnit(phaseInfo.phase);
    step = Math.floor(Math.max(0, phaseInfo.beatIndex) / beatsPerSwitch);
    const beatsIntoStep = Math.max(0, totalBeats - step * beatsPerSwitch);
    elapsedInStepSec = beatsIntoStep * beatSec;
  }

  if (step <= 0) return null;

  // Never let a transition run longer than 45% of the switch interval
  const effectiveDurationSec = Math.min(normalized.durationSec, intervalSec * 0.45);
  if (effectiveDurationSec <= 0.01 || elapsedInStepSec >= effectiveDurationSec) {
    return null;
  }

  const fromIdx = (baseIdx + step - 1) % VISUALIZER_TEMPLATES.length;
  const toIdx = (baseIdx + step) % VISUALIZER_TEMPLATES.length;
  const fromTemplate = VISUALIZER_TEMPLATES[fromIdx].id;
  const toTemplate = VISUALIZER_TEMPLATES[toIdx].id;
  if (fromTemplate === toTemplate) return null;

  return {
    fromTemplate,
    toTemplate,
    type: normalized.type,
    progress: clampUnit(elapsedInStepSec / effectiveDurationSec),
    direction: 1,
  };
}
