import type {
  AudioMetrics,
  BeatFadeConfig,
  BeatFadeMode,
  BeatFadeScope,
  LyricCue,
} from '../types';
import { sortLyricCues } from './lyrics';

export const BEAT_FADE_LIMITS = {
  minDepth: 0.1,
  maxDepth: 0.85,
  defaultDepth: 0.45,
  stepDepth: 0.05,
  minReleaseMs: 80,
  maxReleaseMs: 600,
  defaultReleaseMs: 220,
  stepReleaseMs: 10,
} as const;

export const DEFAULT_BEAT_FADE: BeatFadeConfig = {
  enabled: false,
  mode: 'both',
  scope: 'lyric-transitions',
  depth: BEAT_FADE_LIMITS.defaultDepth,
  releaseMs: BEAT_FADE_LIMITS.defaultReleaseMs,
};

export const BEAT_FADE_MODES: readonly {
  id: BeatFadeMode;
  label: string;
  shortLabel: string;
  description: string;
}[] = [
  {
    id: 'volume-duck',
    label: 'Volume Duck',
    shortLabel: 'Duck',
    description: 'Automatically ducks audio output level on each detected kick drum.',
  },
  {
    id: 'visual-opacity',
    label: 'Visual Opacity',
    shortLabel: 'Opacity',
    description: 'Applies smooth kick-synced opacity dips to stage visuals and lyric cross-fades.',
  },
  {
    id: 'both',
    label: 'Duck + Opacity',
    shortLabel: 'Both',
    description: 'Synchronizes both audio volume ducking and visual opacity transitions to the kick.',
  },
] as const;

export const BEAT_FADE_SCOPES: readonly {
  id: BeatFadeScope;
  label: string;
  description: string;
}[] = [
  {
    id: 'lyric-transitions',
    label: 'Lyric Transitions',
    description: 'Focuses kick-synced fading around lyric segment boundaries and gaps.',
  },
  {
    id: 'every-kick',
    label: 'Every Kick',
    description: 'Applies continuous rhythmic sidechain ducking and fading on every kick hit.',
  },
] as const;

export function clampBeatFadeDepth(value: number): number {
  if (!Number.isFinite(value)) return BEAT_FADE_LIMITS.defaultDepth;
  const clamped = Math.min(BEAT_FADE_LIMITS.maxDepth, Math.max(BEAT_FADE_LIMITS.minDepth, value));
  return Number(clamped.toFixed(2));
}

export function clampBeatFadeReleaseMs(value: number): number {
  if (!Number.isFinite(value)) return BEAT_FADE_LIMITS.defaultReleaseMs;
  const clamped = Math.min(
    BEAT_FADE_LIMITS.maxReleaseMs,
    Math.max(BEAT_FADE_LIMITS.minReleaseMs, Math.round(value))
  );
  return clamped;
}

export function normalizeBeatFadeMode(value: unknown): BeatFadeMode {
  if (value === 'volume-duck' || value === 'visual-opacity' || value === 'both') {
    return value;
  }
  return DEFAULT_BEAT_FADE.mode;
}

export function normalizeBeatFadeScope(value: unknown): BeatFadeScope {
  if (value === 'lyric-transitions' || value === 'every-kick') {
    return value;
  }
  return DEFAULT_BEAT_FADE.scope;
}

export function normalizeBeatFadeConfig(
  base?: Partial<BeatFadeConfig> | null,
  patch?: Partial<BeatFadeConfig> | null
): BeatFadeConfig {
  const merged = {
    ...DEFAULT_BEAT_FADE,
    ...(base && typeof base === 'object' ? base : {}),
    ...(patch && typeof patch === 'object' ? patch : {}),
  };

  return {
    enabled: Boolean(merged.enabled),
    mode: normalizeBeatFadeMode(merged.mode),
    scope: normalizeBeatFadeScope(merged.scope),
    depth: clampBeatFadeDepth(merged.depth),
    releaseMs: clampBeatFadeReleaseMs(merged.releaseMs),
  };
}

export function isDefaultBeatFade(config?: Partial<BeatFadeConfig> | null): boolean {
  const normalized = normalizeBeatFadeConfig(config);
  return (
    normalized.enabled === DEFAULT_BEAT_FADE.enabled &&
    normalized.mode === DEFAULT_BEAT_FADE.mode &&
    normalized.scope === DEFAULT_BEAT_FADE.scope &&
    Math.abs(normalized.depth - DEFAULT_BEAT_FADE.depth) <= 0.001 &&
    normalized.releaseMs === DEFAULT_BEAT_FADE.releaseMs
  );
}

/**
 * Computes a smooth proximity weight (0..1) indicating whether `currentTime`
 * sits inside or adjacent to a lyric segment transition (cue start, cue end,
 * or inter-cue gap).
 */
export function computeLyricTransitionWeight(
  cues: readonly LyricCue[],
  currentTime: number,
  options?: {
    coreWindowSec?: number;
    featherWindowSec?: number;
    maxGapBridgeSec?: number;
  }
): number {
  if (!cues || cues.length === 0 || !Number.isFinite(currentTime)) {
    return 0;
  }

  const coreSec = options?.coreWindowSec ?? 0.34;
  const featherSec = options?.featherWindowSec ?? 0.42;
  const maxGapBridgeSec = options?.maxGapBridgeSec ?? 1.4;
  const sorted = sortLyricCues([...cues]);

  let maxWeight = 0;

  for (let i = 0; i < sorted.length; i++) {
    const cue = sorted[i];
    const startDist = Math.abs(currentTime - cue.startTime);
    const endDist = Math.abs(currentTime - cue.endTime);
    const nearestEdge = Math.min(startDist, endDist);

    if (nearestEdge <= coreSec) {
      return 1;
    }

    if (nearestEdge < coreSec + featherSec) {
      const t = (nearestEdge - coreSec) / featherSec;
      const cosineWeight = 0.5 * (1 + Math.cos(Math.PI * t));
      if (cosineWeight > maxWeight) {
        maxWeight = cosineWeight;
      }
    }

    // Bridge inter-cue gaps smoothly so transitions between consecutive lyric segments stay seamless
    if (i + 1 < sorted.length) {
      const nextCue = sorted[i + 1];
      const gapLen = nextCue.startTime - cue.endTime;
      if (
        gapLen > 0 &&
        gapLen <= maxGapBridgeSec &&
        currentTime >= cue.endTime &&
        currentTime <= nextCue.startTime
      ) {
        return 1;
      }
    }
  }

  return Number(Math.min(1, Math.max(0, maxWeight)).toFixed(4));
}

export interface BeatFadeEnvelope {
  enabled: boolean;
  active: boolean;
  isKick: boolean;
  kickStrength: number; // 0..1 release-shaped kick envelope
  transitionWeight: number; // 0..1 scope weight
  fadeAmount: number; // 0..depth effective attenuation
  audioGainMultiplier: number; // 0.15..1.0 linear gain multiplier for Web Audio ducking
  audioDuckDb: number; // <= 0 dB reduction
  visualOpacityMultiplier: number; // 0.15..1.0 stage visualizer opacity multiplier
  lyricOpacityMultiplier: number; // 0.25..1.0 lyric transition opacity modulation
  releaseTimeConstantSec: number; // Web Audio setTargetAtTime time constant
}

const NEUTRAL_ENVELOPE: BeatFadeEnvelope = {
  enabled: false,
  active: false,
  isKick: false,
  kickStrength: 0,
  transitionWeight: 0,
  fadeAmount: 0,
  audioGainMultiplier: 1,
  audioDuckDb: 0,
  visualOpacityMultiplier: 1,
  lyricOpacityMultiplier: 1,
  releaseTimeConstantSec: 0.04,
};

/**
 * Computes kick-synchronized volume ducking and visual opacity transition values
 * from current beat detector metrics, Beat-Fade configuration, and lyric timeline.
 */
export function computeBeatFadeEnvelope(params: {
  config?: Partial<BeatFadeConfig> | null;
  metrics: Pick<AudioMetrics, 'isBeat' | 'beatPulse' | 'isKick' | 'kickPulse' | 'bass'>;
  cues: readonly LyricCue[];
  currentTime: number;
}): BeatFadeEnvelope {
  const cfg = normalizeBeatFadeConfig(params.config);
  if (!cfg.enabled) {
    return NEUTRAL_ENVELOPE;
  }

  const rawKickPulse =
    typeof params.metrics.kickPulse === 'number' && Number.isFinite(params.metrics.kickPulse)
      ? Math.min(1, Math.max(0, params.metrics.kickPulse))
      : Math.min(1, Math.max(0, Number.isFinite(params.metrics.beatPulse) ? params.metrics.beatPulse : 0));

  const isKick = Boolean(
    typeof params.metrics.isKick === 'boolean' ? params.metrics.isKick : params.metrics.isBeat
  );

  // Release time shapes how rapidly the kick pulse recovers back to unity:
  // shorter release (80ms) -> sharper curve (exponent > 1); longer release (600ms) -> fuller sustain (exponent < 1)
  const releaseNorm =
    (cfg.releaseMs - BEAT_FADE_LIMITS.minReleaseMs) /
    (BEAT_FADE_LIMITS.maxReleaseMs - BEAT_FADE_LIMITS.minReleaseMs);
  const curveExponent = 1.65 - releaseNorm * 1.1; // 1.65 at 80ms down to 0.55 at 600ms
  const shapedKick = isKick ? 1 : rawKickPulse > 0.004 ? Math.pow(rawKickPulse, curveExponent) : 0;

  const transitionWeight =
    cfg.scope === 'every-kick'
      ? 1
      : computeLyricTransitionWeight(params.cues, params.currentTime);

  const fadeAmount = Number((shapedKick * transitionWeight * cfg.depth).toFixed(4));
  const active = fadeAmount > 0.005;

  const applyVolumeDuck = cfg.mode === 'volume-duck' || cfg.mode === 'both';
  const applyVisualOpacity = cfg.mode === 'visual-opacity' || cfg.mode === 'both';

  // Perceptual audio ducking curve (keep floor at >= 0.15 so audio never hard-mutes abruptly)
  const audioGainMultiplier = applyVolumeDuck
    ? Number(Math.max(0.15, Math.min(1, 1 - fadeAmount)).toFixed(4))
    : 1;
  const audioDuckDb =
    audioGainMultiplier < 0.999
      ? Number((20 * Math.log10(audioGainMultiplier)).toFixed(1))
      : 0;

  // Visual stage opacity dip synchronized to kick hits
  const visualOpacityMultiplier = applyVisualOpacity
    ? Number(Math.max(0.15, Math.min(1, 1 - fadeAmount)).toFixed(4))
    : 1;

  // Gentler opacity modulation on lyric overlays during transitions so text stays legible while breathing on the kick
  const lyricOpacityMultiplier = applyVisualOpacity
    ? Number(Math.max(0.28, Math.min(1, 1 - fadeAmount * 0.72)).toFixed(4))
    : 1;

  // Web Audio smoothing time constant: snappy attack on kick onset, musical release on recovery
  const releaseTimeConstantSec = isKick
    ? 0.008
    : Number(Math.max(0.018, (cfg.releaseMs / 1000) * 0.22).toFixed(4));

  return {
    enabled: true,
    active,
    isKick,
    kickStrength: Number(shapedKick.toFixed(4)),
    transitionWeight,
    fadeAmount,
    audioGainMultiplier,
    audioDuckDb,
    visualOpacityMultiplier,
    lyricOpacityMultiplier,
    releaseTimeConstantSec,
  };
}

export function formatBeatFadeSummary(config?: Partial<BeatFadeConfig> | null): string {
  const cfg = normalizeBeatFadeConfig(config);
  if (!cfg.enabled) return 'Off';
  const modeMeta = BEAT_FADE_MODES.find((m) => m.id === cfg.mode);
  return `${modeMeta?.shortLabel ?? 'Fade'} ${Math.round(cfg.depth * 100)}%`;
}

export function depthToApproxDuckDb(depth: number): number {
  const linear = Math.max(0.15, 1 - clampBeatFadeDepth(depth));
  return Number((20 * Math.log10(linear)).toFixed(1));
}
