export interface FrequencyMeterOptions {
  bandCount?: number;
  minFreqHz?: number;
  maxFreqHz?: number;
  sampleRate?: number;
}

/**
 * Downsamples linear FFT byte magnitudes into logarithmically spaced
 * perceptual frequency bands in [0, 1] so bass, mid, and treble energy
 * distribute cleanly like a studio RTA spectrum analyzer.
 */
export function computeLogFrequencyBands(
  frequencyData: Uint8Array,
  options: FrequencyMeterOptions = {}
): Float32Array {
  const bandCount = Math.max(4, Math.min(128, Math.round(options.bandCount ?? 32)));
  const sampleRate = Math.max(8000, options.sampleRate ?? 48000);
  const minFreqHz = Math.max(20, options.minFreqHz ?? 40);
  const nyquist = sampleRate / 2;
  const maxFreqHz = Math.min(nyquist, Math.max(minFreqHz * 2, options.maxFreqHz ?? 16000));

  const out = new Float32Array(bandCount);
  const binCount = frequencyData.length;
  if (binCount === 0) return out;

  const logMin = Math.log(minFreqHz);
  const logMax = Math.log(maxFreqHz);
  const hzPerBin = nyquist / binCount;

  for (let b = 0; b < bandCount; b++) {
    const fStart = Math.exp(logMin + ((logMax - logMin) * b) / bandCount);
    const fEnd = Math.exp(logMin + ((logMax - logMin) * (b + 1)) / bandCount);

    const startBin = Math.max(0, Math.min(binCount - 1, Math.floor(fStart / hzPerBin)));
    const endBin = Math.max(startBin, Math.min(binCount - 1, Math.ceil(fEnd / hzPerBin)));

    let peak = 0;
    let sum = 0;
    let count = 0;
    for (let i = startBin; i <= endBin; i++) {
      const val = frequencyData[i] / 255;
      if (val > peak) peak = val;
      sum += val;
      count++;
    }
    const avg = count > 0 ? sum / count : 0;
    // Blend peak & average for responsive transients without losing body
    out[b] = Math.min(1, Math.max(0, peak * 0.65 + avg * 0.35));
  }

  return out;
}

/**
 * Updates peak-hold cap levels in-place (or returns updated Float32Array)
 * with instant attack and smooth linear decay.
 */
export function stepPeakHoldLevels(
  peaks: Float32Array,
  bands: Float32Array,
  decayPerFrame = 0.016
): Float32Array {
  const len = Math.min(peaks.length, bands.length);
  for (let i = 0; i < len; i++) {
    const decayed = Math.max(0, peaks[i] - decayPerFrame);
    peaks[i] = Math.max(decayed, bands[i]);
  }
  return peaks;
}
