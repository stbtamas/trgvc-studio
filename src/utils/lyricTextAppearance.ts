import type { LyricFontWeight, LyricTextAppearanceConfig } from '../types';

export const LYRIC_FONT_WEIGHT_OPTIONS: ReadonlyArray<{
  value: LyricFontWeight;
  label: string;
  shortLabel: string;
}> = [
  { value: 400, label: 'Regular', shortLabel: '400' },
  { value: 500, label: 'Medium', shortLabel: '500' },
  { value: 600, label: 'SemiBold', shortLabel: '600' },
  { value: 700, label: 'Bold', shortLabel: '700' },
  { value: 800, label: 'ExtraBold', shortLabel: '800' },
  { value: 900, label: 'Black', shortLabel: '900' },
];

export const LYRIC_TEXT_APPEARANCE_LIMITS = {
  minWeight: 400 as LyricFontWeight,
  maxWeight: 900 as LyricFontWeight,
  defaultWeight: 700 as LyricFontWeight,
  minLetterSpacingPx: -2,
  maxLetterSpacingPx: 12,
  stepLetterSpacingPx: 0.5,
  defaultLetterSpacingPx: 0,
  minShadowIntensity: 0,
  maxShadowIntensity: 2,
  stepShadowIntensity: 0.05,
  defaultShadowIntensity: 1,
} as const;

export const DEFAULT_LYRIC_TEXT_APPEARANCE: LyricTextAppearanceConfig = {
  fontWeight: LYRIC_TEXT_APPEARANCE_LIMITS.defaultWeight,
  letterSpacingPx: LYRIC_TEXT_APPEARANCE_LIMITS.defaultLetterSpacingPx,
  shadowIntensity: LYRIC_TEXT_APPEARANCE_LIMITS.defaultShadowIntensity,
};

const VALID_FONT_WEIGHTS = new Set<number>([400, 500, 600, 700, 800, 900]);

export function clampLyricFontWeight(
  value: unknown,
  fallback: LyricFontWeight = LYRIC_TEXT_APPEARANCE_LIMITS.defaultWeight
): LyricFontWeight {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  const rounded = Math.round(value / 100) * 100;
  const clamped = Math.min(900, Math.max(400, rounded));
  return VALID_FONT_WEIGHTS.has(clamped) ? (clamped as LyricFontWeight) : fallback;
}

export function clampLyricLetterSpacingPx(
  value: unknown,
  fallback: number = LYRIC_TEXT_APPEARANCE_LIMITS.defaultLetterSpacingPx
): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  const clamped = Math.min(
    LYRIC_TEXT_APPEARANCE_LIMITS.maxLetterSpacingPx,
    Math.max(LYRIC_TEXT_APPEARANCE_LIMITS.minLetterSpacingPx, value)
  );
  const snapped = Math.round(clamped * 2) / 2;
  return snapped === 0 ? 0 : snapped;
}

export function clampLyricShadowIntensity(
  value: unknown,
  fallback: number = LYRIC_TEXT_APPEARANCE_LIMITS.defaultShadowIntensity
): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  const clamped = Math.min(
    LYRIC_TEXT_APPEARANCE_LIMITS.maxShadowIntensity,
    Math.max(LYRIC_TEXT_APPEARANCE_LIMITS.minShadowIntensity, value)
  );
  const rounded = Number(clamped.toFixed(2));
  return rounded === 0 ? 0 : rounded;
}

export function normalizeLyricTextAppearance(
  raw?: Partial<LyricTextAppearanceConfig> | null,
  fallback: LyricTextAppearanceConfig = DEFAULT_LYRIC_TEXT_APPEARANCE
): LyricTextAppearanceConfig {
  const safeFallback: LyricTextAppearanceConfig = {
    fontWeight: clampLyricFontWeight(fallback?.fontWeight),
    letterSpacingPx: clampLyricLetterSpacingPx(fallback?.letterSpacingPx),
    shadowIntensity: clampLyricShadowIntensity(fallback?.shadowIntensity),
  };

  if (!raw || typeof raw !== 'object') {
    return safeFallback;
  }

  return {
    fontWeight: clampLyricFontWeight(raw.fontWeight, safeFallback.fontWeight),
    letterSpacingPx: clampLyricLetterSpacingPx(raw.letterSpacingPx, safeFallback.letterSpacingPx),
    shadowIntensity: clampLyricShadowIntensity(raw.shadowIntensity, safeFallback.shadowIntensity),
  };
}

export function isDefaultLyricTextAppearance(
  value?: Partial<LyricTextAppearanceConfig> | null
): boolean {
  const norm = normalizeLyricTextAppearance(value);
  return (
    norm.fontWeight === DEFAULT_LYRIC_TEXT_APPEARANCE.fontWeight &&
    Math.abs(norm.letterSpacingPx - DEFAULT_LYRIC_TEXT_APPEARANCE.letterSpacingPx) < 0.001 &&
    Math.abs(norm.shadowIntensity - DEFAULT_LYRIC_TEXT_APPEARANCE.shadowIntensity) < 0.001
  );
}

export function getLyricFontWeightLabel(weight: LyricFontWeight): string {
  return LYRIC_FONT_WEIGHT_OPTIONS.find((opt) => opt.value === weight)?.label ?? String(weight);
}

export function formatLyricLetterSpacingPx(px: number): string {
  const norm = clampLyricLetterSpacingPx(px);
  if (norm > 0) return `+${norm.toFixed(1)} px`;
  return `${norm.toFixed(1)} px`;
}

export function formatLyricShadowPct(intensity: number): string {
  const pct = Math.round(clampLyricShadowIntensity(intensity) * 100);
  return pct === 0 ? '0% (Off)' : `${pct}%`;
}

export interface ComputedLyricShadow {
  blur: number;
  alpha: number;
}

export function computeLyricShadowParams(
  baseBlurPx: number,
  baseAlpha: number,
  shadowIntensity: number,
  scale: number
): ComputedLyricShadow {
  const intensity = clampLyricShadowIntensity(shadowIntensity);
  if (intensity <= 0.001 || baseBlurPx <= 0 || baseAlpha <= 0) {
    return { blur: 0, alpha: 0 };
  }
  const blur = Number((baseBlurPx * intensity * Math.max(0.25, scale)).toFixed(2));
  const alphaBoost = intensity <= 1 ? intensity : 1 + (intensity - 1) * 0.15;
  const alpha = Number(Math.min(1, baseAlpha * alphaBoost).toFixed(3));
  return { blur, alpha };
}
