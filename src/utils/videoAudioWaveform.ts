/**
 * TRGVC Studio — Pure Video Clip Audio Waveform & Gain/Fade Envelope Engine
 * Decodes and downsamples per-clip audio peaks for Video NLE Track A1 and
 * evaluates smooth per-clip gain (dB) + fade-in / fade-out volume envelopes.
 */

export interface ClipAudioEnvelopeParams {
  gainDb?: number; // -24 .. +12 dB (0 = unity)
  fadeInSec?: number; // 0 .. 10s
  fadeOutSec?: number; // 0 .. 10s
  muted?: boolean;
}

/**
 * Converts decibels (-Infinity..+12 dB) into a safe linear amplitude multiplier.
 */
export function dbToLinearGain(gainDb: number): number {
  if (!Number.isFinite(gainDb)) return 1;
  const clamped = Math.max(-48, Math.min(12, gainDb));
  if (clamped <= -47.9) return 0;
  return Math.pow(10, clamped / 20);
}

/**
 * Evaluates a single clip's linear audio multiplier at `clipLocalSec` inside
 * a clip of `clipDurationSec`, applying mute, per-clip dB gain, and smooth
 * cosine-shaped fade-in / fade-out envelopes.
 */
export function evaluateClipAudioEnvelope(
  clipLocalSec: number,
  clipDurationSec: number,
  params: ClipAudioEnvelopeParams
): number {
  if (params.muted) return 0;
  const dur = Math.max(0.05, Number.isFinite(clipDurationSec) ? clipDurationSec : 0.05);
  const t = Math.max(0, Math.min(dur, Number.isFinite(clipLocalSec) ? clipLocalSec : 0));

  const baseGain = dbToLinearGain(params.gainDb ?? 0);
  const fadeIn = Math.max(0, Math.min(dur * 0.5, Number.isFinite(params.fadeInSec) ? (params.fadeInSec as number) : 0));
  const fadeOut = Math.max(0, Math.min(dur * 0.5, Number.isFinite(params.fadeOutSec) ? (params.fadeOutSec as number) : 0));

  let env = 1;
  if (fadeIn > 0.005 && t < fadeIn) {
    const p = Math.max(0, Math.min(1, t / fadeIn));
    env *= Math.sin(p * Math.PI * 0.5);
  }
  if (fadeOut > 0.005 && t > dur - fadeOut) {
    const p = Math.max(0, Math.min(1, (dur - t) / fadeOut));
    env *= Math.sin(p * Math.PI * 0.5);
  }

  return Number(Math.max(0, Math.min(4, baseGain * env)).toFixed(4));
}

/**
 * Downsamples raw PCM channel samples (Float32Array) into `binCount` normalized
 * RMS/peak bars in [0.06, 1.0] for crisp, accurate Track A1 waveform rendering.
 */
export function extractAudioPeaksFromChannelData(
  samples: ArrayLike<number>,
  binCount = 64
): number[] {
  const safeBins = Math.max(8, Math.min(256, Math.round(binCount)));
  const len = samples.length;
  if (len === 0) {
    return Array.from({ length: safeBins }, () => 0.08);
  }

  const raw = new Float32Array(safeBins);
  const step = len / safeBins;
  let globalMax = 0.0001;

  for (let b = 0; b < safeBins; b++) {
    const start = Math.floor(b * step);
    const end = Math.max(start + 1, Math.min(len, Math.floor((b + 1) * step)));
    const stride = Math.max(1, Math.floor((end - start) / 128));
    let peak = 0;
    let sumSq = 0;
    let count = 0;

    for (let i = start; i < end; i += stride) {
      const v = Math.abs(samples[i] || 0);
      if (v > peak) peak = v;
      sumSq += v * v;
      count += 1;
    }

    const rms = count > 0 ? Math.sqrt(sumSq / count) : 0;
    // Blend 65% peak + 35% RMS for readable transient + loudness contour
    const blended = peak * 0.65 + rms * 0.35;
    raw[b] = blended;
    if (blended > globalMax) globalMax = blended;
  }

  return Array.from(raw, (v) => {
    const norm = v / globalMax;
    const curved = Math.pow(Math.max(0, Math.min(1, norm)), 0.78);
    return Number(Math.max(0.06, Math.min(1, curved)).toFixed(3));
  });
}

/**
 * Slices a clip's full-asset peak array into the active trimmed window
 * (`trimStartSec` .. `trimEndSec` within `sourceDurationSec`).
 */
export function sliceClipWaveformPeaks(
  assetPeaks: readonly number[],
  trimStartSec: number,
  trimEndSec: number,
  sourceDurationSec: number,
  targetBins = 40
): number[] {
  const safeBins = Math.max(8, Math.min(160, Math.round(targetBins)));
  if (!assetPeaks || assetPeaks.length === 0) {
    return Array.from({ length: safeBins }, () => 0.14);
  }
  const srcDur = Math.max(0.1, sourceDurationSec || 1);
  const startFrac = Math.max(0, Math.min(0.98, trimStartSec / srcDur));
  const endFrac = Math.max(startFrac + 0.02, Math.min(1, trimEndSec / srcDur));

  const out: number[] = [];
  for (let i = 0; i < safeBins; i++) {
    const frac = startFrac + ((i + 0.5) / safeBins) * (endFrac - startFrac);
    const idx = Math.max(0, Math.min(assetPeaks.length - 1, Math.floor(frac * assetPeaks.length)));
    out.push(assetPeaks[idx]);
  }
  return out;
}

/**
 * Asynchronously decodes real audio peaks from a local video/audio File in the
 * browser using Web Audio API (`AudioContext.decodeAudioData`), capped at 48MB
 * to keep huge multi-GB raw video imports completely zero-CPU / non-blocking.
 */
export async function decodeMediaFileAudioPeaks(
  file: File,
  binCount = 96
): Promise<number[] | null> {
  if (typeof window === 'undefined') return null;
  // Never allocate huge ArrayBuffers in browser RAM for multi-hundred-MB clips
  if (!file || file.size <= 0 || file.size > 48 * 1024 * 1024) {
    return null;
  }

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;

  let ctx: AudioContext | null = null;
  try {
    const arrayBuffer = await file.arrayBuffer();
    ctx = new AudioCtx();
    const audioBuffer = await ctx.decodeAudioData(arrayBuffer.slice(0));
    if (!audioBuffer || audioBuffer.numberOfChannels === 0 || audioBuffer.length === 0) {
      return null;
    }

    // Mix down up to 2 channels into mono for accurate stereo peak display
    const left = audioBuffer.getChannelData(0);
    if (audioBuffer.numberOfChannels === 1) {
      return extractAudioPeaksFromChannelData(left, binCount);
    }
    const right = audioBuffer.getChannelData(1);
    const mono = new Float32Array(left.length);
    for (let i = 0; i < left.length; i++) {
      mono[i] = (left[i] + right[i]) * 0.5;
    }
    return extractAudioPeaksFromChannelData(mono, binCount);
  } catch {
    return null;
  } finally {
    if (ctx) {
      void ctx.close().catch(() => {});
    }
  }
}
