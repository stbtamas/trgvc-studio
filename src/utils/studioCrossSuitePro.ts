/**
 * TRGVC Studio — Cross-Suite Pro Tools Engine (Audio Mastering, Photo Darkroom & Start Hub)
 * Pure, deterministic TypeScript logic (zero DOM dependency) covering:
 * - 8 Studio Audio Genre Mastering Chains & Streaming Loudness Normalization Preview
 * - Deterministic 120 BPM Stereo 16-bit PCM WAV Studio Demo Generator
 * - 8 Photo Darkroom Smart Finish Recipes, 1-Click Auto Tone & Social Aspect Presets
 * - Start Hub Quick Workflow Launchers
 */

import type { AudioMasterConfig } from '../types';
import type { PhotoCropAspectId, PhotoDevelopSettings } from './photoEditorEngine';

// ============================================================================
// 1. AUDIO STUDIO: 8 GENRE MASTERING CHAINS & STREAMING LOUDNESS PREVIEW
// ============================================================================

export type AudioGenrePresetId =
  | 'pop-radio'
  | 'hiphop-sub'
  | 'edm-festival'
  | 'acoustic-warm'
  | 'rock-drive'
  | 'podcast-voice'
  | 'lofi-tape'
  | 'transparent';

export interface AudioGenrePresetSpec {
  id: AudioGenrePresetId;
  label: string;
  tagline: string;
  targetLufsLabel: string;
  patch: Partial<AudioMasterConfig>;
}

export const AUDIO_GENRE_MASTER_PRESETS: readonly AudioGenrePresetSpec[] = [
  {
    id: 'pop-radio',
    label: 'Pop Radio Polish',
    tagline: 'Bright air sheen, tight low end & balanced vocal punch',
    targetLufsLabel: '-14 LUFS',
    patch: {
      bassDb: 1.8,
      midDb: 0.8,
      trebleDb: 2.4,
      compressor: 'broadcast',
      normalizePeak: true,
      loudnessTargetLufs: -14,
      truePeakCeilingDb: -1.0,
      stereoWidthPct: 112,
      tapeDrive: 0.12,
      deEsserAmount: 0.25,
      monoSubHz: 90,
      bypass: false,
    },
  },
  {
    id: 'hiphop-sub',
    label: 'Hip-Hop Sub Punch',
    tagline: 'Deep mono-locked 808 weight & crisp hi-hat presence',
    targetLufsLabel: '-12 LUFS',
    patch: {
      bassDb: 3.6,
      midDb: -0.6,
      trebleDb: 2.2,
      compressor: 'club',
      normalizePeak: true,
      loudnessTargetLufs: -12,
      truePeakCeilingDb: -0.8,
      stereoWidthPct: 108,
      tapeDrive: 0.22,
      deEsserAmount: 0.2,
      monoSubHz: 110,
      bypass: false,
    },
  },
  {
    id: 'edm-festival',
    label: 'EDM Festival Loud',
    tagline: 'Maximum club headroom, wide synths & tight sub focus',
    targetLufsLabel: '-9 LUFS',
    patch: {
      bassDb: 2.8,
      midDb: 0.5,
      trebleDb: 3.0,
      compressor: 'club',
      normalizePeak: true,
      loudnessTargetLufs: -9,
      truePeakCeilingDb: -0.5,
      stereoWidthPct: 124,
      tapeDrive: 0.28,
      deEsserAmount: 0.15,
      monoSubHz: 120,
      bypass: false,
    },
  },
  {
    id: 'acoustic-warm',
    label: 'Acoustic & Indie Warm',
    tagline: 'Natural dynamics, silky tape warmth & intimate midrange',
    targetLufsLabel: '-16 LUFS',
    patch: {
      bassDb: 1.0,
      midDb: 1.2,
      trebleDb: 1.0,
      compressor: 'gentle',
      normalizePeak: true,
      loudnessTargetLufs: -16,
      truePeakCeilingDb: -1.2,
      stereoWidthPct: 105,
      tapeDrive: 0.25,
      deEsserAmount: 0.1,
      monoSubHz: 70,
      bypass: false,
    },
  },
  {
    id: 'rock-drive',
    label: 'Rock Guitar Drive',
    tagline: 'Forward crunchy mids, punchy snare & controlled cymbals',
    targetLufsLabel: '-13 LUFS',
    patch: {
      bassDb: 1.6,
      midDb: 2.4,
      trebleDb: 1.4,
      compressor: 'broadcast',
      normalizePeak: true,
      loudnessTargetLufs: -13,
      truePeakCeilingDb: -1.0,
      stereoWidthPct: 115,
      tapeDrive: 0.34,
      deEsserAmount: 0.2,
      monoSubHz: 100,
      bypass: false,
    },
  },
  {
    id: 'podcast-voice',
    label: 'Podcast Broadcast',
    tagline: 'Rumble cut, clear vocal presence & -16 LUFS compliance',
    targetLufsLabel: '-16 LUFS',
    patch: {
      bassDb: -2.4,
      midDb: 2.8,
      trebleDb: 1.6,
      compressor: 'broadcast',
      normalizePeak: true,
      loudnessTargetLufs: -16,
      truePeakCeilingDb: -1.5,
      stereoWidthPct: 90,
      tapeDrive: 0.05,
      deEsserAmount: 0.45,
      monoSubHz: 120,
      bypass: false,
    },
  },
  {
    id: 'lofi-tape',
    label: 'Lo-Fi Tape Chill',
    tagline: 'Rolled-off highs, warm analog saturation & cozy low end',
    targetLufsLabel: '-16 LUFS',
    patch: {
      bassDb: 2.2,
      midDb: 1.0,
      trebleDb: -2.8,
      compressor: 'gentle',
      normalizePeak: true,
      loudnessTargetLufs: -16,
      truePeakCeilingDb: -1.5,
      stereoWidthPct: 96,
      tapeDrive: 0.55,
      deEsserAmount: 0.1,
      monoSubHz: 80,
      bypass: false,
    },
  },
  {
    id: 'transparent',
    label: 'Transparent Master',
    tagline: 'Neutral reference tonal balance with clean peak safety',
    targetLufsLabel: '-14 LUFS',
    patch: {
      bassDb: 0,
      midDb: 0,
      trebleDb: 0,
      compressor: 'gentle',
      normalizePeak: true,
      loudnessTargetLufs: -14,
      truePeakCeilingDb: -1.0,
      stereoWidthPct: 100,
      tapeDrive: 0,
      deEsserAmount: 0,
      monoSubHz: 0,
      bypass: false,
    },
  },
] as const;

export function applyAudioGenrePreset(
  current: AudioMasterConfig,
  presetId: AudioGenrePresetId
): AudioMasterConfig {
  const spec =
    AUDIO_GENRE_MASTER_PRESETS.find((p) => p.id === presetId) ?? AUDIO_GENRE_MASTER_PRESETS[0];
  return {
    ...current,
    ...spec.patch,
  };
}

export interface StreamingPlatformCheck {
  id: 'spotify' | 'apple-music' | 'youtube' | 'club';
  platform: string;
  targetLufs: number;
  deltaDb: number; // negative = platform turns track down; positive = headroom remaining
  status: 'optimal' | 'turned-down' | 'quiet';
  summary: string;
}

export function computeStreamingLoudnessTargets(
  master: AudioMasterConfig
): { estimatedLufs: number; platforms: StreamingPlatformCheck[] } {
  const baseTarget = master.normalizePeak ? (master.loudnessTargetLufs ?? -14) : -16;
  const eqShift = master.bypass ? 0 : (master.bassDb + master.midDb + master.trebleDb) * 0.08;
  const compShift =
    master.bypass || master.compressor === 'off'
      ? 0
      : master.compressor === 'club'
        ? 1.4
        : master.compressor === 'broadcast'
          ? 0.8
          : 0.3;
  const volShift = master.bypass ? 0 : master.volumeDb * 0.5;
  const estimatedLufs = Number(
    Math.max(-28, Math.min(-6, baseTarget + eqShift + compShift + volShift)).toFixed(1)
  );

  const targets: ReadonlyArray<{
    id: StreamingPlatformCheck['id'];
    platform: string;
    targetLufs: number;
  }> = [
    { id: 'spotify', platform: 'Spotify / Web', targetLufs: -14 },
    { id: 'apple-music', platform: 'Apple Music', targetLufs: -16 },
    { id: 'youtube', platform: 'YouTube', targetLufs: -14 },
    { id: 'club', platform: 'Club / DJ Master', targetLufs: -9 },
  ];

  const platforms: StreamingPlatformCheck[] = targets.map((t) => {
    const deltaDb = Number((t.targetLufs - estimatedLufs).toFixed(1));
    if (deltaDb < -1.2) {
      return {
        ...t,
        deltaDb,
        status: 'turned-down',
        summary: `${deltaDb.toFixed(1)} dB trimmed`,
      };
    }
    if (deltaDb > 2.5) {
      return {
        ...t,
        deltaDb,
        status: 'quiet',
        summary: `+${deltaDb.toFixed(1)} dB headroom`,
      };
    }
    return {
      ...t,
      deltaDb,
      status: 'optimal',
      summary: 'Sweet Spot',
    };
  });

  return { estimatedLufs, platforms };
}

/**
 * Generates a deterministic, clean 10-second 120 BPM stereo 16-bit PCM WAV buffer
 * (warm synth chord progression + soft kick/sub groove) for instant Audio Studio testing.
 */
export function createDemoStudioAudioWavBytes(durationSec = 10, sampleRate = 22050): Uint8Array {
  const numChannels = 2;
  const bitsPerSample = 16;
  const numSamples = Math.max(sampleRate, Math.round(durationSec * sampleRate));
  const dataBytes = numSamples * numChannels * (bitsPerSample / 8);
  const buffer = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buffer);

  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * (bitsPerSample / 8), true);
  view.setUint16(32, numChannels * (bitsPerSample / 8), true);
  view.setUint16(34, bitsPerSample, true);
  writeStr(36, 'data');
  view.setUint32(40, dataBytes, true);

  // 4-bar chord roots (Am7 -> Fmaj7 -> Cmaj7 -> G6) at 120 BPM (0.5s/beat, 2.0s/bar)
  const chords = [
    [220, 261.63, 329.63, 392.0],
    [174.61, 220.0, 261.63, 329.63],
    [261.63, 329.63, 392.0, 493.88],
    [196.0, 246.94, 293.66, 329.63],
  ];

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const barIdx = Math.floor(t / 2.0) % chords.length;
    const beatPhase = (t * 2.0) % 1.0; // 120 BPM = 2 beats/sec
    const chord = chords[barIdx];

    // Kick drum thump on each beat
    const kickEnv = Math.exp(-beatPhase * 14);
    const kickFreq = 48 + 90 * Math.exp(-beatPhase * 28);
    const kick = Math.sin(2 * Math.PI * kickFreq * beatPhase * 0.5) * kickEnv * 0.34;

    // Warm stereo pad + gentle rhythmic pulse
    const pulse = 0.65 + 0.35 * Math.sin(Math.PI * beatPhase);
    let padL = 0;
    let padR = 0;
    for (let n = 0; n < chord.length; n++) {
      const f = chord[n];
      padL += Math.sin(2 * Math.PI * f * t) * 0.11;
      padR += Math.sin(2 * Math.PI * (f * 1.003) * t + n * 0.4) * 0.11;
    }

    // Fade in / fade out edges cleanly
    const fadeIn = Math.min(1, t / 0.15);
    const fadeOut = Math.min(1, (durationSec - t) / 0.35);
    const env = Math.max(0, Math.min(1, fadeIn * fadeOut));

    const sampleL = Math.max(-0.95, Math.min(0.95, (kick + padL * pulse) * env));
    const sampleR = Math.max(-0.95, Math.min(0.95, (kick + padR * pulse) * env));

    view.setInt16(offset, Math.round(sampleL * 32767), true);
    view.setInt16(offset + 2, Math.round(sampleR * 32767), true);
    offset += 4;
  }

  return new Uint8Array(buffer);
}

// ============================================================================
// 2. PHOTO DARKROOM: SMART FINISH RECIPES, AUTO TONE & SOCIAL ASPECTS
// ============================================================================

export type PhotoSmartRecipeId =
  | 'editorial-clean'
  | 'golden-hour'
  | 'moody-noir'
  | 'vibrant-travel'
  | 'matte-35mm'
  | 'portrait-glow'
  | 'cyber-neon'
  | 'product-crisp';

export interface PhotoSmartRecipeSpec {
  id: PhotoSmartRecipeId;
  label: string;
  category: 'Portrait' | 'Film' | 'Editorial' | 'Social';
  description: string;
  swatchHex: string;
  patch: Partial<PhotoDevelopSettings>;
}

export const PHOTO_SMART_RECIPES: readonly PhotoSmartRecipeSpec[] = [
  {
    id: 'editorial-clean',
    label: 'Editorial Clean',
    category: 'Editorial',
    description: 'Balanced highlights, crisp micro-contrast & true neutrals',
    swatchHex: '#38bdf8',
    patch: {
      exposureEv: 0.15,
      contrast: 16,
      highlights: -18,
      shadows: 22,
      clarity: 18,
      vibrance: 14,
      temperature: 4,
      bwMode: false,
      toneCurve: 's-curve',
    },
  },
  {
    id: 'golden-hour',
    label: 'Golden Hour Film',
    category: 'Film',
    description: 'Sunlit amber highlights, soft halation & warm skin glow',
    swatchHex: '#f59e0b',
    patch: {
      exposureEv: 0.2,
      contrast: 12,
      highlights: -12,
      shadows: 18,
      temperature: 28,
      tint: 6,
      vibrance: 20,
      halation: 26,
      grain: 14,
      bwMode: false,
      toneCurve: 'cinema-rolloff',
    },
  },
  {
    id: 'moody-noir',
    label: 'Moody Noir B&W',
    category: 'Editorial',
    description: 'Deep silver-gelatin blacks, punchy drama & fine grain',
    swatchHex: '#94a3b8',
    patch: {
      exposureEv: -0.05,
      contrast: 34,
      highlights: 10,
      shadows: -16,
      blacks: -18,
      clarity: 28,
      grain: 24,
      vignette: -24,
      bwMode: true,
      toneCurve: 'low-key',
    },
  },
  {
    id: 'vibrant-travel',
    label: 'Vibrant Travel',
    category: 'Social',
    description: 'Rich skies, crisp dehaze & vivid punchy color pop',
    swatchHex: '#10b981',
    patch: {
      exposureEv: 0.1,
      contrast: 20,
      highlights: -24,
      shadows: 28,
      dehaze: 22,
      clarity: 20,
      vibrance: 34,
      saturation: 10,
      bwMode: false,
      toneCurve: 's-curve',
    },
  },
  {
    id: 'matte-35mm',
    label: 'Matte Analog 35mm',
    category: 'Film',
    description: 'Lifted faded blacks, subtle sepia warmth & analog grain',
    swatchHex: '#d97706',
    patch: {
      exposureEv: 0.05,
      contrast: -8,
      blacks: 22,
      shadows: 16,
      temperature: 14,
      saturation: -10,
      grain: 28,
      vignette: -14,
      bwMode: false,
      toneCurve: 'matte-film',
    },
  },
  {
    id: 'portrait-glow',
    label: 'Studio Portrait Glow',
    category: 'Portrait',
    description: 'Flattering warm skin tones, gentle contrast & airy lift',
    swatchHex: '#f472b6',
    patch: {
      exposureEv: 0.25,
      contrast: 8,
      highlights: -14,
      shadows: 26,
      temperature: 12,
      tint: 8,
      vibrance: 16,
      clarity: -4,
      halation: 18,
      bwMode: false,
      toneCurve: 'high-key',
    },
  },
  {
    id: 'cyber-neon',
    label: 'Cyber Neon Night',
    category: 'Social',
    description: 'Cool teal shadows, electric highlights & high-tech shine',
    swatchHex: '#a855f7',
    patch: {
      exposureEv: 0,
      contrast: 26,
      temperature: -22,
      tint: 16,
      vibrance: 36,
      clarity: 26,
      halation: 30,
      vignette: -22,
      bwMode: false,
      toneCurve: 'cinema-rolloff',
    },
  },
  {
    id: 'product-crisp',
    label: 'Crisp Product White',
    category: 'Editorial',
    description: 'Clean bright whites, sharp edges & commercial clarity',
    swatchHex: '#e2e8f0',
    patch: {
      exposureEv: 0.3,
      contrast: 18,
      whites: 24,
      shadows: 14,
      clarity: 32,
      sharpen: 35,
      temperature: -4,
      bwMode: false,
      toneCurve: 'linear',
    },
  },
] as const;

export const PHOTO_SOCIAL_ASPECTS: ReadonlyArray<{
  id: PhotoCropAspectId;
  label: string;
  hint: string;
}> = [
  { id: 'free', label: 'Original', hint: 'Uncropped' },
  { id: '16:9', label: '16:9', hint: 'YouTube' },
  { id: '4:5', label: '4:5', hint: 'Portrait' },
  { id: '1:1', label: '1:1', hint: 'Cover' },
  { id: '9:16', label: '9:16', hint: 'Story' },
] as const;

/**
 * Computes an intelligent Auto-Tone & Color Balance adjustment patch from live
 * histogram summary statistics (meanLuma 0..1, shadowClipPct, highlightClipPct).
 */
export function computeAutoPhotoDevelopPatch(stats: {
  meanLuma: number;
  shadowClipPct: number;
  highlightClipPct: number;
}): Partial<PhotoDevelopSettings> {
  const mean = Math.max(0.05, Math.min(0.95, stats.meanLuma));
  // Aim toward balanced 0.48 midtone exposure
  const exposureEv = Number(Math.max(-0.8, Math.min(0.8, (0.48 - mean) * 1.4)).toFixed(2));
  const highlights = stats.highlightClipPct > 3 ? -28 : -12;
  const shadows = stats.shadowClipPct > 4 ? 32 : 16;
  const contrast = stats.shadowClipPct > 8 && stats.highlightClipPct > 8 ? 6 : 16;

  return {
    exposureEv,
    contrast,
    highlights,
    shadows,
    vibrance: 16,
    clarity: 14,
    toneCurve: 's-curve',
  };
}

// ============================================================================
// 3. START HUB QUICK WORKFLOW LAUNCHERS
// ============================================================================

export interface StartHubQuickWorkflow {
  id: string;
  label: string;
  meta: string;
  target:
    | { section: 'video'; videoSubMode: 'editor' | 'visualizer'; aspectRatio?: '16:9' | '9:16' | '1:1' }
    | { section: 'picture' }
    | { section: 'audio' }
    | { section: 'export' };
}

export const START_HUB_QUICK_WORKFLOWS: readonly StartHubQuickWorkflow[] = [
  {
    id: 'wf-youtube-4k',
    label: 'YouTube 4K Cut',
    meta: '16:9 NLE Sequence',
    target: { section: 'video', videoSubMode: 'editor', aspectRatio: '16:9' },
  },
  {
    id: 'wf-reels-vertical',
    label: 'Reels / Shorts',
    meta: '9:16 Vertical Cut',
    target: { section: 'video', videoSubMode: 'editor', aspectRatio: '9:16' },
  },
  {
    id: 'wf-photo-retouch',
    label: 'Photo Retouch',
    meta: 'RAW Darkroom',
    target: { section: 'picture' },
  },
  {
    id: 'wf-audio-master',
    label: 'Master a Track',
    meta: 'EQ + -14 LUFS',
    target: { section: 'audio' },
  },
] as const;
