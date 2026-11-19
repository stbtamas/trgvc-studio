import type { AudioCompressorPreset, AudioMasterConfig } from '../types';

export const AUDIO_MASTER_LIMITS = {
  minVolumeDb: -24,
  maxVolumeDb: 12,
  minEqDb: -12,
  maxEqDb: 12,
  minPan: -1,
  maxPan: 1,
  minFadeSec: 0,
  maxFadeSec: 10,
} as const;

export const DEFAULT_AUDIO_MASTER: AudioMasterConfig = {
  volumeDb: 0,
  bassDb: 0,
  midDb: 0,
  trebleDb: 0,
  pan: 0,
  compressor: 'off',
  normalizePeak: false,
  fadeInSec: 0,
  fadeOutSec: 0,
  bypass: false,
};

export interface AudioCompressorParams {
  id: AudioCompressorPreset;
  label: string;
  thresholdDb: number;
  ratio: number;
  attackSec: number;
  releaseSec: number;
  kneeDb: number;
  makeupDb: number;
}

export const AUDIO_COMPRESSOR_PRESETS: Record<AudioCompressorPreset, AudioCompressorParams> = {
  off: {
    id: 'off',
    label: 'Off',
    thresholdDb: 0,
    ratio: 1,
    attackSec: 0.01,
    releaseSec: 0.15,
    kneeDb: 0,
    makeupDb: 0,
  },
  gentle: {
    id: 'gentle',
    label: 'Gentle Glue',
    thresholdDb: -16,
    ratio: 2.2,
    attackSec: 0.015,
    releaseSec: 0.2,
    kneeDb: 8,
    makeupDb: 1.5,
  },
  broadcast: {
    id: 'broadcast',
    label: 'Broadcast',
    thresholdDb: -20,
    ratio: 4.0,
    attackSec: 0.008,
    releaseSec: 0.16,
    kneeDb: 6,
    makeupDb: 3.0,
  },
  club: {
    id: 'club',
    label: 'Club Punch',
    thresholdDb: -14,
    ratio: 5.5,
    attackSec: 0.005,
    releaseSec: 0.12,
    kneeDb: 4,
    makeupDb: 3.5,
  },
};

export interface AudioMasterPreset {
  id: string;
  name: string;
  description: string;
  config: AudioMasterConfig;
}

export const AUDIO_MASTER_PRESETS: readonly AudioMasterPreset[] = [
  {
    id: 'flat',
    name: 'Flat Studio',
    description: 'Transparent uncolored pass-through',
    config: { ...DEFAULT_AUDIO_MASTER },
  },
  {
    id: 'vocal-clarity',
    name: 'Vocal Clarity',
    description: 'Clean presence boost + broadcast leveling',
    config: {
      ...DEFAULT_AUDIO_MASTER,
      bassDb: -1.5,
      midDb: 3.5,
      trebleDb: 2.5,
      compressor: 'broadcast',
      normalizePeak: true,
    },
  },
  {
    id: 'deep-bass',
    name: 'Deep Bass',
    description: 'Sub-bass warmth + club dynamics',
    config: {
      ...DEFAULT_AUDIO_MASTER,
      bassDb: 5.0,
      midDb: -1.0,
      trebleDb: 1.5,
      compressor: 'club',
      normalizePeak: true,
    },
  },
  {
    id: 'warm-master',
    name: 'Warm Master',
    description: 'Gentle analog glue with smooth top end',
    config: {
      ...DEFAULT_AUDIO_MASTER,
      bassDb: 2.0,
      midDb: 1.0,
      trebleDb: -1.5,
      compressor: 'gentle',
      fadeInSec: 0.5,
      fadeOutSec: 1.5,
    },
  },
];

const VALID_COMPRESSORS = new Set<AudioCompressorPreset>(['off', 'gentle', 'broadcast', 'club']);

function clampNum(value: unknown, min: number, max: number, fallback: number, decimals = 1): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Number(Math.min(max, Math.max(min, num)).toFixed(decimals));
}

export function normalizeAudioMaster(
  current: AudioMasterConfig = DEFAULT_AUDIO_MASTER,
  patch: Partial<AudioMasterConfig> = {}
): AudioMasterConfig {
  const merged = { ...current, ...patch };
  return {
    volumeDb: clampNum(
      merged.volumeDb,
      AUDIO_MASTER_LIMITS.minVolumeDb,
      AUDIO_MASTER_LIMITS.maxVolumeDb,
      DEFAULT_AUDIO_MASTER.volumeDb,
      1
    ),
    bassDb: clampNum(
      merged.bassDb,
      AUDIO_MASTER_LIMITS.minEqDb,
      AUDIO_MASTER_LIMITS.maxEqDb,
      DEFAULT_AUDIO_MASTER.bassDb,
      1
    ),
    midDb: clampNum(
      merged.midDb,
      AUDIO_MASTER_LIMITS.minEqDb,
      AUDIO_MASTER_LIMITS.maxEqDb,
      DEFAULT_AUDIO_MASTER.midDb,
      1
    ),
    trebleDb: clampNum(
      merged.trebleDb,
      AUDIO_MASTER_LIMITS.minEqDb,
      AUDIO_MASTER_LIMITS.maxEqDb,
      DEFAULT_AUDIO_MASTER.trebleDb,
      1
    ),
    pan: clampNum(
      merged.pan,
      AUDIO_MASTER_LIMITS.minPan,
      AUDIO_MASTER_LIMITS.maxPan,
      DEFAULT_AUDIO_MASTER.pan,
      2
    ),
    compressor:
      typeof merged.compressor === 'string' &&
      VALID_COMPRESSORS.has(merged.compressor as AudioCompressorPreset)
        ? (merged.compressor as AudioCompressorPreset)
        : DEFAULT_AUDIO_MASTER.compressor,
    normalizePeak: Boolean(merged.normalizePeak),
    fadeInSec: clampNum(
      merged.fadeInSec,
      AUDIO_MASTER_LIMITS.minFadeSec,
      AUDIO_MASTER_LIMITS.maxFadeSec,
      DEFAULT_AUDIO_MASTER.fadeInSec,
      1
    ),
    fadeOutSec: clampNum(
      merged.fadeOutSec,
      AUDIO_MASTER_LIMITS.minFadeSec,
      AUDIO_MASTER_LIMITS.maxFadeSec,
      DEFAULT_AUDIO_MASTER.fadeOutSec,
      1
    ),
    bypass: Boolean(merged.bypass),
  };
}

export function isDefaultAudioMaster(master: AudioMasterConfig): boolean {
  return (
    Math.abs(master.volumeDb) < 0.05 &&
    Math.abs(master.bassDb) < 0.05 &&
    Math.abs(master.midDb) < 0.05 &&
    Math.abs(master.trebleDb) < 0.05 &&
    Math.abs(master.pan) < 0.01 &&
    master.compressor === 'off' &&
    !master.normalizePeak &&
    master.fadeInSec <= 0.01 &&
    master.fadeOutSec <= 0.01
  );
}

export function hasActiveAudioMasterProcessing(master: AudioMasterConfig): boolean {
  if (master.bypass) return false;
  return !isDefaultAudioMaster(master);
}

export function dbToLinearGain(db: number): number {
  if (!Number.isFinite(db)) return 1;
  return Math.pow(10, db / 20);
}

export function formatDbValue(db: number): string {
  const safe = Number.isFinite(db) ? db : 0;
  if (Math.abs(safe) < 0.05) return '0.0 dB';
  return `${safe > 0 ? '+' : ''}${safe.toFixed(1)} dB`;
}

export function formatPanValue(pan: number): string {
  const safe = Number.isFinite(pan) ? pan : 0;
  if (Math.abs(safe) < 0.02) return 'Center';
  const pct = Math.round(Math.abs(safe) * 100);
  return safe < 0 ? `${pct}% L` : `${pct}% R`;
}

/**
 * Computes the linear fade multiplier (0..1) for live playback preview at `timeSec`
 * within `[trimStartSec, trimEndSec]`.
 */
export function computeFadeGainAtTime(
  timeSec: number,
  trimStartSec: number,
  trimEndSec: number,
  fadeInSec: number,
  fadeOutSec: number
): number {
  const clipLen = Math.max(0.05, trimEndSec - trimStartSec);
  const rel = Math.max(0, Math.min(clipLen, timeSec - trimStartSec));
  let gain = 1;

  if (fadeInSec > 0.01 && rel < fadeInSec) {
    gain *= Math.max(0.001, Math.min(1, rel / fadeInSec));
  }
  if (fadeOutSec > 0.01) {
    const remaining = clipLen - rel;
    if (remaining < fadeOutSec) {
      gain *= Math.max(0.001, Math.min(1, remaining / fadeOutSec));
    }
  }
  return Number(gain.toFixed(4));
}

/**
 * Builds an FFmpeg `-af` audio mastering filter chain matching the Pro Audio Editor controls.
 * Returns null if mastering is flat or bypassed so lossless stream-copy remains available.
 */
export function buildFfmpegAudioMasterFilter(
  master: AudioMasterConfig,
  clipDurationSec?: number
): string | null {
  const clean = normalizeAudioMaster(DEFAULT_AUDIO_MASTER, master);
  if (!hasActiveAudioMasterProcessing(clean)) {
    return null;
  }

  const filters: string[] = [];

  if (Math.abs(clean.bassDb) >= 0.05) {
    filters.push(`bass=g=${clean.bassDb.toFixed(1)}:f=120:w=0.7`);
  }
  if (Math.abs(clean.midDb) >= 0.05) {
    filters.push(`equalizer=f=1200:t=q:w=1.0:g=${clean.midDb.toFixed(1)}`);
  }
  if (Math.abs(clean.trebleDb) >= 0.05) {
    filters.push(`treble=g=${clean.trebleDb.toFixed(1)}:f=6500:w=0.7`);
  }

  if (clean.compressor !== 'off') {
    const c = AUDIO_COMPRESSOR_PRESETS[clean.compressor];
    const thresholdLin = Math.max(0.001, Math.min(1, dbToLinearGain(c.thresholdDb)));
    const attackMs = Math.max(1, Math.round(c.attackSec * 1000));
    const releaseMs = Math.max(20, Math.round(c.releaseSec * 1000));
    const makeupLin = Math.max(1, dbToLinearGain(c.makeupDb));
    filters.push(
      `acompressor=threshold=${thresholdLin.toFixed(4)}:ratio=${c.ratio.toFixed(1)}:attack=${attackMs}:release=${releaseMs}:makeup=${makeupLin.toFixed(3)}`
    );
  }

  if (Math.abs(clean.pan) >= 0.02) {
    // Stereo balance attenuation on the opposite channel
    const leftGain = clean.pan > 0 ? Math.max(0, 1 - clean.pan) : 1;
    const rightGain = clean.pan < 0 ? Math.max(0, 1 + clean.pan) : 1;
    filters.push(
      `pan=stereo|c0=${leftGain.toFixed(3)}*c0|c1=${rightGain.toFixed(3)}*c1`
    );
  }

  if (Math.abs(clean.volumeDb) >= 0.05) {
    filters.push(`volume=${clean.volumeDb.toFixed(1)}dB`);
  }

  if (clean.normalizePeak) {
    // Studio loudness / peak leveling without clipping
    filters.push('loudnorm=I=-14:TP=-1.0:LRA=11');
  }

  if (clean.fadeInSec > 0.05) {
    filters.push(`afade=t=in:st=0:d=${clean.fadeInSec.toFixed(2)}`);
  }

  if (
    clean.fadeOutSec > 0.05 &&
    typeof clipDurationSec === 'number' &&
    Number.isFinite(clipDurationSec) &&
    clipDurationSec > 0.2
  ) {
    const fadeDur = Math.min(clean.fadeOutSec, clipDurationSec * 0.8);
    const fadeStart = Math.max(0, clipDurationSec - fadeDur);
    filters.push(`afade=t=out:st=${fadeStart.toFixed(2)}:d=${fadeDur.toFixed(2)}`);
  }

  return filters.length > 0 ? filters.join(',') : null;
}

export function summarizeAudioMaster(master: AudioMasterConfig): string {
  if (master.bypass) return 'Bypassed';
  if (isDefaultAudioMaster(master)) return 'Flat Studio';
  const parts: string[] = [];
  if (Math.abs(master.volumeDb) >= 0.1) parts.push(formatDbValue(master.volumeDb));
  if (
    Math.abs(master.bassDb) >= 0.1 ||
    Math.abs(master.midDb) >= 0.1 ||
    Math.abs(master.trebleDb) >= 0.1
  ) {
    parts.push('3-Band EQ');
  }
  if (master.compressor !== 'off') {
    parts.push(AUDIO_COMPRESSOR_PRESETS[master.compressor].label);
  }
  if (master.normalizePeak) parts.push('Norm');
  if (master.fadeInSec > 0.05 || master.fadeOutSec > 0.05) parts.push('Fades');
  if (Math.abs(master.pan) >= 0.02) parts.push(formatPanValue(master.pan));
  return parts.slice(0, 3).join(' · ') || 'Custom';
}
