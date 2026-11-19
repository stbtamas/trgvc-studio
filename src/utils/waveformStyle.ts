import type { WaveformStyleId } from '../types';

export interface WaveformStyleDefinition {
  id: WaveformStyleId;
  label: string;
  shortLabel: string;
  description: string;
}

export const DEFAULT_WAVEFORM_STYLE: WaveformStyleId = 'auto';

export const WAVEFORM_STYLE_OPTIONS: readonly WaveformStyleDefinition[] = [
  {
    id: 'auto',
    label: 'Template Default',
    shortLabel: 'Auto',
    description: 'Uses each visualizer template’s native audio amplitude geometry.',
  },
  {
    id: 'line',
    label: 'Line',
    shortLabel: 'Line',
    description: 'Continuous smooth Bezier oscilloscope line sculpted by live audio amplitude.',
  },
  {
    id: 'bars',
    label: 'Bars',
    shortLabel: 'Bars',
    description: 'Symmetric vertical amplitude columns with glowing peak caps.',
  },
  {
    id: 'circular',
    label: 'Circular',
    shortLabel: 'Circular',
    description: 'Open-center radial waveform loop expanding outward with audio amplitude.',
  },
  {
    id: 'particles',
    label: 'Particle Stream',
    shortLabel: 'Particles',
    description: 'Luminous particle ribbon streaming across the stage with amplitude turbulence.',
  },
] as const;

const VALID_WAVEFORM_STYLES = new Set<WaveformStyleId>([
  'auto',
  'line',
  'bars',
  'circular',
  'particles',
]);

export function normalizeWaveformStyle(
  value: unknown,
  fallback: WaveformStyleId = DEFAULT_WAVEFORM_STYLE
): WaveformStyleId {
  if (typeof value === 'string' && VALID_WAVEFORM_STYLES.has(value as WaveformStyleId)) {
    return value as WaveformStyleId;
  }
  return fallback;
}

export function getWaveformStyleMeta(id: WaveformStyleId): WaveformStyleDefinition {
  return (
    WAVEFORM_STYLE_OPTIONS.find((opt) => opt.id === id) ?? WAVEFORM_STYLE_OPTIONS[0]
  );
}

export interface WaveformAmplitudeSample {
  /** Signed normalized amplitude in [-1, 1] */
  signed: number;
  /** Unsigned normalized magnitude in [0, 1] */
  magnitude: number;
  /** Normalized horizontal / angular index in [0, 1] */
  t: number;
}

/**
 * Extracts smooth, normalized audio amplitude samples from time-domain PCM data
 * blended with frequency-bin energy and a graceful idle sine fallback when paused.
 */
export function sampleWaveformAmplitudes(
  timeDomainData: Uint8Array,
  frequencyData: Uint8Array,
  sampleCount: number,
  idleWave: number,
  currentTimeSec: number
): WaveformAmplitudeSample[] {
  const count = Math.max(8, Math.min(256, Math.round(sampleCount)));
  const tdLen = timeDomainData.length;
  const freqLen = frequencyData.length;
  const rawSigned = new Float32Array(count);
  const rawMag = new Float32Array(count);

  let maxTdDeviation = 0;
  for (let i = 0; i < tdLen; i += 4) {
    const dev = Math.abs((timeDomainData[i] - 128) / 128);
    if (dev > maxTdDeviation) maxTdDeviation = dev;
  }
  const hasLiveTimeDomain = tdLen > 0 && maxTdDeviation > 0.012;

  for (let i = 0; i < count; i++) {
    const t = count > 1 ? i / (count - 1) : 0;
    const freqIdx = freqLen > 0 ? Math.min(freqLen - 1, Math.floor(Math.pow(t, 1.35) * (freqLen * 0.65))) : 0;
    const freqEnergy = freqLen > 0 ? frequencyData[freqIdx] / 255 : 0;

    let signed: number;
    if (hasLiveTimeDomain) {
      const tdIdx = Math.min(tdLen - 1, Math.floor(t * (tdLen - 1)));
      const tdVal = (timeDomainData[tdIdx] - 128) / 128;
      // Blend live PCM oscillation with subtle harmonic boost so quiet passages stay expressive
      const harmonicLift = Math.sin(t * Math.PI * 6 + currentTimeSec * 4.5) * freqEnergy * 0.28;
      signed = tdVal * 1.35 + harmonicLift;
    } else {
      const waveA = Math.sin(t * Math.PI * 4.0 + currentTimeSec * 2.8);
      const waveB = Math.sin(t * Math.PI * 9.0 - currentTimeSec * 4.1) * 0.45;
      const env = 0.35 + 0.65 * Math.sin(t * Math.PI);
      const energy = Math.max(idleWave * 1.15, freqEnergy * 0.9);
      signed = (waveA * 0.72 + waveB * 0.28) * energy * env;
    }

    const clampedSigned = Math.max(-1, Math.min(1, signed));
    const magnitude = Math.max(
      Math.min(1, Math.abs(clampedSigned)),
      Math.min(1, freqEnergy * 0.72 + idleWave * 0.35)
    );
    rawSigned[i] = clampedSigned;
    rawMag[i] = magnitude;
  }

  // 3-tap Gaussian smoothing pass for silky studio curves without jagged pixel noise
  const out: WaveformAmplitudeSample[] = new Array(count);
  for (let i = 0; i < count; i++) {
    const prev = Math.max(0, i - 1);
    const next = Math.min(count - 1, i + 1);
    const s = Math.max(-1, Math.min(1, rawSigned[prev] * 0.22 + rawSigned[i] * 0.56 + rawSigned[next] * 0.22));
    const m = Math.max(0, Math.min(1, rawMag[prev] * 0.22 + rawMag[i] * 0.56 + rawMag[next] * 0.22));
    out[i] = {
      signed: Number(s.toFixed(4)),
      magnitude: Number(m.toFixed(4)),
      t: count > 1 ? i / (count - 1) : 0,
    };
  }
  return out;
}

export interface LineWaveformPoint {
  x: number;
  y: number;
  amplitude: number;
}

export function buildLineWaveformPoints(
  samples: readonly WaveformAmplitudeSample[],
  width: number,
  centerY: number,
  maxAmplitudePx: number,
  horizontalMarginRatio = 0.07
): LineWaveformPoint[] {
  const marginX = width * horizontalMarginRatio;
  const usableW = Math.max(1, width - marginX * 2);
  return samples.map((sample) => {
    // Taper gently at the left/right edges so the ribbon frames cleanly inside the stage
    const edgeTaper = Math.pow(Math.sin(sample.t * Math.PI), 0.35);
    const x = marginX + sample.t * usableW;
    const y = centerY + sample.signed * maxAmplitudePx * edgeTaper;
    return { x, y, amplitude: sample.magnitude * edgeTaper };
  });
}

export interface BarWaveformRect {
  x: number;
  y: number;
  width: number;
  height: number;
  intensity: number;
  capY: number;
}

export function buildBarsWaveformRects(
  samples: readonly WaveformAmplitudeSample[],
  width: number,
  centerY: number,
  maxHalfHeightPx: number,
  horizontalMarginRatio = 0.09
): BarWaveformRect[] {
  const count = Math.max(1, samples.length);
  const marginX = width * horizontalMarginRatio;
  const usableW = Math.max(1, width - marginX * 2);
  const slotW = usableW / count;
  const barW = Math.max(2.5, slotW * 0.62);

  return samples.map((sample, idx) => {
    const edgeTaper = 0.45 + 0.55 * Math.sin(sample.t * Math.PI);
    const intensity = Math.max(0.06, Math.min(1, sample.magnitude * edgeTaper));
    const halfH = Math.max(4, intensity * maxHalfHeightPx);
    const x = marginX + idx * slotW + (slotW - barW) * 0.5;
    const y = centerY - halfH;
    return {
      x,
      y,
      width: barW,
      height: halfH * 2,
      intensity,
      capY: y - Math.max(4, barW * 0.65),
    };
  });
}

export interface CircularWaveformPoint {
  x: number;
  y: number;
  angle: number;
  radius: number;
  amplitude: number;
}

/**
 * Generates an open-center circular waveform loop where audio amplitude expands
 * radially outward from `baseRadius` without intruding into the center aperture.
 */
export function buildCircularWaveformPoints(
  samples: readonly WaveformAmplitudeSample[],
  cx: number,
  cy: number,
  baseRadius: number,
  maxDisplacementPx: number,
  currentTimeSec: number
): CircularWaveformPoint[] {
  const count = Math.max(8, samples.length);
  const rotation = currentTimeSec * 0.22;
  const points: CircularWaveformPoint[] = [];

  for (let i = 0; i < count; i++) {
    // Mirror halfway around the circle so seam at 0 / 2π is perfectly continuous
    const mirrorIdx = i < count / 2 ? i * 2 : (count - 1 - i) * 2;
    const sample = samples[Math.min(samples.length - 1, Math.max(0, mirrorIdx))];
    const angle = (i / count) * Math.PI * 2 - Math.PI / 2 + rotation;
    const outward = sample.magnitude * maxDisplacementPx + Math.max(0, sample.signed) * maxDisplacementPx * 0.25;
    const radius = Math.max(baseRadius * 0.96, baseRadius + outward);
    points.push({
      x: cx + Math.cos(angle) * radius,
      y: cy + Math.sin(angle) * radius,
      angle,
      radius,
      amplitude: sample.magnitude,
    });
  }

  return points;
}

export interface ParticleStreamNode {
  x: number;
  y: number;
  radius: number;
  alpha: number;
  streakLength: number;
  useSecondary: boolean;
}

/**
 * Generates deterministic, amplitude-sculpted particle stream coordinates flowing smoothly
 * left-to-right across the canvas with beat-reactive luminance and vertical dispersion.
 */
export function buildParticleStreamNodes(
  samples: readonly WaveformAmplitudeSample[],
  width: number,
  centerY: number,
  maxAmplitudePx: number,
  currentTimeSec: number,
  beatPulse: number,
  layers = 3
): ParticleStreamNode[] {
  const nodes: ParticleStreamNode[] = [];
  const safePulse = Math.max(0, Math.min(1, Number.isFinite(beatPulse) ? beatPulse : 0));
  const marginX = width * 0.05;
  const usableW = Math.max(1, width - marginX * 2);
  const count = samples.length;

  for (let layer = 0; layer < layers; layer++) {
    const speed = 0.08 + layer * 0.055;
    const phaseOffset = layer * 0.31;
    const layerSpread = layer === 0 ? 1.0 : layer === 1 ? 0.62 : 1.32;

    for (let i = 0; i < count; i++) {
      const baseT = count > 1 ? i / (count - 1) : 0;
      const flowT = (baseT + currentTimeSec * speed + phaseOffset) % 1;
      const sampleIdx = Math.min(count - 1, Math.floor(flowT * (count - 1)));
      const sample = samples[sampleIdx];
      const edgeFade = Math.sin(flowT * Math.PI);

      // Deterministic organic vertical offset seeded by particle index & layer
      const hash = Math.sin((i + 1) * 12.9898 + (layer + 1) * 78.233) * 43758.5453;
      const jitter = (hash - Math.floor(hash) - 0.5) * 2; // [-1, 1]

      const ribbonY = sample.signed * maxAmplitudePx * 0.78 * edgeFade;
      const turbulenceY = jitter * (10 + sample.magnitude * maxAmplitudePx * 0.42 * layerSpread) * edgeFade;
      const x = marginX + flowT * usableW;
      const y = centerY + ribbonY + turbulenceY;

      const radius = Math.max(
        1.2,
        (1.6 + sample.magnitude * 4.4 + safePulse * 1.8) * (layer === 0 ? 1.0 : layer === 1 ? 0.78 : 0.62)
      );
      const alpha = Math.max(
        0.08,
        Math.min(0.95, (0.28 + sample.magnitude * 0.62 + safePulse * 0.14) * edgeFade)
      );
      const streakLength = Math.max(
        3,
        (6 + sample.magnitude * 26 + safePulse * 12) * (layer === 0 ? 1.15 : 0.85)
      );

      nodes.push({
        x,
        y,
        radius,
        alpha,
        streakLength,
        useSecondary: (i + layer) % 3 === 0,
      });
    }
  }

  return nodes;
}
