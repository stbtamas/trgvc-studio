import type { LyricCue } from '../types';
import { estimateBpmFromPcm, fftInPlace } from './bpmAnalyzer';
import { shiftLyricCues, sortLyricCues } from './lyrics';

export interface RhythmOnsetPeak {
  timeSec: number;
  strength: number; // 0..1 normalized
}

export interface AudioRhythmProfile {
  detectedBpm: number;
  beatPeriodSec: number;
  beatOriginSec: number; // Phase of strongest beat grid within [0, beatPeriodSec)
  onsetPeaks: RhythmOnsetPeak[];
  hasRhythmicSignal: boolean;
  analyzedStartSec: number;
  analyzedDurationSec: number;
}

export interface ExtractRhythmProfileOptions {
  bpmHint?: number | null;
  startOffsetSec?: number;
  maxDurationSec?: number;
}

export interface LyricAutoSyncAnalysis {
  status: 'unavailable' | 'in-sync' | 'suggested';
  divergesSignificantly: boolean;
  detectedBpm: number;
  beatOriginSec: number;
  currentAvgDivergenceMs: number;
  currentMaxDivergenceMs: number;
  projectedAvgDivergenceMs: number;
  improvementMs: number;
  suggestedShiftSec: number;
  suggestedTempoScale: number;
  adjustmentMode: 'shift' | 'shift-and-tempo';
  confidence: number; // 0..1
  summary: string;
}

export const AUTO_SYNC_THRESHOLDS = {
  significantDivergenceMs: 110,
  minImprovementMs: 75,
  minShiftSec: 0.08,
  maxShiftSearchSec: 2.5,
  shiftStepSec: 0.025,
} as const;

/**
 * Analyzes decoded mono PCM samples via spectral flux onset detection and
 * periodic beat-phase correlation to build a timing profile for lyric alignment.
 */
export function extractRhythmProfileFromPcm(
  channelData: Float32Array,
  sampleRate: number,
  options: ExtractRhythmProfileOptions = {}
): AudioRhythmProfile {
  const startOffsetSec = Number.isFinite(options.startOffsetSec)
    ? Math.max(0, options.startOffsetSec as number)
    : 0;

  if (!channelData || channelData.length === 0 || !Number.isFinite(sampleRate) || sampleRate <= 0) {
    return {
      detectedBpm: 120,
      beatPeriodSec: 0.5,
      beatOriginSec: 0,
      onsetPeaks: [],
      hasRhythmicSignal: false,
      analyzedStartSec: startOffsetSec,
      analyzedDurationSec: 0,
    };
  }

  const maxAnalyzeSamples = Math.min(
    channelData.length,
    Math.floor(sampleRate * (options.maxDurationSec ?? 60))
  );
  const analyzedDurationSec = maxAnalyzeSamples / sampleRate;

  const detectedBpm =
    options.bpmHint && Number.isFinite(options.bpmHint) && options.bpmHint >= 50 && options.bpmHint <= 210
      ? Math.round(options.bpmHint)
      : estimateBpmFromPcm(channelData.subarray(0, maxAnalyzeSamples), sampleRate);
  const beatPeriodSec = 60 / Math.max(50, detectedBpm);

  const fftSize = 512;
  const halfFft = fftSize >> 1;
  // ~10ms hop balances sharp onset precision with fast main-thread execution
  const hopSize = Math.max(128, Math.round(sampleRate * 0.01));
  const frameCount = Math.floor((maxAnalyzeSamples - fftSize) / hopSize);

  if (frameCount < 20) {
    return {
      detectedBpm,
      beatPeriodSec,
      beatOriginSec: 0,
      onsetPeaks: [],
      hasRhythmicSignal: false,
      analyzedStartSec: startOffsetSec,
      analyzedDurationSec,
    };
  }

  const hann = new Float32Array(fftSize);
  for (let i = 0; i < fftSize; i++) {
    hann[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (fftSize - 1)));
  }

  const binHz = sampleRate / fftSize;
  const minBin = Math.max(1, Math.floor(55 / binHz));
  const punchMaxBin = Math.max(minBin + 1, Math.ceil(260 / binHz));
  const maxBin = Math.min(halfFft - 1, Math.ceil(3600 / binHz));

  const re = new Float32Array(fftSize);
  const im = new Float32Array(fftSize);
  const prevMag = new Float32Array(halfFft);
  const rawFlux = new Float32Array(frameCount);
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
      if (f > 0) {
        const diff = mag - prevMag[b];
        if (diff > 0) {
          flux += diff * (b <= punchMaxBin ? 1.65 : 1.0);
        }
      }
      prevMag[b] = mag;
    }
    rawFlux[f] = flux;
    totalFlux += flux;
  }

  if (totalFlux <= 1e-4) {
    return {
      detectedBpm,
      beatPeriodSec,
      beatOriginSec: 0,
      onsetPeaks: [],
      hasRhythmicSignal: false,
      analyzedStartSec: startOffsetSec,
      analyzedDurationSec,
    };
  }

  // Local mean subtraction to isolate transient attacks
  const envRate = sampleRate / hopSize;
  const meanRadius = Math.max(3, Math.round(envRate * 0.16));
  const cleaned = new Float32Array(frameCount);
  let maxCleaned = 0;

  for (let i = 0; i < frameCount; i++) {
    const lo = Math.max(0, i - meanRadius);
    const hi = Math.min(frameCount - 1, i + meanRadius);
    let sum = 0;
    for (let j = lo; j <= hi; j++) sum += rawFlux[j];
    const localMean = sum / (hi - lo + 1);
    const val = Math.max(0, rawFlux[i] - localMean * 1.1);
    cleaned[i] = val;
    if (val > maxCleaned) maxCleaned = val;
  }

  if (maxCleaned <= 1e-5) {
    return {
      detectedBpm,
      beatPeriodSec,
      beatOriginSec: 0,
      onsetPeaks: [],
      hasRhythmicSignal: false,
      analyzedStartSec: startOffsetSec,
      analyzedDurationSec,
    };
  }

  // Extract local onset peaks separated by at least 120ms
  const minPeakGapFrames = Math.max(2, Math.round(envRate * 0.12));
  const threshold = maxCleaned * 0.2;
  const onsetPeaks: RhythmOnsetPeak[] = [];

  let i = 1;
  while (i < frameCount - 1) {
    const v = cleaned[i];
    if (v >= threshold && v >= cleaned[i - 1] && v >= cleaned[i + 1]) {
      // Pick strongest local peak within minPeakGapFrames
      let bestIdx = i;
      const windowEnd = Math.min(frameCount - 2, i + minPeakGapFrames);
      for (let k = i + 1; k <= windowEnd; k++) {
        if (cleaned[k] > cleaned[bestIdx]) {
          bestIdx = k;
        }
      }
      const timeSec = Number(
        (startOffsetSec + (bestIdx * hopSize + halfFft) / sampleRate).toFixed(3)
      );
      const strength = Number(Math.min(1, cleaned[bestIdx] / maxCleaned).toFixed(3));
      onsetPeaks.push({ timeSec, strength });
      i = bestIdx + minPeakGapFrames;
    } else {
      i++;
    }
  }

  // Correlate cleaned onset envelope against candidate beat grid phases [0, beatPeriodSec)
  // Allow fine sub-BPM refinement around detectedBpm so fractional tempos don't phase-drift
  const candidateBpms =
    options.bpmHint && Number.isFinite(options.bpmHint)
      ? [detectedBpm]
      : [-1.0, -0.5, 0, 0.5, 1.0].map((d) => detectedBpm + d);

  const phaseSteps = 48;
  let bestOriginSec = 0;
  let bestRefinedPeriod = beatPeriodSec;
  let bestPhaseScore = -1;

  for (const candBpm of candidateBpms) {
    const period = 60 / Math.max(50, candBpm);
    const beatCount = Math.max(1, Math.floor(analyzedDurationSec / period));
    for (let p = 0; p < phaseSteps; p++) {
      const relOrigin = (p / phaseSteps) * period;
      let phaseScore = 0;
      for (let b = 0; b <= beatCount; b++) {
        const tRel = relOrigin + b * period;
        const frameIdx = Math.round((tRel * sampleRate - halfFft) / hopSize);
        if (frameIdx < 0 || frameIdx >= frameCount) continue;
        const prev = frameIdx > 0 ? cleaned[frameIdx - 1] * 0.45 : 0;
        const next = frameIdx + 1 < frameCount ? cleaned[frameIdx + 1] * 0.45 : 0;
        const localPeak = cleaned[frameIdx] * 0.7 + Math.max(cleaned[frameIdx], prev, next) * 0.3;
        const barWeight = b % 4 === 0 ? 1.15 : 1.0;
        phaseScore += localPeak * barWeight;
      }
      if (phaseScore > bestPhaseScore) {
        bestPhaseScore = phaseScore;
        bestRefinedPeriod = period;
        const absOrigin = startOffsetSec + relOrigin;
        const mod = ((absOrigin % period) + period) % period;
        bestOriginSec = Number(mod.toFixed(3));
      }
    }
  }

  return {
    detectedBpm: Math.round(60 / bestRefinedPeriod),
    beatPeriodSec: bestRefinedPeriod,
    beatOriginSec: bestOriginSec,
    onsetPeaks,
    hasRhythmicSignal: onsetPeaks.length > 0,
    analyzedStartSec: startOffsetSec,
    analyzedDurationSec,
  };
}

/**
 * Computes distance in seconds from timestamp `t` to the nearest beat grid point.
 */
export function getNearestBeatDistanceSec(
  timeSec: number,
  beatPeriodSec: number,
  beatOriginSec: number
): number {
  if (!Number.isFinite(timeSec) || !Number.isFinite(beatPeriodSec) || beatPeriodSec <= 0) {
    return 0;
  }
  const rel = timeSec - beatOriginSec;
  const mod = ((rel % beatPeriodSec) + beatPeriodSec) % beatPeriodSec;
  return Math.min(mod, beatPeriodSec - mod);
}

/**
 * Computes distance & strength to the nearest detected PCM rhythmic onset peak.
 */
function findNearestOnset(
  timeSec: number,
  peaks: RhythmOnsetPeak[]
): { distSec: number; strength: number } | null {
  if (peaks.length === 0) return null;

  let lo = 0;
  let hi = peaks.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (peaks[mid].timeSec < timeSec) lo = mid + 1;
    else hi = mid;
  }

  const candidates = [peaks[lo]];
  if (lo > 0) candidates.push(peaks[lo - 1]);

  let best = candidates[0];
  let bestDist = Math.abs(timeSec - best.timeSec);
  for (let i = 1; i < candidates.length; i++) {
    const d = Math.abs(timeSec - candidates[i].timeSec);
    if (d < bestDist) {
      best = candidates[i];
      bestDist = d;
    }
  }

  return { distSec: bestDist, strength: best.strength };
}

/**
 * Measures combined rhythmic divergence (in seconds) of a single cue start time
 * relative to the audio's detected beat grid and percussive/vocal onset peaks.
 */
function measureTimestampRhythmErrorSec(
  timeSec: number,
  profile: AudioRhythmProfile
): number {
  const beatDist = getNearestBeatDistanceSec(
    timeSec,
    profile.beatPeriodSec,
    profile.beatOriginSec
  );
  const nearestOnset = findNearestOnset(timeSec, profile.onsetPeaks);

  if (!nearestOnset || nearestOnset.distSec > profile.beatPeriodSec * 0.6) {
    return beatDist;
  }

  // Blend beat grid accuracy with actual audio onset energy
  const onsetWeight = 0.38 * Math.max(0.4, nearestOnset.strength);
  return beatDist * (1 - onsetWeight) + nearestOnset.distSec * onsetWeight;
}

function measureCueSetError(
  cueStarts: number[],
  profile: AudioRhythmProfile
): { avgErrorSec: number; maxErrorSec: number } {
  if (cueStarts.length === 0) {
    return { avgErrorSec: 0, maxErrorSec: 0 };
  }
  let sum = 0;
  let maxErr = 0;
  for (const t of cueStarts) {
    const err = measureTimestampRhythmErrorSec(t, profile);
    sum += err;
    if (err > maxErr) maxErr = err;
  }
  return {
    avgErrorSec: sum / cueStarts.length,
    maxErrorSec: maxErr,
  };
}

function scoreTransformedCues(
  cueStarts: number[],
  shiftSec: number,
  tempoScale: number,
  anchorSec: number,
  profile: AudioRhythmProfile,
  maxDuration?: number
): { score: number; avgErrorSec: number; outOfBoundsCount: number } {
  let score = 0;
  let totalError = 0;
  let outOfBoundsCount = 0;
  const sigmaBeat = Math.max(0.055, profile.beatPeriodSec * 0.18);
  const sigmaOnset = 0.095;

  for (const rawT of cueStarts) {
    const t = anchorSec + (rawT - anchorSec) * tempoScale + shiftSec;
    if (t < 0 || (maxDuration && maxDuration > 0 && t > maxDuration - 0.3)) {
      outOfBoundsCount++;
    }
    const clampedT = Math.max(0, t);
    const beatDist = getNearestBeatDistanceSec(
      clampedT,
      profile.beatPeriodSec,
      profile.beatOriginSec
    );
    const beatKernel = Math.exp(-0.5 * Math.pow(beatDist / sigmaBeat, 2));

    const nearestOnset = findNearestOnset(clampedT, profile.onsetPeaks);
    const compressedStrength = nearestOnset ? Math.min(1, 0.55 + 0.45 * nearestOnset.strength) : 0;
    const onsetKernel = nearestOnset
      ? compressedStrength * Math.exp(-0.5 * Math.pow(nearestOnset.distSec / sigmaOnset, 2))
      : 0;

    score += beatKernel * 0.72 + onsetKernel * 0.28;
    totalError += measureTimestampRhythmErrorSec(clampedT, profile);
  }

  const avgScore = score / Math.max(1, cueStarts.length);
  const avgErrorSec = totalError / Math.max(1, cueStarts.length);
  // Prefer minimal displacement & non-clipped cue bounds when multiple beats satisfy alignment
  const displacementPenalty = 0.22 * Math.abs(shiftSec);
  const tempoPenalty = 0.12 * Math.abs(tempoScale - 1);
  const boundsPenalty = outOfBoundsCount * 0.35;

  return {
    score: avgScore - displacementPenalty - tempoPenalty - boundsPenalty,
    avgErrorSec,
    outOfBoundsCount,
  };
}

/**
 * Compares user lyric cue timestamps against the analyzed audio rhythm profile.
 * If the cues diverge significantly from detected beats/onsets, computes a
 * best-fit shift (and optional tempo-scale drift correction when beneficial).
 */
export function analyzeLyricRhythmSync(params: {
  cues: LyricCue[];
  rhythmProfile: AudioRhythmProfile;
  maxDuration?: number;
  trimWindow?: { startSec: number; endSec: number; isTrimmed: boolean } | null;
}): LyricAutoSyncAnalysis {
  const { cues, rhythmProfile, maxDuration, trimWindow } = params;

  if (cues.length === 0 || !rhythmProfile.hasRhythmicSignal) {
    return {
      status: 'unavailable',
      divergesSignificantly: false,
      detectedBpm: rhythmProfile.detectedBpm,
      beatOriginSec: rhythmProfile.beatOriginSec,
      currentAvgDivergenceMs: 0,
      currentMaxDivergenceMs: 0,
      projectedAvgDivergenceMs: 0,
      improvementMs: 0,
      suggestedShiftSec: 0,
      suggestedTempoScale: 1,
      adjustmentMode: 'shift',
      confidence: 0,
      summary: 'Load audio with rhythmic cues to analyze lyric sync.',
    };
  }

  const sorted = sortLyricCues(cues);
  const scopedCues =
    trimWindow && trimWindow.isTrimmed
      ? sorted.filter(
          (c) => c.startTime >= trimWindow.startSec - 0.5 && c.startTime <= trimWindow.endSec + 0.5
        )
      : sorted;
  const activeCues = scopedCues.length > 0 ? scopedCues : sorted;
  const cueStarts = activeCues.map((c) => c.startTime);
  const anchorSec = cueStarts[0];

  const baseline = measureCueSetError(cueStarts, rhythmProfile);
  const currentAvgMs = Math.round(baseline.avgErrorSec * 1000);
  const currentMaxMs = Math.round(baseline.maxErrorSec * 1000);

  // 1. Search best global timestamp shift within [-2.5s, +2.5s]
  let bestShiftSec = 0;
  let bestShiftEval = scoreTransformedCues(cueStarts, 0, 1, anchorSec, rhythmProfile, maxDuration);

  const steps = Math.round(
    AUTO_SYNC_THRESHOLDS.maxShiftSearchSec / AUTO_SYNC_THRESHOLDS.shiftStepSec
  );
  for (let s = -steps; s <= steps; s++) {
    const candidateShift = Number((s * AUTO_SYNC_THRESHOLDS.shiftStepSec).toFixed(3));
    const evaluation = scoreTransformedCues(
      cueStarts,
      candidateShift,
      1,
      anchorSec,
      rhythmProfile,
      maxDuration
    );
    if (evaluation.score > bestShiftEval.score) {
      bestShiftEval = evaluation;
      bestShiftSec = candidateShift;
    }
  }

  // 2. Check for progressive tempo drift (e.g., cues timed at a mismatched BPM) when >= 3 cues span >= 3s
  let bestMode: 'shift' | 'shift-and-tempo' = 'shift';
  let finalShiftSec = bestShiftSec;
  let finalTempoScale = 1;
  let finalProjectedErrorSec = bestShiftEval.avgErrorSec;

  const spanSec = cueStarts.length >= 3 ? cueStarts[cueStarts.length - 1] - cueStarts[0] : 0;
  if (cueStarts.length >= 3 && spanSec >= 3) {
    let bestTempoEval = bestShiftEval;
    let bestTempoScale = 1;
    let bestTempoShift = bestShiftSec;

    // Coarse search for tempo scale drift in [0.86 .. 1.14]
    for (let scalePct = 86; scalePct <= 114; scalePct += 2) {
      if (scalePct === 100) continue;
      const scale = scalePct / 100;
      const narrowSteps = Math.round(1.0 / AUTO_SYNC_THRESHOLDS.shiftStepSec);
      for (let s = -narrowSteps; s <= narrowSteps; s++) {
        const shift = Number((s * AUTO_SYNC_THRESHOLDS.shiftStepSec).toFixed(3));
        const evaluation = scoreTransformedCues(
          cueStarts,
          shift,
          scale,
          anchorSec,
          rhythmProfile,
          maxDuration
        );
        if (evaluation.score > bestTempoEval.score) {
          bestTempoEval = evaluation;
          bestTempoScale = scale;
          bestTempoShift = shift;
        }
      }
    }

    const extraErrorReductionSec = bestShiftEval.avgErrorSec - bestTempoEval.avgErrorSec;
    if (
      bestTempoScale !== 1 &&
      extraErrorReductionSec >= 0.065 &&
      bestTempoEval.avgErrorSec < bestShiftEval.avgErrorSec * 0.65
    ) {
      bestMode = 'shift-and-tempo';
      finalShiftSec = bestTempoShift;
      finalTempoScale = bestTempoScale;
      finalProjectedErrorSec = bestTempoEval.avgErrorSec;
    }
  }

  const projectedAvgMs = Math.round(finalProjectedErrorSec * 1000);
  const improvementMs = Math.max(0, currentAvgMs - projectedAvgMs);

  const hasMeaningfulAdjustment =
    Math.abs(finalShiftSec) >= AUTO_SYNC_THRESHOLDS.minShiftSec || bestMode === 'shift-and-tempo';

  const divergesSignificantly =
    hasMeaningfulAdjustment &&
    ((currentAvgMs >= AUTO_SYNC_THRESHOLDS.significantDivergenceMs &&
      improvementMs >= AUTO_SYNC_THRESHOLDS.minImprovementMs) ||
      (bestMode === 'shift-and-tempo' &&
        currentMaxMs >= 145 &&
        improvementMs >= 65 &&
        projectedAvgMs <= currentAvgMs * 0.55));

  if (!divergesSignificantly) {
    return {
      status: 'in-sync',
      divergesSignificantly: false,
      detectedBpm: rhythmProfile.detectedBpm,
      beatOriginSec: rhythmProfile.beatOriginSec,
      currentAvgDivergenceMs: currentAvgMs,
      currentMaxDivergenceMs: currentMaxMs,
      projectedAvgDivergenceMs: currentAvgMs,
      improvementMs: 0,
      suggestedShiftSec: 0,
      suggestedTempoScale: 1,
      adjustmentMode: 'shift',
      confidence: Number(Math.max(0.5, 1 - currentAvgMs / 350).toFixed(2)),
      summary: `Lyrics locked to ${rhythmProfile.detectedBpm} BPM rhythm (±${currentAvgMs}ms).`,
    };
  }

  const shiftDirection = finalShiftSec >= 0 ? `+${finalShiftSec.toFixed(2)}s` : `${finalShiftSec.toFixed(2)}s`;
  const tempoNote =
    bestMode === 'shift-and-tempo'
      ? ` & ${(finalTempoScale * 100).toFixed(0)}% tempo fit`
      : '';
  const directionVerb =
    bestMode === 'shift-and-tempo'
      ? 'drift from'
      : finalShiftSec < 0
        ? 'trail behind'
        : 'lead ahead of';
  const confidence = Number(
    Math.min(0.99, Math.max(0.55, improvementMs / Math.max(120, currentAvgMs))).toFixed(2)
  );

  return {
    status: 'suggested',
    divergesSignificantly: true,
    detectedBpm: rhythmProfile.detectedBpm,
    beatOriginSec: rhythmProfile.beatOriginSec,
    currentAvgDivergenceMs: currentAvgMs,
    currentMaxDivergenceMs: currentMaxMs,
    projectedAvgDivergenceMs: projectedAvgMs,
    improvementMs,
    suggestedShiftSec: Number(finalShiftSec.toFixed(2)),
    suggestedTempoScale: Number(finalTempoScale.toFixed(3)),
    adjustmentMode: bestMode,
    confidence,
    summary: `Cues ${directionVerb} ${rhythmProfile.detectedBpm} BPM beat by ~${currentAvgMs}ms · Best-fit: ${shiftDirection}${tempoNote}`,
  };
}

/**
 * Applies a computed best-fit auto-sync adjustment to lyric cues while preserving
 * minimum duration (0.3s) and clamping safely within [0, maxDuration].
 */
export function applyBestFitLyricSync(
  cues: LyricCue[],
  analysis: Pick<LyricAutoSyncAnalysis, 'suggestedShiftSec' | 'suggestedTempoScale' | 'adjustmentMode'>,
  maxDuration?: number
): LyricCue[] {
  if (cues.length === 0) return cues;

  if (analysis.adjustmentMode === 'shift' || Math.abs(analysis.suggestedTempoScale - 1) < 0.005) {
    return shiftLyricCues(cues, analysis.suggestedShiftSec, maxDuration);
  }

  const sorted = sortLyricCues(cues);
  const anchorSec = sorted[0].startTime;
  const cap = Number.isFinite(maxDuration) && (maxDuration ?? 0) > 0 ? (maxDuration as number) : null;
  const scale = analysis.suggestedTempoScale;
  const shift = analysis.suggestedShiftSec;

  return cues.map((cue) => {
    const duration = Math.max(0.3, cue.endTime - cue.startTime);
    const scaledDuration = Math.max(0.3, duration * scale);
    let nextStart = anchorSec + (cue.startTime - anchorSec) * scale + shift;
    nextStart = Number(Math.max(0, nextStart).toFixed(2));
    if (cap !== null) {
      nextStart = Number(Math.min(Math.max(0, cap - 0.3), nextStart).toFixed(2));
    }
    const rawEnd = Number((nextStart + scaledDuration).toFixed(2));
    const nextEnd = cap !== null ? Number(Math.min(cap, Math.max(nextStart + 0.3, rawEnd)).toFixed(2)) : rawEnd;
    return {
      ...cue,
      startTime: nextStart,
      endTime: nextEnd,
    };
  });
}
