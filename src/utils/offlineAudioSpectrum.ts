import type { AudioEffectsConfig } from '../types';
import { fftInPlace } from './bpmAnalyzer';

const FFT_SIZE = 1024;
const HALF_FFT = FFT_SIZE >> 1; // 512 bins
const MIN_DB = -100;
const MAX_DB = -30;

// Precompute Blackman window matching Web Audio AnalyserNode smoothing curve
const BLACKMAN_WINDOW = new Float32Array(FFT_SIZE);
for (let i = 0; i < FFT_SIZE; i++) {
  const ratio = i / (FFT_SIZE - 1);
  BLACKMAN_WINDOW[i] =
    0.42 - 0.5 * Math.cos(2 * Math.PI * ratio) + 0.08 * Math.cos(4 * Math.PI * ratio);
}

// Reusable scratch buffers eliminate 3 Float32Array allocations per rendered export frame
// (~43,000+ avoided allocations across a 4-minute 60fps 4K export).
const FFT_RE_SCRATCH = new Float32Array(FFT_SIZE);
const FFT_IM_SCRATCH = new Float32Array(FFT_SIZE);

/**
 * Computes Web Audio AnalyserNode-equivalent 512-bin byte frequency and time-domain
 * arrays directly from decoded PCM samples at `timeSec` so offline exports match live playback.
 */
export function computeSpectrumFrameFromPcm(
  samples: Float32Array,
  sampleRate: number,
  timeSec: number,
  prevMagnitudes: Float32Array | null,
  frequencyOut: Uint8Array,
  timeDomainOut: Uint8Array,
  smoothingTimeConstant = 0.82
): Float32Array {
  const safeRate = Number.isFinite(sampleRate) && sampleRate > 0 ? sampleRate : 48000;
  const endSample = Math.max(0, Math.min(samples.length, Math.round(timeSec * safeRate)));
  const startSample = endSample - FFT_SIZE;

  const re = FFT_RE_SCRATCH;
  const im = FFT_IM_SCRATCH;
  im.fill(0);

  for (let i = 0; i < FFT_SIZE; i++) {
    const idx = startSample + i;
    const sample = idx >= 0 && idx < samples.length ? samples[idx] : 0;
    re[i] = sample * BLACKMAN_WINDOW[i];
    if (i < HALF_FFT) {
      const tdSample = idx >= 0 && idx < samples.length ? samples[idx] : 0;
      const quantized = Math.round(128 + tdSample * 127);
      timeDomainOut[i] = Math.max(0, Math.min(255, quantized));
    }
  }

  fftInPlace(re, im);

  const nextMagnitudes =
    prevMagnitudes && prevMagnitudes.length === HALF_FFT
      ? prevMagnitudes
      : new Float32Array(HALF_FFT);
  const smooth = Math.min(0.95, Math.max(0, smoothingTimeConstant));
  const invSmooth = 1 - smooth;
  const dbSpan = MAX_DB - MIN_DB;
  const invNormFactor = 1 / (HALF_FFT * 0.42);
  const invDbSpan255 = 255 / dbSpan;
  const logToDb = 20 / Math.LN10;

  for (let bin = 0; bin < HALF_FFT; bin++) {
    // One-sided real-signal DFT has half the energy of N samples: normalize by (HALF_FFT * 0.42)
    // so full-scale tones hit 0 dBFS matching live Web Audio AnalyserNode brightness & beat blooms.
    const rv = re[bin];
    const iv = im[bin];
    const rawMag = Math.sqrt(rv * rv + iv * iv) * invNormFactor;
    const prev = prevMagnitudes ? prevMagnitudes[bin] : 0;
    const smoothedMag = prev * smooth + rawMag * invSmooth;
    nextMagnitudes[bin] = smoothedMag;

    if (smoothedMag <= 1e-9) {
      frequencyOut[bin] = 0;
    } else {
      const db = Math.log(smoothedMag) * logToDb;
      const scaled = Math.round((db - MIN_DB) * invDbSpan255);
      frequencyOut[bin] = scaled <= 0 ? 0 : scaled >= 255 ? 255 : scaled;
    }
  }

  return nextMagnitudes;
}

/**
 * Decodes an audio Blob and renders the user's High-Pass, Low-Pass, and Gain chain
 * through OfflineAudioContext so exported visualizer frames match live Audio Effects.
 */
export async function renderFilteredPcmForExport(
  audioBlob: Blob,
  effects: AudioEffectsConfig
): Promise<{ samples: Float32Array; sampleRate: number }> {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    throw new Error('Web Audio API is unavailable in this browser.');
  }

  const decodeCtx = new AudioCtx();
  try {
    const arrayBuffer = await audioBlob.arrayBuffer();
    const decoded = await decodeCtx.decodeAudioData(arrayBuffer);

    const OfflineCtx =
      window.OfflineAudioContext ||
      (window as unknown as { webkitOfflineAudioContext: typeof OfflineAudioContext })
        .webkitOfflineAudioContext;

    if (!OfflineCtx) {
      return {
        samples: decoded.getChannelData(0),
        sampleRate: decoded.sampleRate,
      };
    }

    const offline = new OfflineCtx(1, decoded.length, decoded.sampleRate);
    const src = offline.createBufferSource();
    src.buffer = decoded;

    const highPass = offline.createBiquadFilter();
    highPass.type = 'highpass';
    highPass.frequency.value = effects.highPassHz;

    const lowPass = offline.createBiquadFilter();
    lowPass.type = 'lowpass';
    lowPass.frequency.value = effects.lowPassHz;

    const gainNode = offline.createGain();
    gainNode.gain.value = effects.gain;

    src.connect(highPass);
    highPass.connect(lowPass);
    lowPass.connect(gainNode);
    gainNode.connect(offline.destination);
    src.start(0);

    const rendered = await offline.startRendering();
    return {
      samples: rendered.getChannelData(0),
      sampleRate: rendered.sampleRate,
    };
  } finally {
    await decodeCtx.close().catch(() => undefined);
  }
}
