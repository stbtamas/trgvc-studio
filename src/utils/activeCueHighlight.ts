import type { AudioMetrics } from '../types';
import { clampPulseIntensity, PULSE_INTENSITY_LIMITS } from './beatPulseEffect';

export interface ActiveCueBeatHighlightParams {
  metrics: AudioMetrics;
  primaryHex: string;
  secondaryHex: string;
  baseTextHex?: string;
  pulseIntensity?: number;
  isPlaying?: boolean;
  reducedMotion?: boolean;
}

export interface ActiveCueBeatHighlight {
  active: boolean;
  intensity: number; // 0..1 combined beat-reactive intensity
  bannerScale: number; // 1.0 .. 1.075
  rowScale: number; // 1.0 .. 1.022
  textColor: string; // RGB color shifted across base -> primary -> secondary
  accentColor: string; // RGB badge/accent color shifted across primary -> secondary
  cardBgColor: string;
  borderColor: string;
  textShadow: string;
  boxShadow: string;
}

function parseHexRgb(hex: string, fallback: [number, number, number] = [0, 216, 255]): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  if (full.length !== 6) return fallback;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return fallback;
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function lerpRgb(
  a: [number, number, number],
  b: [number, number, number],
  t: number
): [number, number, number] {
  const k = Math.min(1, Math.max(0, t));
  return [
    Math.round(a[0] + (b[0] - a[0]) * k),
    Math.round(a[1] + (b[1] - a[1]) * k),
    Math.round(a[2] + (b[2] - a[2]) * k),
  ];
}

function toRgbCss([r, g, b]: [number, number, number]): string {
  return `rgb(${r}, ${g}, ${b})`;
}

/**
 * Computes real-time scale and color-shift highlight styling for the currently
 * active lyric cue inside LyricsPanel from AudioMetrics beat-reactive intensity.
 */
export function computeActiveCueBeatHighlight(
  params: ActiveCueBeatHighlightParams
): ActiveCueBeatHighlight {
  const {
    metrics,
    primaryHex,
    secondaryHex,
    baseTextHex = '#f5f5f8',
    pulseIntensity = PULSE_INTENSITY_LIMITS.default,
    isPlaying = true,
    reducedMotion = false,
  } = params;

  const baseRgb = parseHexRgb(baseTextHex, [245, 245, 248]);
  const primaryRgb = parseHexRgb(primaryHex, [0, 216, 255]);
  const secondaryRgb = parseHexRgb(secondaryHex, [226, 115, 238]);

  const scaleFactor = clampPulseIntensity(pulseIntensity);
  const rawPulse = Number.isFinite(metrics.beatPulse) ? Math.min(1, Math.max(0, metrics.beatPulse)) : 0;
  const beatDrive = metrics.isBeat ? Math.max(rawPulse, 1) : rawPulse;
  const bassEnergy = Number.isFinite(metrics.bass) ? Math.min(1, Math.max(0, metrics.bass)) : 0;
  const overallEnergy = Number.isFinite(metrics.overall) ? Math.min(1, Math.max(0, metrics.overall)) : 0;
  const energyBoost = bassEnergy * 0.42 + overallEnergy * 0.24;

  const combinedDrive = Math.min(1, beatDrive * 0.8 + energyBoost * 0.28);

  if (!isPlaying || scaleFactor <= 0.001 || combinedDrive <= 0.015) {
    return {
      active: false,
      intensity: 0,
      bannerScale: 1,
      rowScale: 1,
      textColor: toRgbCss(baseRgb),
      accentColor: toRgbCss(primaryRgb),
      cardBgColor: `rgba(${primaryRgb[0]}, ${primaryRgb[1]}, ${primaryRgb[2]}, 0.080)`,
      borderColor: `rgba(${primaryRgb[0]}, ${primaryRgb[1]}, ${primaryRgb[2]}, 0.650)`,
      textShadow: 'none',
      boxShadow: 'none',
    };
  }

  const intensity = Number(
    Math.min(1, combinedDrive * (0.55 + scaleFactor * 0.45)).toFixed(4)
  );

  // Color shift: base white -> bright primary palette -> secondary peak accent
  let shiftedTextRgb: [number, number, number];
  if (intensity <= 0.6) {
    const t = intensity / 0.6;
    shiftedTextRgb = lerpRgb(baseRgb, primaryRgb, t * 0.82);
  } else {
    const t = (intensity - 0.6) / 0.4;
    const primaryBright = lerpRgb(baseRgb, primaryRgb, 0.82);
    const secondaryPeak = lerpRgb(secondaryRgb, [255, 255, 255], 0.18);
    shiftedTextRgb = lerpRgb(primaryBright, secondaryPeak, t * 0.78);
  }

  const accentRgb = lerpRgb(primaryRgb, secondaryRgb, Math.max(0, (intensity - 0.35) / 0.65) * 0.85);

  const bannerScale = reducedMotion ? 1 : Number((1 + intensity * 0.075).toFixed(4));
  const rowScale = reducedMotion ? 1 : Number((1 + intensity * 0.022).toFixed(4));

  const glowAlpha = (0.2 + intensity * 0.52).toFixed(3);
  const glowRadius = (6 + intensity * 14).toFixed(1);
  const bgAlpha = (0.08 + intensity * 0.13).toFixed(3);
  const borderAlpha = (0.55 + intensity * 0.42).toFixed(3);
  const ringAlpha = (0.1 + intensity * 0.22).toFixed(3);

  return {
    active: true,
    intensity,
    bannerScale,
    rowScale,
    textColor: toRgbCss(shiftedTextRgb),
    accentColor: toRgbCss(accentRgb),
    cardBgColor: `rgba(${accentRgb[0]}, ${accentRgb[1]}, ${accentRgb[2]}, ${bgAlpha})`,
    borderColor: `rgba(${accentRgb[0]}, ${accentRgb[1]}, ${accentRgb[2]}, ${borderAlpha})`,
    textShadow: `0 0 ${glowRadius}px rgba(${accentRgb[0]}, ${accentRgb[1]}, ${accentRgb[2]}, ${glowAlpha})`,
    boxShadow: `inset 3px 0 0 rgba(${accentRgb[0]}, ${accentRgb[1]}, ${accentRgb[2]}, ${borderAlpha}), 0 0 ${(8 + intensity * 12).toFixed(1)}px rgba(${primaryRgb[0]}, ${primaryRgb[1]}, ${primaryRgb[2]}, ${ringAlpha})`,
  };
}
