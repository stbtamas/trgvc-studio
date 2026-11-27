export const BPM_LIMITS = {
  min: 50,
  max: 210,
  defaultBpm: 120,
} as const;

export function clampBpm(bpm: number): number {
  if (!Number.isFinite(bpm)) return BPM_LIMITS.defaultBpm;
  return Math.round(Math.min(BPM_LIMITS.max, Math.max(BPM_LIMITS.min, bpm)));
}

/**
 * In-place iterative Cooley-Tukey radix-2 FFT for real+imag arrays of power-of-2 length.
 */
export function fftInPlace(re: Float32Array, im: Float32Array): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) {
      j ^= bit;
    }
    j ^= bit;
    if (i < j) {
      const tr = re[i];
      re[i] = re[j];
      re[j] = tr;
      const ti = im[i];
      im[i] = im[j];
      im[j] = ti;
    }
  }

  for (let len = 2; len <= n; len <<= 1) {
    const half = len >> 1;
    const ang = (-2 * Math.PI) / len;
    const wStepRe = Math.cos(ang);
    const wStepIm = Math.sin(ang);

    for (let i = 0; i < n; i += len) {
      let wRe = 1;
      let wIm = 0;
      for (let j = 0; j < half; j++) {
        const uRe = re[i + j];
        const uIm = im[i + j];
        const vRe = re[i + j + half] * wRe - im[i + j + half] * wIm;
        const vIm = re[i + j + half] * wIm + im[i + j + half] * wRe;

        re[i + j] = uRe + vRe;
        im[i + j] = uIm + vIm;
        re[i + j + half] = uRe - vRe;
        im[i + j + half] = uIm - vIm;

        const nextWRe = wRe * wStepRe - wIm * wStepIm;
        wIm = wRe * wStepIm + wIm * wStepRe;
        wRe = nextWRe;
      }
    }
  }
}

/**
 * Analyzes PCM audio via windowed FFT spectral flux across percussive frequency bands
 * and autocorrelation tempo estimation to suggest a BPM value.
 */
export function estimateBpmFromPcm(
  channelData: Float32Array,
  sampleRate: number
): number {
  if (!channelData || channelData.length === 0 || !Number.isFinite(sampleRate) || sampleRate <= 0) {
    return BPM_LIMITS.defaultBpm;
  }

  // Analyze up to the first 45 seconds for fast, responsive initial-upload detection
  const maxSamples = Math.min(channelData.length, Math.floor(sampleRate * 45));
  if (maxSamples < sampleRate * 2) {
    return BPM_LIMITS.defaultBpm;
  }

  const fftSize = 512;
  const halfFft = fftSize >> 1;
  // ~5ms hop size gives ~200 Hz onset-envelope resolution (< 1 BPM lag quantization)
  const hopSize = Math.max(64, Math.round(sampleRate * 0.005));
  const frameCount = Math.floor((maxSamples - fftSize) / hopSize);

  if (frameCount < 160) {
    return BPM_LIMITS.defaultBpm;
  }

  // Hann window coefficients
  const hann = new Float32Array(fftSize);
  for (let i = 0; i < fftSize; i++) {
    hann[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (fftSize - 1)));
  }

  // Focus spectral flux on low-end kick (40-220Hz) + percussive mid attack (220-2400Hz)
  const binHz = sampleRate / fftSize;
  const minBin = Math.max(1, Math.floor(40 / binHz));
  const kickMaxBin = Math.max(minBin + 1, Math.ceil(220 / binHz));
  const maxBin = Math.min(halfFft - 1, Math.ceil(2400 / binHz));

  const re = new Float32Array(fftSize);
  const im = new Float32Array(fftSize);
  const prevMag = new Float32Array(halfFft);
  const onset = new Float32Array(frameCount);

  let totalFlux = 0;

  for (let f = 0; f < frameCount; f++) {
    const offset = f * hopSize;
    for (let i = 0; i < fftSize; i++) {
      re[i] = channelData[offset + i] * hann[i];
      im[i] = 0;
    }

    fftInPlace(re, im);

    let flux = 0;
    for (let b = minBin; b <= maxBin; b++) {
      const mag = Math.hypot(re[b], im[b]);
      const diff = mag - prevMag[b];
      if (diff > 0) {
        const bandWeight = b <= kickMaxBin ? 1.8 : 0.9;
        flux += diff * bandWeight;
      }
      prevMag[b] = mag;
    }

    onset[f] = flux;
    totalFlux += flux;
  }

  if (totalFlux <= 1e-4) {
    return BPM_LIMITS.defaultBpm;
  }

  // Local mean subtraction & half-wave rectification to sharpen percussive peaks
  const envRate = sampleRate / hopSize;
  const meanRadius = Math.max(4, Math.round(envRate * 0.15));
  const rawCleaned = new Float32Array(frameCount);
  let cleanedEnergy = 0;

  for (let i = 0; i < frameCount; i++) {
    const lo = Math.max(0, i - meanRadius);
    const hi = Math.min(frameCount - 1, i + meanRadius);
    let localSum = 0;
    for (let j = lo; j <= hi; j++) localSum += onset[j];
    const localMean = localSum / (hi - lo + 1);
    const val = Math.max(0, onset[i] - localMean * 1.05);
    rawCleaned[i] = val;
    cleanedEnergy += val * val;
  }

  if (cleanedEnergy <= 1e-6) {
    return BPM_LIMITS.defaultBpm;
  }

  // Light 3-tap temporal smoothing avoids narrow-pulse cancellation on fractional beat lags
  const cleaned = new Float32Array(frameCount);
  for (let i = 0; i < frameCount; i++) {
    const prev = i > 0 ? rawCleaned[i - 1] : 0;
    const next = i < frameCount - 1 ? rawCleaned[i + 1] : 0;
    cleaned[i] = prev * 0.25 + rawCleaned[i] * 0.5 + next * 0.25;
  }

  // Autocorrelation over candidate tempos [60..185 BPM]
  const minBpmSearch = 60;
  const maxBpmSearch = 185;
  const minLag = Math.max(2, Math.floor((60 * envRate) / maxBpmSearch));
  const maxLag = Math.min(Math.floor(frameCount / 2), Math.ceil((60 * envRate) / minBpmSearch));

  if (maxLag <= minLag) {
    return BPM_LIMITS.defaultBpm;
  }

  const rawCorr = new Float32Array(maxLag + 1);
  const scores = new Float32Array(maxLag + 1);
  let bestLag = minLag;
  let bestScore = -1;

  for (let lag = minLag; lag <= maxLag; lag++) {
    let corr = 0;
    const limit = frameCount - lag;
    for (let i = 0; i < limit; i++) {
      corr += cleaned[i] * cleaned[i + lag];
    }
    const normalizedCorr = corr / Math.max(1, limit);
    rawCorr[lag] = normalizedCorr;

    // Gentle log-normal perceptual preference around 120 BPM to resolve octave ambiguity
    const candidateBpm = (60 * envRate) / lag;
    const octaveBias = Math.exp(
      -0.5 * Math.pow(Math.log2(candidateBpm / 120) / 0.58, 2)
    );
    const score = normalizedCorr * octaveBias;
    scores[lag] = score;

    if (score > bestScore) {
      bestScore = score;
      bestLag = lag;
    }
  }

  // If the 2x faster lag (half-lag) has nearly equal raw correlation, prefer the true beat pulse
  const halfLag = Math.round(bestLag / 2);
  if (halfLag >= minLag && halfLag <= maxLag) {
    let localHalfPeak = halfLag;
    for (let l = Math.max(minLag, halfLag - 2); l <= Math.min(maxLag, halfLag + 2); l++) {
      if (rawCorr[l] > rawCorr[localHalfPeak]) localHalfPeak = l;
    }
    const doubleBpm = (60 * envRate) / localHalfPeak;
    if (doubleBpm <= 175 && rawCorr[localHalfPeak] >= rawCorr[bestLag] * 0.72) {
      bestLag = localHalfPeak;
    }
  }

  // Parabolic refinement around bestLag using unbiased rawCorr for sub-frame BPM accuracy
  let refinedLag = bestLag;
  if (bestLag > minLag && bestLag < maxLag) {
    const sPrev = rawCorr[bestLag - 1];
    const sCurr = rawCorr[bestLag];
    const sNext = rawCorr[bestLag + 1];
    const denom = 2 * (2 * sCurr - sPrev - sNext);
    if (Math.abs(denom) > 1e-9) {
      const shift = (sPrev - sNext) / denom;
      refinedLag = bestLag + Math.max(-0.5, Math.min(0.5, shift));
    }
  }

  const estimated = (60 * envRate) / refinedLag;
  return clampBpm(estimated);
}

export interface DetectedMusicalKey {
  label: string;
  tonic: string;
  mode: 'Major' | 'Minor';
  confidence: number;
}

const CAMELOT_MAJOR_MAP: Record<string, string> = {
  C: '8B',
  G: '9B',
  D: '10B',
  A: '11B',
  E: '12B',
  B: '1B',
  'F#': '2B',
  'C#': '3B',
  Ab: '4B',
  Eb: '5B',
  Bb: '6B',
  F: '7B',
};

const CAMELOT_MINOR_MAP: Record<string, string> = {
  A: '8A',
  E: '9A',
  B: '10A',
  'F#': '11A',
  'C#': '12A',
  Ab: '1A',
  Eb: '2A',
  Bb: '3A',
  F: '4A',
  C: '5A',
  G: '6A',
  D: '7A',
};

/**
 * Returns the standard DJ / studio Camelot Wheel harmonic mixing code
 * (e.g. "A Minor" -> "8A", "C Major" -> "8B") for a detected musical key.
 */
export function formatCamelotKey(key: DetectedMusicalKey | null | undefined): string | null {
  if (!key) return null;
  const map = key.mode === 'Minor' ? CAMELOT_MINOR_MAP : CAMELOT_MAJOR_MAP;
  return map[key.tonic] ?? null;
}

export interface KeyIndicatorPresentation {
  detected: boolean;
  label: string;
  shortLabel: string;
  camelot: string | null;
  confidencePct: number | null;
  confidenceTier: 'high' | 'medium' | 'low' | 'none';
}

export function formatDetectedKeyIndicator(
  key: DetectedMusicalKey | null | undefined
): KeyIndicatorPresentation {
  if (!key) {
    return {
      detected: false,
      label: 'Undetermined',
      shortLabel: '—',
      camelot: null,
      confidencePct: null,
      confidenceTier: 'none',
    };
  }

  const camelot = formatCamelotKey(key);
  const confidencePct = Math.round(
    Math.min(1, Math.max(0, Number.isFinite(key.confidence) ? key.confidence : 0)) * 100
  );
  const confidenceTier =
    confidencePct >= 70 ? 'high' : confidencePct >= 45 ? 'medium' : 'low';
  const shortLabel = `${key.tonic}${key.mode === 'Minor' ? 'm' : ''}`;

  return {
    detected: true,
    label: key.label,
    shortLabel,
    camelot,
    confidencePct,
    confidenceTier,
  };
}

const PITCH_CLASS_NAMES = [
  'C',
  'C#',
  'D',
  'Eb',
  'E',
  'F',
  'F#',
  'G',
  'Ab',
  'A',
  'Bb',
  'B',
] as const;

// Krumhansl-Schmuckler tonal hierarchy key profiles (pitch-class weights C..B)
const MAJOR_KEY_PROFILE = [
  6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88,
] as const;
const MINOR_KEY_PROFILE = [
  6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17,
] as const;

function pearsonCorrelation(x: Float64Array, profile: readonly number[], shift: number): number {
  let sumX = 0;
  let sumY = 0;
  for (let i = 0; i < 12; i++) {
    sumX += x[(i + shift) % 12];
    sumY += profile[i];
  }
  const meanX = sumX / 12;
  const meanY = sumY / 12;

  let num = 0;
  let denX = 0;
  let denY = 0;
  for (let i = 0; i < 12; i++) {
    const dx = x[(i + shift) % 12] - meanX;
    const dy = profile[i] - meanY;
    num += dx * dy;
    denX += dx * dx;
    denY += dy * dy;
  }

  const denom = Math.sqrt(denX * denY);
  return denom > 1e-12 ? num / denom : 0;
}

/**
 * Estimates the musical key (tonic + Major/Minor) from mono PCM audio by computing
 * an FFT-based 12-bin harmonic chromagram across tonal frequency bands (85-1800 Hz)
 * and correlating against Krumhansl-Schmuckler key profiles.
 */
export function estimateKeyFromPcm(
  channelData: Float32Array,
  sampleRate: number
): DetectedMusicalKey | null {
  if (!channelData || channelData.length === 0 || !Number.isFinite(sampleRate) || sampleRate <= 0) {
    return null;
  }

  // Analyze up to 45 seconds of audio for responsive key detection
  const maxSamples = Math.min(channelData.length, Math.floor(sampleRate * 45));
  if (maxSamples < Math.floor(sampleRate * 0.5)) {
    return null;
  }

  // Choose power-of-2 FFT size with <= ~3 Hz bin resolution while fitting inside maxSamples
  const targetFft = sampleRate >= 32000 ? 16384 : 8192;
  let fftSize = targetFft;
  while (fftSize > maxSamples && fftSize > 2048) {
    fftSize >>= 1;
  }
  if (maxSamples < fftSize) {
    return null;
  }

  const hann = new Float32Array(fftSize);
  for (let i = 0; i < fftSize; i++) {
    hann[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (fftSize - 1)));
  }

  const halfFft = fftSize >> 1;
  const binHz = sampleRate / fftSize;
  // Focus on tonal fundamentals & lower harmonics (85 Hz .. 1800 Hz) to suppress sub-bass kick thump
  const minBin = Math.max(1, Math.ceil(85 / binHz));
  const maxBin = Math.min(halfFft - 1, Math.floor(1800 / binHz));

  if (maxBin <= minBin) {
    return null;
  }

  // Precompute nearest semitone pitch class and log-frequency normalized Gaussian weight per FFT bin
  const binPitchClass = new Int8Array(maxBin + 1);
  const binWeight = new Float32Array(maxBin + 1);
  const pcWeightSum = new Float64Array(12);
  for (let b = minBin; b <= maxBin; b++) {
    const freq = b * binHz;
    const midiFloat = 69 + 12 * Math.log2(freq / 440);
    const nearestMidi = Math.round(midiFloat);
    const semitoneOffset = midiFloat - nearestMidi; // -0.5..0.5
    const pc = ((nearestMidi % 12) + 12) % 12;
    binPitchClass[b] = pc;
    // Emphasize 12-TET semitone centers; dividing by pcWeightSum below removes bin-density bias
    const weight = Math.exp(-0.5 * Math.pow(semitoneOffset / 0.25, 2));
    binWeight[b] = weight;
    pcWeightSum[pc] += weight;
  }

  const maxFrames = 48;
  const availableSpan = maxSamples - fftSize;
  const frameCount = Math.min(maxFrames, Math.max(1, Math.floor(availableSpan / (fftSize >> 1)) + 1));
  const step = frameCount > 1 ? Math.floor(availableSpan / (frameCount - 1)) : 0;

  const re = new Float32Array(fftSize);
  const im = new Float32Array(fftSize);
  const chroma = new Float64Array(12);
  let totalChromaEnergy = 0;

  for (let f = 0; f < frameCount; f++) {
    const offset = f * step;
    let frameEnergy = 0;
    for (let i = 0; i < fftSize; i++) {
      const s = channelData[offset + i];
      frameEnergy += s * s;
      re[i] = s * hann[i];
      im[i] = 0;
    }

    // Skip near-silent frames (e.g., fade-ins/gaps)
    if (frameEnergy / fftSize < 1e-7) {
      continue;
    }

    fftInPlace(re, im);

    const frameChroma = new Float64Array(12);
    for (let b = minBin; b <= maxBin; b++) {
      const mag = Math.hypot(re[b], im[b]);
      const weighted = mag * mag * binWeight[b];
      const pc = binPitchClass[b];
      frameChroma[pc] += weighted;
    }

    let frameChromaSum = 0;
    for (let pc = 0; pc < 12; pc++) {
      if (pcWeightSum[pc] > 0) {
        frameChroma[pc] /= pcWeightSum[pc];
      }
      frameChromaSum += frameChroma[pc];
    }

    if (frameChromaSum > 1e-9) {
      // L2-normalize per frame so loud transients don't drown sustained harmonic passages
      let normSq = 0;
      for (let pc = 0; pc < 12; pc++) {
        normSq += frameChroma[pc] * frameChroma[pc];
      }
      const norm = Math.sqrt(normSq);
      if (norm > 1e-9) {
        for (let pc = 0; pc < 12; pc++) {
          const val = frameChroma[pc] / norm;
          chroma[pc] += val;
          totalChromaEnergy += val;
        }
      }
    }
  }

  if (totalChromaEnergy <= 1e-6) {
    return null;
  }

  // Reject flat/atonal spectra (e.g., white noise) using pitch-class coefficient of variation
  let meanChroma = 0;
  for (let pc = 0; pc < 12; pc++) meanChroma += chroma[pc];
  meanChroma /= 12;
  let variance = 0;
  for (let pc = 0; pc < 12; pc++) {
    const diff = chroma[pc] - meanChroma;
    variance += diff * diff;
  }
  const cv = meanChroma > 0 ? Math.sqrt(variance / 12) / meanChroma : 0;
  if (cv < 0.22) {
    return null;
  }

  let bestTonicIdx = 0;
  let bestMode: 'Major' | 'Minor' = 'Major';
  let bestCorr = -Infinity;

  for (let tonic = 0; tonic < 12; tonic++) {
    const majorCorr = pearsonCorrelation(chroma, MAJOR_KEY_PROFILE, tonic);
    if (majorCorr > bestCorr) {
      bestCorr = majorCorr;
      bestTonicIdx = tonic;
      bestMode = 'Major';
    }

    const minorCorr = pearsonCorrelation(chroma, MINOR_KEY_PROFILE, tonic);
    if (minorCorr > bestCorr) {
      bestCorr = minorCorr;
      bestTonicIdx = tonic;
      bestMode = 'Minor';
    }
  }

  if (!Number.isFinite(bestCorr) || bestCorr < 0.2) {
    return null;
  }

  const tonicName = PITCH_CLASS_NAMES[bestTonicIdx];
  return {
    label: `${tonicName} ${bestMode}`,
    tonic: tonicName,
    mode: bestMode,
    confidence: Math.round(Math.max(0, Math.min(1, bestCorr)) * 100) / 100,
  };
}

/**
 * Extracts normalized waveform peaks (0.08..1.0) directly from decoded mono PCM data.
 */
export function extractWaveformPeaksFromPcm(
  channelData: Float32Array,
  barCount = 360
): number[] {
  const blockSize = Math.max(1, Math.floor(channelData.length / barCount));
  const peaks: number[] = [];

  let maxPeak = 0.001;
  for (let i = 0; i < barCount; i++) {
    const start = i * blockSize;
    const end = Math.min(channelData.length, start + blockSize);
    let sumSq = 0;
    const stride = Math.max(1, Math.floor((end - start) / 48));
    let count = 0;
    for (let j = start; j < end; j += stride) {
      const s = channelData[j];
      sumSq += s * s;
      count++;
    }
    const rms = count > 0 ? Math.sqrt(sumSq / count) : 0;
    if (rms > maxPeak) maxPeak = rms;
    peaks.push(rms);
  }

  return peaks.map((p) => Math.max(0.08, Math.min(1, p / maxPeak)));
}

/**
 * Pure zero-dependency RIFF/WAVE PCM decoder (8/16/24-bit integer & 32-bit float).
 * Allows instant, deterministic PCM waveform analysis even before a browser AudioContext
 * has resumed or in headless environments.
 */
export function decodePcmWavBuffer(
  arrayBuffer: ArrayBuffer
): { channelData: Float32Array; sampleRate: number; duration: number } | null {
  if (!arrayBuffer || arrayBuffer.byteLength < 44) return null;
  const view = new DataView(arrayBuffer);

  // Check "RIFF" and "WAVE" magic markers
  if (
    view.getUint32(0, false) !== 0x52494646 ||
    view.getUint32(8, false) !== 0x57415645
  ) {
    return null;
  }

  let offset = 12;
  let audioFormat = 0;
  let numChannels = 0;
  let sampleRate = 0;
  let bitsPerSample = 0;
  let dataOffset = -1;
  let dataSize = 0;

  while (offset + 8 <= arrayBuffer.byteLength) {
    const chunkId = view.getUint32(offset, false);
    const chunkSize = view.getUint32(offset + 4, true);
    const bodyStart = offset + 8;

    if (chunkId === 0x666d7420 && bodyStart + 16 <= arrayBuffer.byteLength) {
      audioFormat = view.getUint16(bodyStart, true);
      numChannels = view.getUint16(bodyStart + 2, true);
      sampleRate = view.getUint32(bodyStart + 4, true);
      bitsPerSample = view.getUint16(bodyStart + 14, true);
    } else if (chunkId === 0x64617461) {
      dataOffset = bodyStart;
      dataSize = Math.min(chunkSize, arrayBuffer.byteLength - bodyStart);
      break;
    }

    const paddedSize = chunkSize + (chunkSize & 1);
    offset = bodyStart + paddedSize;
    if (paddedSize <= 0) break;
  }

  if (
    dataOffset < 0 ||
    dataSize <= 0 ||
    sampleRate <= 0 ||
    numChannels <= 0 ||
    (audioFormat !== 1 && audioFormat !== 3)
  ) {
    return null;
  }

  const bytesPerSample = bitsPerSample / 8;
  if (
    (audioFormat === 1 && bytesPerSample !== 1 && bytesPerSample !== 2 && bytesPerSample !== 3) ||
    (audioFormat === 3 && bytesPerSample !== 4)
  ) {
    return null;
  }

  const frameStride = bytesPerSample * numChannels;
  const totalFrames = Math.floor(dataSize / frameStride);
  if (totalFrames <= 0) return null;

  const mono = new Float32Array(totalFrames);
  const invChannels = 1 / numChannels;

  for (let frame = 0; frame < totalFrames; frame++) {
    let sum = 0;
    const frameByte = dataOffset + frame * frameStride;
    for (let ch = 0; ch < numChannels; ch++) {
      const samplePos = frameByte + ch * bytesPerSample;
      let sample = 0;
      if (audioFormat === 3 && bytesPerSample === 4) {
        sample = view.getFloat32(samplePos, true);
      } else if (bytesPerSample === 2) {
        sample = view.getInt16(samplePos, true) / 32768;
      } else if (bytesPerSample === 1) {
        sample = (view.getUint8(samplePos) - 128) / 128;
      } else if (bytesPerSample === 3) {
        const b0 = view.getUint8(samplePos);
        const b1 = view.getUint8(samplePos + 1);
        const b2 = view.getUint8(samplePos + 2);
        let val = b0 | (b1 << 8) | (b2 << 16);
        if (val & 0x800000) val |= ~0xffffff;
        sample = val / 8388608;
      }
      sum += sample;
    }
    mono[frame] = Math.max(-1, Math.min(1, sum * invChannels));
  }

  return {
    channelData: mono,
    sampleRate,
    duration: totalFrames / sampleRate,
  };
}

export interface DecodedAudioData {
  channelData: Float32Array;
  sampleRate: number;
  duration: number;
}

/**
 * Decodes an uploaded audio Blob into mono PCM samples so trimming and beat-peak
 * analysis can inspect any slice instantaneously without re-decoding.
 */
export async function decodeAudioForStudio(blob: Blob): Promise<DecodedAudioData | null> {
  try {
    const arrayBuffer = await blob.arrayBuffer();

    // Instant zero-dependency fast-path for standard PCM RIFF/WAVE files (works before AudioContext gesture)
    const fastWav = decodePcmWavBuffer(arrayBuffer);
    if (fastWav && fastWav.channelData.length > 0 && fastWav.sampleRate > 0) {
      return fastWav;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    const ctx = new AudioCtx();
    try {
      const audioBuffer = await ctx.decodeAudioData(arrayBuffer);
      const channelCopy = new Float32Array(audioBuffer.getChannelData(0));
      return {
        channelData: channelCopy,
        sampleRate: audioBuffer.sampleRate,
        duration: audioBuffer.duration,
      };
    } finally {
      await ctx.close().catch(() => undefined);
    }
  } catch {
    return null;
  }
}

/**
 * Decodes an uploaded audio Blob once to extract high-resolution waveform peaks,
 * a frequency-analyzed suggested BPM value, and the detected musical key.
 */
export async function analyzeUploadedAudio(
  blob: Blob,
  barCount = 360
): Promise<{ peaks: number[]; suggestedBpm: number; detectedKey: DetectedMusicalKey | null }> {
  const decoded = await decodeAudioForStudio(blob);
  if (!decoded) {
    return {
      peaks: Array.from({ length: barCount }, (_, i) => 0.22 + 0.45 * Math.abs(Math.sin(i * 0.12))),
      suggestedBpm: BPM_LIMITS.defaultBpm,
      detectedKey: null,
    };
  }

  return {
    peaks: extractWaveformPeaksFromPcm(decoded.channelData, barCount),
    suggestedBpm: estimateBpmFromPcm(decoded.channelData, decoded.sampleRate),
    detectedKey: estimateKeyFromPcm(decoded.channelData, decoded.sampleRate),
  };
}
