export type TimeSignatureId = '4/4' | '3/4' | '6/8' | '2/4';

export type ReferenceTonePresetId = 'a440' | 'cal1k' | 'sub100' | 'pink-noise';

export interface ReferenceTonePreset {
  id: ReferenceTonePresetId;
  label: string;
  description: string;
  frequencyHz: number | null;
  defaultDb: number;
}

export const REFERENCE_TONE_PRESETS: ReferenceTonePreset[] = [
  {
    id: 'a440',
    label: 'A440 Hz Tuning',
    description: 'Concert pitch sine reference for vocal & instrument tuning',
    frequencyHz: 440,
    defaultDb: -18,
  },
  {
    id: 'cal1k',
    label: '1 kHz Calibration (-18 dBFS)',
    description: 'Standard EBU/SMPTE metering & gain-staging sine reference',
    frequencyHz: 1000,
    defaultDb: -18,
  },
  {
    id: 'sub100',
    label: '100 Hz Sub-Bass Check',
    description: 'Low-end monitor & subwoofer alignment sine tone',
    frequencyHz: 100,
    defaultDb: -16,
  },
  {
    id: 'pink-noise',
    label: 'Pink Noise (-20 dBFS)',
    description: 'Equal-energy-per-octave acoustic room & headphone check',
    frequencyHz: null,
    defaultDb: -20,
  },
];

export function clampMetronomeBpm(bpm: number): number {
  if (!Number.isFinite(bpm)) return 120;
  return Math.max(40, Math.min(240, Math.round(bpm)));
}

export function getBeatsPerBar(signature: TimeSignatureId): number {
  switch (signature) {
    case '3/4':
      return 3;
    case '6/8':
      return 6;
    case '2/4':
      return 2;
    case '4/4':
    default:
      return 4;
  }
}

export function getMetronomeIntervalMs(bpm: number): number {
  const safe = clampMetronomeBpm(bpm);
  return 60000 / safe;
}

/**
 * Computes smoothed BPM from an ordered array of tap timestamps in milliseconds.
 */
export function computeTapTempoBpm(timestampsMs: number[]): number | null {
  if (!Array.isArray(timestampsMs) || timestampsMs.length < 2) return null;
  const recent = timestampsMs.slice(-6);
  const intervals: number[] = [];
  for (let i = 1; i < recent.length; i += 1) {
    const delta = recent[i] - recent[i - 1];
    if (delta >= 200 && delta <= 2000) {
      intervals.push(delta);
    }
  }
  if (intervals.length === 0) return null;
  const avgMs = intervals.reduce((acc, v) => acc + v, 0) / intervals.length;
  return clampMetronomeBpm(60000 / avgMs);
}

/**
 * Converts a decibel level (clamped strictly to safe studio range [-48, -12] dBFS)
 * into linear Web Audio gain.
 */
export function dbToSafeLinearGain(db: number): number {
  const safeDb = Number.isFinite(db) ? Math.max(-48, Math.min(-12, db)) : -18;
  return Math.pow(10, safeDb / 20);
}
