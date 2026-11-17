import type { AudioEffectsConfig } from '../types';

export const AUDIO_EFFECTS_LIMITS = {
  minHighPassHz: 20,
  maxHighPassHz: 4000,
  minLowPassHz: 500,
  maxLowPassHz: 20000,
  minGapHz: 100,
  minGain: 0.2,
  maxGain: 3.0,
} as const;

export const DEFAULT_AUDIO_EFFECTS: AudioEffectsConfig = {
  highPassHz: 20,
  lowPassHz: 20000,
  gain: 1.0,
};

export function normalizeAudioEffects(
  current: AudioEffectsConfig,
  patch: Partial<AudioEffectsConfig>
): AudioEffectsConfig {
  let highPassHz =
    patch.highPassHz !== undefined ? patch.highPassHz : current.highPassHz;
  let lowPassHz =
    patch.lowPassHz !== undefined ? patch.lowPassHz : current.lowPassHz;
  let gain = patch.gain !== undefined ? patch.gain : current.gain;

  highPassHz = Math.round(
    Math.min(
      AUDIO_EFFECTS_LIMITS.maxHighPassHz,
      Math.max(AUDIO_EFFECTS_LIMITS.minHighPassHz, highPassHz)
    )
  );

  lowPassHz = Math.round(
    Math.min(
      AUDIO_EFFECTS_LIMITS.maxLowPassHz,
      Math.max(AUDIO_EFFECTS_LIMITS.minLowPassHz, lowPassHz)
    )
  );

  // Prevent high-pass and low-pass cutoffs from crossing each other
  if (patch.highPassHz !== undefined && lowPassHz < highPassHz + AUDIO_EFFECTS_LIMITS.minGapHz) {
    lowPassHz = Math.min(
      AUDIO_EFFECTS_LIMITS.maxLowPassHz,
      highPassHz + AUDIO_EFFECTS_LIMITS.minGapHz
    );
  } else if (patch.lowPassHz !== undefined && highPassHz > lowPassHz - AUDIO_EFFECTS_LIMITS.minGapHz) {
    highPassHz = Math.max(
      AUDIO_EFFECTS_LIMITS.minHighPassHz,
      lowPassHz - AUDIO_EFFECTS_LIMITS.minGapHz
    );
  }

  gain = Number(
    Math.min(
      AUDIO_EFFECTS_LIMITS.maxGain,
      Math.max(AUDIO_EFFECTS_LIMITS.minGain, gain)
    ).toFixed(2)
  );

  return { highPassHz, lowPassHz, gain };
}

export function isDefaultAudioEffects(effects: AudioEffectsConfig): boolean {
  return (
    effects.highPassHz === DEFAULT_AUDIO_EFFECTS.highPassHz &&
    effects.lowPassHz === DEFAULT_AUDIO_EFFECTS.lowPassHz &&
    Math.abs(effects.gain - DEFAULT_AUDIO_EFFECTS.gain) < 0.01
  );
}

export function formatFrequencyHz(hz: number): string {
  if (!Number.isFinite(hz)) return '20 Hz';
  if (hz >= 1000) {
    return `${(hz / 1000).toFixed(1)} kHz`;
  }
  return `${Math.round(hz)} Hz`;
}
