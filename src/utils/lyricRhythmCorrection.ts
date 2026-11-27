import type { LyricCue } from '../types';
import {
  decodePcmWavBuffer,
  estimateBpmFromPcm,
  extractWaveformPeaksFromPcm,
} from './bpmAnalyzer';
import {
  extractRhythmProfileFromPcm,
  getNearestBeatDistanceSec,
} from './lyricAutoSync';
import { sortLyricCues } from './lyrics';

export { decodePcmWavBuffer };

export type RhythmCorrectionMode = 'per-cue-peak' | 'global-plus-peak' | 'downbeat-peak';

export interface DetectedBeatPeak {
  timeSec: number;
  strength: number; // 0..1 normalized prominence
  amplitude: number; // 0..1 local waveform RMS amplitude
  isDownbeat: boolean;
  source: 'pcm-transient' | 'waveform-peak';
}

export interface RhythmCorrectionOptions {
  mode: RhythmCorrectionMode;
  maxSnapWindowMs: number;
  strengthPct: number; // 0..100
  minPeakStrength: number; // 0.1..0.85
  preserveDurations: boolean;
  preventOverlaps: boolean;
  maxDuration?: number;
}

export const DEFAULT_RHYTHM_CORRECTION_OPTIONS: RhythmCorrectionOptions = {
  mode: 'per-cue-peak',
  maxSnapWindowMs: 350,
  strengthPct: 100,
  minPeakStrength: 0.32,
  preserveDurations: true,
  preventOverlaps: true,
};

export interface CuePeakCorrectionItem {
  cueId: string;
  text: string;
  originalStartSec: number;
  originalEndSec: number;
  correctedStartSec: number;
  correctedEndSec: number;
  targetPeakSec: number | null;
  targetPeakStrength: number;
  targetIsDownbeat: boolean;
  deltaMs: number;
  beforeErrorMs: number;
  afterErrorMs: number;
  shifted: boolean;
}

export interface LyricRhythmCorrectionPlan {
  status: 'unavailable' | 'aligned' | 'needs-correction';
  mode: RhythmCorrectionMode;
  detectedBpm: number;
  beatPeaks: DetectedBeatPeak[];
  waveformEnvelope: number[];
  items: CuePeakCorrectionItem[];
  correctedCues: LyricCue[];
  shiftedCueCount: number;
  totalCueCount: number;
  beforeAvgErrorMs: number;
  afterAvgErrorMs: number;
  beforeMaxErrorMs: number;
  afterMaxErrorMs: number;
  improvementMs: number;
  syncScoreBefore: number;
  syncScoreAfter: number;
  globalOffsetSec: number;
  summary: string;
}

export interface WaveformBeatDetectionInput {
  channelData?: Float32Array | null;
  sampleRate?: number;
  waveformPeaks?: number[];
  duration: number;
  bpmHint?: number | null;
  startOffsetSec?: number;
  envelopeBars?: number;
}

export interface WaveformBeatDetectionResult {
  beatPeaks: DetectedBeatPeak[];
  waveformEnvelope: number[];
  detectedBpm: number;
  beatOriginSec: number;
}

function roundTimeSec(t: number): number {
  return Number(Math.max(0, t).toFixed(3));
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function isPeakNearDownbeat(
  timeSec: number,
  beatOriginSec: number,
  beatPeriodSec: number
): boolean {
  if (!Number.isFinite(beatPeriodSec) || beatPeriodSec <= 0) return false;
  const barPeriod = beatPeriodSec * 4;
  const rel = timeSec - beatOriginSec;
  const mod = ((rel % barPeriod) + barPeriod) % barPeriod;
  const distToBar = Math.min(mod, barPeriod - mod);
  return distToBar <= Math.min(0.095, beatPeriodSec * 0.22);
}

/**
 * Refines a spectral-flux onset peak timestamp slightly backward to the crisp
 * transient attack edge in the PCM waveform so lyrics enter right on the beat hit.
 */
function refineTransientAttackTimeSec(
  channelData: Float32Array,
  sampleRate: number,
  rawTimeSec: number,
  startOffsetSec: number
): { timeSec: number; amplitude: number } {
  const relSec = Math.max(0, rawTimeSec - startOffsetSec);
  const centerIdx = Math.round(relSec * sampleRate);
  const lookbackSamples = Math.round(sampleRate * 0.035);
  const lookaheadSamples = Math.round(sampleRate * 0.02);
  const startIdx = Math.max(0, centerIdx - lookbackSamples);
  const endIdx = Math.min(channelData.length - 1, centerIdx + lookaheadSamples);

  if (endIdx <= startIdx) {
    return { timeSec: roundTimeSec(rawTimeSec), amplitude: 0.5 };
  }

  // Compute 4ms windowed RMS envelope around the detected peak
  const win = Math.max(16, Math.round(sampleRate * 0.004));
  const step = Math.max(8, Math.round(win / 2));
  let maxRms = 0;
  let peakSampleIdx = centerIdx;
  const frames: Array<{ idx: number; rms: number }> = [];

  for (let i = startIdx; i + win <= endIdx; i += step) {
    let sumSq = 0;
    for (let j = i; j < i + win; j++) {
      const s = channelData[j];
      sumSq += s * s;
    }
    const rms = Math.sqrt(sumSq / win);
    frames.push({ idx: i, rms });
    if (rms > maxRms) {
      maxRms = rms;
      peakSampleIdx = i;
    }
  }

  if (maxRms <= 1e-5 || frames.length === 0) {
    return { timeSec: roundTimeSec(rawTimeSec), amplitude: 0.1 };
  }

  // Walk backward from local RMS maximum to find the sharp attack onset (~45% of peak energy)
  let attackIdx = peakSampleIdx;
  const attackThreshold = maxRms * 0.45;
  for (let k = frames.length - 1; k >= 0; k--) {
    if (frames[k].idx > peakSampleIdx) continue;
    if (frames[k].rms >= attackThreshold) {
      attackIdx = frames[k].idx;
    } else {
      break;
    }
  }

  const refinedTime = startOffsetSec + attackIdx / sampleRate;
  return {
    timeSec: roundTimeSec(refinedTime),
    amplitude: Number(clamp(maxRms * 2.1, 0.08, 1).toFixed(3)),
  };
}

/**
 * Deduplicates closely spaced peaks within `minGapSec`, keeping the stronger transient.
 */
function deduplicateBeatPeaks(peaks: DetectedBeatPeak[], minGapSec = 0.11): DetectedBeatPeak[] {
  if (peaks.length <= 1) return peaks;
  const sorted = [...peaks].sort((a, b) => a.timeSec - b.timeSec);
  const merged: DetectedBeatPeak[] = [sorted[0]];

  for (let i = 1; i < sorted.length; i++) {
    const curr = sorted[i];
    const prev = merged[merged.length - 1];
    if (curr.timeSec - prev.timeSec < minGapSec) {
      if (curr.strength > prev.strength) {
        merged[merged.length - 1] = {
          ...curr,
          isDownbeat: curr.isDownbeat || prev.isDownbeat,
        };
      } else if (curr.isDownbeat && !prev.isDownbeat) {
        merged[merged.length - 1] = { ...prev, isDownbeat: true };
      }
    } else {
      merged.push(curr);
    }
  }

  return merged;
}

/**
 * Analyzes decoded mono PCM audio (or fallback normalized waveform peaks) to detect
 * precise rhythmic beat peaks, downbeats, and a compact visualization envelope.
 */
export function detectBeatPeaksFromWaveform(
  input: WaveformBeatDetectionInput
): WaveformBeatDetectionResult {
  const startOffsetSec = Number.isFinite(input.startOffsetSec)
    ? Math.max(0, input.startOffsetSec as number)
    : 0;
  const envelopeBars = Math.max(24, Math.min(240, input.envelopeBars ?? 96));
  const safeDuration = Number.isFinite(input.duration) && input.duration > 0 ? input.duration : 0;

  // Path A: High-precision PCM spectral-flux + attack-edge beat peak detection
  if (
    input.channelData &&
    input.channelData.length > 0 &&
    Number.isFinite(input.sampleRate) &&
    (input.sampleRate ?? 0) > 0
  ) {
    const sr = input.sampleRate as number;
    const pcmDuration = input.channelData.length / sr;
    const analyzeSpan = Math.min(Math.max(safeDuration, pcmDuration), 300);

    const detectedBpm =
      input.bpmHint && Number.isFinite(input.bpmHint) && input.bpmHint >= 50 && input.bpmHint <= 210
        ? Math.round(input.bpmHint)
        : estimateBpmFromPcm(input.channelData, sr);

    const profile = extractRhythmProfileFromPcm(input.channelData, sr, {
      bpmHint: detectedBpm,
      startOffsetSec,
      maxDurationSec: analyzeSpan,
    });

    const waveformEnvelope = extractWaveformPeaksFromPcm(input.channelData, envelopeBars);
    const beatPeriodSec = profile.beatPeriodSec > 0 ? profile.beatPeriodSec : 60 / Math.max(50, detectedBpm);

    // Refine every onset peak against the local waveform attack edge and emphasize
    // true beat-pulse transients (kicks/snares/downbeats) over minor off-beat hi-hat ticks
    const beatToleranceSec = Math.min(0.085, beatPeriodSec * 0.2);
    const rawPeaks: DetectedBeatPeak[] = profile.onsetPeaks.map((p) => {
      const refined = refineTransientAttackTimeSec(
        input.channelData as Float32Array,
        sr,
        p.timeSec,
        startOffsetSec
      );
      const beatDist = getNearestBeatDistanceSec(refined.timeSec, beatPeriodSec, profile.beatOriginSec);
      const isDownbeat = isPeakNearDownbeat(refined.timeSec, profile.beatOriginSec, beatPeriodSec);
      const onBeatWeight = beatDist <= beatToleranceSec ? (isDownbeat ? 1.15 : 1.04) : 0.48;
      const weightedStrength = clamp(p.strength * onBeatWeight, 0.05, 1);
      return {
        timeSec: refined.timeSec,
        strength: Number(weightedStrength.toFixed(3)),
        amplitude: refined.amplitude,
        isDownbeat,
        source: 'pcm-transient',
      };
    });

    // Also evaluate beat-grid energy peaks in case an acoustic/vocal section has soft transients
    // that missed the spectral-flux threshold but exhibit a clear waveform beat pulse
    const totalEndSec = startOffsetSec + pcmDuration;
    const minGridDist = Math.min(0.11, beatPeriodSec * 0.25);
    let maxWindowRms = 0.001;
    const gridCandidates: Array<{ timeSec: number; rms: number; isDownbeat: boolean }> = [];

    const firstBeatIdx = Math.ceil((startOffsetSec - profile.beatOriginSec) / beatPeriodSec);
    const maxBeatCount = Math.min(900, Math.floor(pcmDuration / beatPeriodSec) + 2);
    const halfWinSamples = Math.max(64, Math.round(sr * 0.025));

    for (let k = 0; k <= maxBeatCount; k++) {
      const beatIndex = firstBeatIdx + k;
      const beatT = profile.beatOriginSec + beatIndex * beatPeriodSec;
      if (beatT < startOffsetSec || beatT > totalEndSec) continue;

      // Skip if we already have a strong PCM transient peak right on this beat
      const alreadyCovered = rawPeaks.some((p) => Math.abs(p.timeSec - beatT) <= minGridDist);
      if (alreadyCovered) continue;

      const center = Math.round((beatT - startOffsetSec) * sr);
      const lo = Math.max(0, center - halfWinSamples);
      const hi = Math.min(input.channelData.length, center + halfWinSamples);
      if (hi <= lo) continue;

      let sumSq = 0;
      const stride = Math.max(1, Math.floor((hi - lo) / 64));
      let count = 0;
      for (let s = lo; s < hi; s += stride) {
        const val = input.channelData[s];
        sumSq += val * val;
        count++;
      }
      const rms = count > 0 ? Math.sqrt(sumSq / count) : 0;
      if (rms > maxWindowRms) maxWindowRms = rms;
      if (rms > 0.015) {
        gridCandidates.push({
          timeSec: roundTimeSec(beatT),
          rms,
          isDownbeat: ((beatIndex % 4) + 4) % 4 === 0,
        });
      }
    }

    for (const cand of gridCandidates) {
      const normAmp = clamp(cand.rms / maxWindowRms, 0.1, 1);
      if (normAmp >= 0.32) {
        rawPeaks.push({
          timeSec: cand.timeSec,
          strength: Number(clamp(normAmp * 0.72, 0.2, 0.78).toFixed(3)),
          amplitude: Number(normAmp.toFixed(3)),
          isDownbeat: cand.isDownbeat,
          source: 'pcm-transient',
        });
      }
    }

    const beatPeaks = deduplicateBeatPeaks(rawPeaks, Math.min(0.11, beatPeriodSec * 0.25));

    return {
      beatPeaks,
      waveformEnvelope,
      detectedBpm: profile.detectedBpm,
      beatOriginSec: profile.beatOriginSec,
    };
  }

  // Path B: Fallback peak detection directly from normalized timeline waveform peaks array
  const wf = input.waveformPeaks ?? [];
  const fallbackBpm =
    input.bpmHint && Number.isFinite(input.bpmHint) && input.bpmHint >= 50 && input.bpmHint <= 210
      ? Math.round(input.bpmHint)
      : 120;
  const beatPeriodSec = 60 / fallbackBpm;

  if (wf.length < 8 || safeDuration <= 0.5) {
    return {
      beatPeaks: [],
      waveformEnvelope: wf.slice(0, envelopeBars),
      detectedBpm: fallbackBpm,
      beatOriginSec: 0,
    };
  }

  const secPerBar = safeDuration / wf.length;
  const radius = Math.max(1, Math.round(0.14 / Math.max(0.005, secPerBar)));
  const peaks: DetectedBeatPeak[] = [];

  for (let i = 1; i < wf.length - 1; i++) {
    const val = wf[i];
    if (val < wf[i - 1] || val < wf[i + 1]) continue;
    const lo = Math.max(0, i - radius);
    const hi = Math.min(wf.length - 1, i + radius);
    let sum = 0;
    for (let j = lo; j <= hi; j++) sum += wf[j];
    const localMean = sum / (hi - lo + 1);
    const prominence = val - localMean;
    if (prominence > 0.045 || val > 0.72) {
      const timeSec = roundTimeSec(startOffsetSec + (i + 0.5) * secPerBar);
      const strength = Number(clamp(val * 0.65 + prominence * 1.4, 0.15, 1).toFixed(3));
      peaks.push({
        timeSec,
        strength,
        amplitude: Number(clamp(val, 0.08, 1).toFixed(3)),
        isDownbeat: isPeakNearDownbeat(timeSec, 0, beatPeriodSec),
        source: 'waveform-peak',
      });
    }
  }

  // Downsample/resample waveformPeaks to requested envelopeBars
  const waveformEnvelope: number[] = [];
  for (let b = 0; b < envelopeBars; b++) {
    const idx = Math.min(wf.length - 1, Math.floor((b / envelopeBars) * wf.length));
    waveformEnvelope.push(wf[idx]);
  }

  return {
    beatPeaks: deduplicateBeatPeaks(peaks, Math.min(0.12, beatPeriodSec * 0.28)),
    waveformEnvelope,
    detectedBpm: fallbackBpm,
    beatOriginSec: 0,
  };
}

function findNearestPeakDistanceMs(timeSec: number, peaks: DetectedBeatPeak[]): number {
  if (peaks.length === 0) return 0;
  let best = Infinity;
  for (let i = 0; i < peaks.length; i++) {
    const d = Math.abs(timeSec - peaks[i].timeSec);
    if (d < best) best = d;
  }
  return Math.round(best * 1000);
}

/**
 * Selects the best target beat peak for a cue timestamp within `maxWindowSec`,
 * balancing temporal proximity against beat strength and downbeat priority.
 */
function selectTargetBeatPeak(
  timeSec: number,
  eligiblePeaks: DetectedBeatPeak[],
  maxWindowSec: number,
  preferDownbeats: boolean
): DetectedBeatPeak | null {
  if (eligiblePeaks.length === 0) return null;

  const downbeats = preferDownbeats ? eligiblePeaks.filter((p) => p.isDownbeat) : [];
  const searchPool = downbeats.length > 0 ? downbeats : eligiblePeaks;

  const sigma = Math.max(0.06, maxWindowSec * 0.45);
  let bestPeak: DetectedBeatPeak | null = null;
  let bestScore = -1;

  for (let i = 0; i < searchPool.length; i++) {
    const peak = searchPool[i];
    const dist = Math.abs(peak.timeSec - timeSec);
    if (dist > maxWindowSec) continue;
    const proximityWeight = Math.exp(-0.5 * Math.pow(dist / sigma, 2));
    const prominenceWeight = 0.65 + 0.35 * peak.strength;
    const downbeatBonus = peak.isDownbeat ? 1.12 : 1.0;
    const score = proximityWeight * prominenceWeight * downbeatBonus;
    if (score > bestScore) {
      bestScore = score;
      bestPeak = peak;
    }
  }

  // In downbeat mode, if no downbeat fell within maxWindowSec, fall back to any strong eligible peak
  if (!bestPeak && preferDownbeats && searchPool !== eligiblePeaks) {
    return selectTargetBeatPeak(timeSec, eligiblePeaks, maxWindowSec, false);
  }

  return bestPeak;
}

/**
 * Computes an optimal global offset (in seconds) within [-1.2s, +1.2s] that maximizes
 * collective alignment between all lyric cue starts and detected beat peaks.
 */
function findOptimalGlobalPeakOffsetSec(
  cues: LyricCue[],
  eligiblePeaks: DetectedBeatPeak[],
  maxSearchSec = 1.2
): number {
  if (cues.length === 0 || eligiblePeaks.length === 0) return 0;

  const stepSec = 0.02;
  const steps = Math.round(maxSearchSec / stepSec);
  const sigma = 0.075;
  let bestOffset = 0;
  let bestScore = -Infinity;

  for (let s = -steps; s <= steps; s++) {
    const offset = Number((s * stepSec).toFixed(3));
    let total = 0;
    let clippedCount = 0;
    for (let i = 0; i < cues.length; i++) {
      const shifted = cues[i].startTime + offset;
      if (shifted < 0) {
        clippedCount++;
        continue;
      }
      let localBest = 0;
      for (let p = 0; p < eligiblePeaks.length; p++) {
        const dist = Math.abs(eligiblePeaks[p].timeSec - shifted);
        if (dist > 0.35) continue;
        const val =
          (0.6 + 0.4 * eligiblePeaks[p].strength) * Math.exp(-0.5 * Math.pow(dist / sigma, 2));
        if (val > localBest) localBest = val;
      }
      total += localBest;
    }
    const avg = total / cues.length;
    // Slight preference for smaller global displacements
    const score = avg - 0.14 * Math.abs(offset) - clippedCount * 0.25;
    if (score > bestScore) {
      bestScore = score;
      bestOffset = offset;
    }
  }

  return Math.abs(bestOffset) < 0.015 ? 0 : bestOffset;
}

export function computeSyncScoreFromAvgErrorMs(avgErrorMs: number): number {
  if (!Number.isFinite(avgErrorMs) || avgErrorMs <= 0) return 100;
  // 0ms -> 100%, 35ms -> ~92%, 100ms -> ~72%, 250ms -> ~30%
  const score = 100 * Math.exp(-avgErrorMs / 240);
  return Math.round(clamp(score, 5, 100));
}

export function formatSignedDeltaMs(deltaMs: number): string {
  const rounded = Math.round(deltaMs);
  if (Math.abs(rounded) < 5) return '0ms';
  return rounded > 0 ? `+${rounded}ms` : `${rounded}ms`;
}

export function formatPreciseTimecode(sec: number): string {
  const safe = Number.isFinite(sec) ? Math.max(0, sec) : 0;
  const mins = Math.floor(safe / 60);
  const rem = safe - mins * 60;
  const wholeSecs = Math.floor(rem);
  const centis = Math.min(99, Math.round((rem - wholeSecs) * 100));
  return `${String(mins).padStart(2, '0')}:${String(wholeSecs).padStart(2, '0')}.${String(centis).padStart(2, '0')}`;
}

/**
 * Computes a complete Lyric Rhythm Correction plan that analyzes detected waveform
 * beat peaks and aligns each lyric cue to its optimal beat peak with overlap protection.
 */
export function computeLyricRhythmCorrection(params: {
  cues: LyricCue[];
  beatPeaks: DetectedBeatPeak[];
  waveformEnvelope?: number[];
  detectedBpm?: number;
  options?: Partial<RhythmCorrectionOptions>;
}): LyricRhythmCorrectionPlan {
  const opts: RhythmCorrectionOptions = {
    ...DEFAULT_RHYTHM_CORRECTION_OPTIONS,
    ...params.options,
    maxSnapWindowMs: clamp(params.options?.maxSnapWindowMs ?? DEFAULT_RHYTHM_CORRECTION_OPTIONS.maxSnapWindowMs, 80, 1000),
    strengthPct: clamp(params.options?.strengthPct ?? DEFAULT_RHYTHM_CORRECTION_OPTIONS.strengthPct, 0, 100),
    minPeakStrength: clamp(params.options?.minPeakStrength ?? DEFAULT_RHYTHM_CORRECTION_OPTIONS.minPeakStrength, 0.05, 0.9),
  };

  const detectedBpm = params.detectedBpm && Number.isFinite(params.detectedBpm) ? Math.round(params.detectedBpm) : 120;
  const waveformEnvelope = params.waveformEnvelope ?? [];
  const allPeaks = params.beatPeaks ?? [];

  if (params.cues.length === 0 || allPeaks.length === 0) {
    return {
      status: 'unavailable',
      mode: opts.mode,
      detectedBpm,
      beatPeaks: allPeaks,
      waveformEnvelope,
      items: [],
      correctedCues: params.cues,
      shiftedCueCount: 0,
      totalCueCount: params.cues.length,
      beforeAvgErrorMs: 0,
      afterAvgErrorMs: 0,
      beforeMaxErrorMs: 0,
      afterMaxErrorMs: 0,
      improvementMs: 0,
      syncScoreBefore: 100,
      syncScoreAfter: 100,
      globalOffsetSec: 0,
      summary:
        params.cues.length === 0
          ? 'Add lyric cues to run waveform beat-peak correction.'
          : 'Load rhythmic audio to detect beat peaks for correction.',
    };
  }

  // Filter peaks by sensitivity threshold (falling back to all peaks if threshold filters everything)
  const filteredPeaks = allPeaks.filter((p) => p.strength >= opts.minPeakStrength);
  const eligiblePeaks = filteredPeaks.length >= 2 ? filteredPeaks : allPeaks;

  const sortedCues = sortLyricCues(params.cues);
  const maxWindowSec = opts.maxSnapWindowMs / 1000;
  const strengthRatio = opts.strengthPct / 100;
  const cap =
    Number.isFinite(opts.maxDuration) && (opts.maxDuration ?? 0) > 0
      ? (opts.maxDuration as number)
      : null;

  // Step 1: Optional global offset pre-alignment for 'global-plus-peak' mode
  const globalOffsetSec =
    opts.mode === 'global-plus-peak'
      ? findOptimalGlobalPeakOffsetSec(sortedCues, eligiblePeaks, 1.2)
      : 0;

  // Step 2: Per-cue beat-peak targeting
  const draftItems: CuePeakCorrectionItem[] = sortedCues.map((cue) => {
    const beforeErrorMs = findNearestPeakDistanceMs(cue.startTime, eligiblePeaks);
    const searchStartSec = Math.max(0, cue.startTime + globalOffsetSec);
    const targetPeak = selectTargetBeatPeak(
      searchStartSec,
      eligiblePeaks,
      maxWindowSec,
      opts.mode === 'downbeat-peak'
    );

    const originalDuration = Math.max(0.3, cue.endTime - cue.startTime);
    let correctedStart = cue.startTime;

    if (targetPeak) {
      const fullDelta = targetPeak.timeSec - cue.startTime;
      correctedStart = cue.startTime + fullDelta * strengthRatio;
    } else if (globalOffsetSec !== 0) {
      correctedStart = cue.startTime + globalOffsetSec * strengthRatio;
    }

    correctedStart = Math.max(0, correctedStart);
    if (cap !== null) {
      correctedStart = Math.min(Math.max(0, cap - 0.3), correctedStart);
    }
    correctedStart = Number(correctedStart.toFixed(2));

    let correctedEnd = opts.preserveDurations
      ? Number((correctedStart + originalDuration).toFixed(2))
      : Number(Math.max(correctedStart + 0.3, cue.endTime).toFixed(2));
    if (cap !== null) {
      correctedEnd = Number(Math.min(cap, Math.max(correctedStart + 0.3, correctedEnd)).toFixed(2));
    }

    const deltaMs = Math.round((correctedStart - cue.startTime) * 1000);
    const afterErrorMs = findNearestPeakDistanceMs(correctedStart, eligiblePeaks);

    return {
      cueId: cue.id,
      text: cue.text,
      originalStartSec: cue.startTime,
      originalEndSec: cue.endTime,
      correctedStartSec: correctedStart,
      correctedEndSec: correctedEnd,
      targetPeakSec: targetPeak ? targetPeak.timeSec : null,
      targetPeakStrength: targetPeak ? targetPeak.strength : 0,
      targetIsDownbeat: targetPeak ? targetPeak.isDownbeat : false,
      deltaMs,
      beforeErrorMs,
      afterErrorMs,
      shifted: Math.abs(deltaMs) >= 10,
    };
  });

  // Step 3: Preserve chronological non-overlapping cue timing when enabled
  if (opts.preventOverlaps && draftItems.length > 1) {
    for (let i = 0; i < draftItems.length - 1; i++) {
      const curr = draftItems[i];
      const next = draftItems[i + 1];

      // Ensure next cue never starts earlier than current cue + 0.35s
      if (next.correctedStartSec < curr.correctedStartSec + 0.35) {
        const minNextStart = Number((curr.correctedStartSec + 0.35).toFixed(2));
        const clampedNextStart =
          cap !== null ? Number(Math.min(Math.max(0, cap - 0.3), minNextStart).toFixed(2)) : minNextStart;
        const nextDur = Math.max(0.3, next.correctedEndSec - next.correctedStartSec);
        next.correctedStartSec = clampedNextStart;
        next.correctedEndSec =
          cap !== null
            ? Number(Math.min(cap, Math.max(clampedNextStart + 0.3, clampedNextStart + nextDur)).toFixed(2))
            : Number((clampedNextStart + nextDur).toFixed(2));
        next.deltaMs = Math.round((next.correctedStartSec - next.originalStartSec) * 1000);
        next.afterErrorMs = findNearestPeakDistanceMs(next.correctedStartSec, eligiblePeaks);
        next.shifted = Math.abs(next.deltaMs) >= 10;
      }

      // Trim current cue's endTime cleanly before next cue starts (with 0.05s breath gap)
      if (curr.correctedEndSec > next.correctedStartSec - 0.05) {
        curr.correctedEndSec = Number(
          Math.max(curr.correctedStartSec + 0.3, next.correctedStartSec - 0.05).toFixed(2)
        );
      }
    }
  }

  // Reconstruct corrected cues preserving original order or sorted order cleanly
  const itemById = new Map<string, CuePeakCorrectionItem>();
  for (const item of draftItems) {
    itemById.set(item.cueId, item);
  }

  const correctedCues = sortLyricCues(
    params.cues.map((cue) => {
      const matched = itemById.get(cue.id);
      if (!matched) return cue;
      return {
        ...cue,
        startTime: matched.correctedStartSec,
        endTime: matched.correctedEndSec,
      };
    })
  );

  let beforeSum = 0;
  let afterSum = 0;
  let beforeMax = 0;
  let afterMax = 0;
  let shiftedCueCount = 0;

  for (const item of draftItems) {
    beforeSum += item.beforeErrorMs;
    afterSum += item.afterErrorMs;
    if (item.beforeErrorMs > beforeMax) beforeMax = item.beforeErrorMs;
    if (item.afterErrorMs > afterMax) afterMax = item.afterErrorMs;
    if (item.shifted) shiftedCueCount++;
  }

  const count = Math.max(1, draftItems.length);
  const beforeAvgErrorMs = Math.round(beforeSum / count);
  const afterAvgErrorMs = Math.round(afterSum / count);
  const improvementMs = Math.max(0, beforeAvgErrorMs - afterAvgErrorMs);
  const syncScoreBefore = computeSyncScoreFromAvgErrorMs(beforeAvgErrorMs);
  const syncScoreAfter = computeSyncScoreFromAvgErrorMs(afterAvgErrorMs);

  const needsCorrection = shiftedCueCount > 0 && (beforeAvgErrorMs >= 22 || beforeMax >= 45) && improvementMs >= 8;
  const status: LyricRhythmCorrectionPlan['status'] = needsCorrection ? 'needs-correction' : 'aligned';

  const summary =
    status === 'aligned'
      ? `All ${draftItems.length} cues locked to ${detectedBpm} BPM beat peaks (±${beforeAvgErrorMs}ms).`
      : `Shift ${shiftedCueCount}/${draftItems.length} cues onto detected ${detectedBpm} BPM peaks (±${beforeAvgErrorMs}ms → ±${afterAvgErrorMs}ms).`;

  return {
    status,
    mode: opts.mode,
    detectedBpm,
    beatPeaks: eligiblePeaks,
    waveformEnvelope,
    items: draftItems,
    correctedCues,
    shiftedCueCount,
    totalCueCount: draftItems.length,
    beforeAvgErrorMs,
    afterAvgErrorMs,
    beforeMaxErrorMs: beforeMax,
    afterMaxErrorMs: afterMax,
    improvementMs,
    syncScoreBefore,
    syncScoreAfter,
    globalOffsetSec,
    summary,
  };
}

export function applyLyricRhythmCorrection(plan: LyricRhythmCorrectionPlan): LyricCue[] {
  return plan.correctedCues;
}
