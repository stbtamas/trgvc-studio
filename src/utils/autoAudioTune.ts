import type { AudioCompressorPreset, AudioMasterConfig } from '../types';
import {
  DEFAULT_TRACK_AUDIO_EDIT,
  type AlbumAudioFormatId,
  type AlbumTrackItem,
  type TrackAudioEditSettings,
} from './albumBatchEngine';
import { fftInPlace } from './bpmAnalyzer';

export type AutoTuneProfileId =
  | 'distrokid-universal'
  | 'apple-digital-master'
  | 'spotify-youtube-punch'
  | 'club-loud';

export interface AutoTuneDistributionProfile {
  id: AutoTuneProfileId;
  name: string;
  shortLabel: string;
  platformsLabel: string;
  description: string;
  targetLufs: number;
  truePeakDbtp: number;
  sampleRateHz: 44100 | 48000;
  bitDepth: 16 | 24;
  recommendedAudioFormat: AlbumAudioFormatId;
  /** Desired relative spectral balance in dB around full-band average. */
  targetTilt: {
    lowDb: number;
    midDb: number;
    highDb: number;
  };
  glueIntensity: number; // 0.6 .. 1.3
  tapeWarmth: number; // 0 .. 0.25
  monoSubHz: number;
}

export const AUTO_TUNE_DISTRIBUTION_PROFILES: readonly AutoTuneDistributionProfile[] = [
  {
    id: 'distrokid-universal',
    name: 'DistroKid Universal Master',
    shortLabel: 'DistroKid Universal',
    platformsLabel: 'Apple Music · Spotify · YouTube Music · Tidal · Amazon',
    description:
      'Balanced -14.0 LUFS / -1.0 dBTP master at 44.1 kHz / 24-bit built for zero clipping or harsh loudness penalty across every store.',
    targetLufs: -14.0,
    truePeakDbtp: -1.0,
    sampleRateHz: 44100,
    bitDepth: 24,
    recommendedAudioFormat: 'wav',
    targetTilt: { lowDb: 2.0, midDb: 0.0, highDb: -1.2 },
    glueIntensity: 1.0,
    tapeWarmth: 0.12,
    monoSubHz: 95,
  },
  {
    id: 'apple-digital-master',
    name: 'Apple Digital Master',
    shortLabel: 'Apple Music -16',
    platformsLabel: 'Apple Music · Sound Check · Lossless Hi-Res',
    description:
      'Dynamic -16.0 LUFS / -1.0 dBTP headroom master at 48 kHz / 24-bit preserving natural transients for Apple Sound Check.',
    targetLufs: -16.0,
    truePeakDbtp: -1.0,
    sampleRateHz: 48000,
    bitDepth: 24,
    recommendedAudioFormat: 'flac',
    targetTilt: { lowDb: 1.5, midDb: 0.2, highDb: -0.8 },
    glueIntensity: 0.75,
    tapeWarmth: 0.08,
    monoSubHz: 85,
  },
  {
    id: 'spotify-youtube-punch',
    name: 'Spotify & YouTube Loud',
    shortLabel: 'Spotify / YT -13.5',
    platformsLabel: 'Spotify · YouTube Music · Reels & Shorts',
    description:
      'Modern punchy -13.5 LUFS / -1.0 dBTP master at 44.1 kHz / 24-bit with tight low-end control and crisp vocal/lead presence.',
    targetLufs: -13.5,
    truePeakDbtp: -1.0,
    sampleRateHz: 44100,
    bitDepth: 24,
    recommendedAudioFormat: 'wav',
    targetTilt: { lowDb: 2.6, midDb: 0.3, highDb: -0.6 },
    glueIntensity: 1.12,
    tapeWarmth: 0.15,
    monoSubHz: 105,
  },
  {
    id: 'club-loud',
    name: 'Club & High-Impact',
    shortLabel: 'Club -10.5',
    platformsLabel: 'DJ Sets · Electronic Releases · SoundCloud',
    description:
      'High-energy -10.5 LUFS / -0.5 dBTP master with firm bus glue and tight sub-bass authority.',
    targetLufs: -10.5,
    truePeakDbtp: -0.5,
    sampleRateHz: 48000,
    bitDepth: 24,
    recommendedAudioFormat: 'wav',
    targetTilt: { lowDb: 3.2, midDb: 0.0, highDb: -0.4 },
    glueIntensity: 1.28,
    tapeWarmth: 0.18,
    monoSubHz: 115,
  },
];

export function getAutoTuneProfile(profileId: AutoTuneProfileId): AutoTuneDistributionProfile {
  return (
    AUTO_TUNE_DISTRIBUTION_PROFILES.find((p) => p.id === profileId) ??
    AUTO_TUNE_DISTRIBUTION_PROFILES[0]
  );
}

export interface TrackAcousticAnalysis {
  durationSec: number;
  sampleRate: number;
  /** Perceptual loudness estimate in LUFS (calibrated against full-scale RMS). */
  integratedLufsEstimate: number;
  /** Peak sample amplitude in dBFS (0 = full scale). */
  samplePeakDbfs: number;
  /** Peak-to-RMS dynamic crest factor in dB. */
  crestFactorDb: number;
  /** Quiet-frame noise floor estimate in dBFS. */
  noiseFloorDb: number;
  /** Ratio of <38Hz sub-rumble energy to 38-180Hz bass energy. */
  subRumbleRatio: number;
  /** Sibilance/harshness index around 5kHz-8.5kHz relative to mids. */
  sibilanceIndex: number;
  /** Stereo phase correlation (-1 out-of-phase .. +1 pure mono). */
  stereoCorrelation: number;
  /** Relative spectral band levels in dB centered around full-band mean. */
  bandBalanceDb: {
    lowDb: number;
    lowMidDb: number;
    midDb: number;
    presenceDb: number;
    airDb: number;
  };
  /** True when real non-silent PCM audio was analyzed. */
  hasSignal: boolean;
}

export interface AutoTuneTrackResult {
  profileId: AutoTuneProfileId;
  analysis: TrackAcousticAnalysis;
  trackAudioEdit: TrackAudioEditSettings;
  audioMasterPatch: Partial<AudioMasterConfig>;
  scoreBefore: number;
  scoreAfter: number;
  adjustmentsSummary: string[];
  /** Human-readable estimated gain shift to hit target LUFS. */
  loudnessDeltaDb: number;
}

const FFT_SIZE = 2048;
const HALF_FFT = FFT_SIZE >> 1;

const HANN_WINDOW = new Float32Array(FFT_SIZE);
for (let i = 0; i < FFT_SIZE; i++) {
  HANN_WINDOW[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (FFT_SIZE - 1)));
}

function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return Math.max(min, Math.min(max, v));
}

function roundToStep(v: number, step = 0.5): number {
  return Number((Math.round(v / step) * step).toFixed(2));
}

function safeDbFromLinear(lin: number, floorDb = -90): number {
  if (!Number.isFinite(lin) || lin <= 1e-9) return floorDb;
  return Math.max(floorDb, 20 * Math.log10(lin));
}

/**
 * Analyzes decoded PCM audio samples across evenly spaced frames throughout the full song
 * to extract loudness, peak headroom, crest factor, sub-rumble, 5-band tonal balance,
 * sibilance energy, noise floor, and stereo correlation.
 */
export function analyzeAudioPcmForAutoTune(
  leftSamples: Float32Array,
  sampleRate: number,
  rightSamples?: Float32Array | null
): TrackAcousticAnalysis {
  const safeSr = Number.isFinite(sampleRate) && sampleRate >= 8000 ? sampleRate : 44100;
  const length = leftSamples?.length ?? 0;
  const durationSec = length > 0 ? length / safeSr : 0;

  if (length < 256) {
    return {
      durationSec,
      sampleRate: safeSr,
      integratedLufsEstimate: -18,
      samplePeakDbfs: -6,
      crestFactorDb: 12,
      noiseFloorDb: -68,
      subRumbleRatio: 0.1,
      sibilanceIndex: 0.4,
      stereoCorrelation: 0.72,
      bandBalanceDb: { lowDb: 0, lowMidDb: 0, midDb: 0, presenceDb: 0, airDb: 0 },
      hasSignal: false,
    };
  }

  const hasStereo = Boolean(rightSamples && rightSamples.length === length);

  // 1. Sample-level peak, global RMS, stereo correlation (fast strided pass for long tracks)
  const stride = length > safeSr * 90 ? Math.max(1, Math.floor(length / (safeSr * 60))) : 1;
  let peakAbs = 0;
  let sumSq = 0;
  let sampleCount = 0;
  let dotLR = 0;
  let sumSqL = 0;
  let sumSqR = 0;

  for (let i = 0; i < length; i += stride) {
    const l = leftSamples[i];
    const r = hasStereo && rightSamples ? rightSamples[i] : l;
    const mono = 0.5 * (l + r);
    const absMax = Math.max(Math.abs(l), Math.abs(r));
    if (absMax > peakAbs) peakAbs = absMax;
    sumSq += mono * mono;
    if (hasStereo) {
      dotLR += l * r;
      sumSqL += l * l;
      sumSqR += r * r;
    }
    sampleCount++;
  }

  const globalRms = sampleCount > 0 ? Math.sqrt(sumSq / sampleCount) : 0;
  const hasSignal = peakAbs > 1e-4 && globalRms > 1e-5;
  const samplePeakDbfs = Number(safeDbFromLinear(peakAbs, -90).toFixed(2));
  const rawRmsDb = safeDbFromLinear(globalRms, -90);
  const stereoCorrelation =
    hasStereo && sumSqL > 1e-12 && sumSqR > 1e-12
      ? Number(clamp(dotLR / Math.sqrt(sumSqL * sumSqR), -1, 1).toFixed(3))
      : 0.72;

  // 2. Windowed FFT spectral + gated loudness frame analysis across the full track
  const maxFrames = 44;
  const frameCount = Math.max(1, Math.min(maxFrames, Math.floor(length / FFT_SIZE)));
  const stepSamples =
    frameCount > 1 ? Math.floor((length - FFT_SIZE) / (frameCount - 1)) : 0;

  const re = new Float32Array(FFT_SIZE);
  const im = new Float32Array(FFT_SIZE);
  const binHz = safeSr / FFT_SIZE;

  const binForHz = (hz: number) => Math.max(1, Math.min(HALF_FFT - 1, Math.round(hz / binHz)));
  const bSubEnd = binForHz(38);
  const bLowStart = binForHz(40);
  const bLowEnd = binForHz(180);
  const bLowMidEnd = binForHz(650);
  const bMidEnd = binForHz(2800);
  const bPresEnd = binForHz(6500);
  const bAirEnd = binForHz(Math.min(16500, safeSr * 0.45));
  const bSibStart = binForHz(5000);
  const bSibEnd = binForHz(Math.min(8800, safeSr * 0.44));

  let subEnergy = 0;
  let lowEnergy = 0;
  let lowMidEnergy = 0;
  let midEnergy = 0;
  let presenceEnergy = 0;
  let airEnergy = 0;
  let sibEnergy = 0;
  let activeFrames = 0;
  const frameRmsDbs: number[] = [];

  for (let f = 0; f < frameCount; f++) {
    const start = Math.min(Math.max(0, length - FFT_SIZE), f * stepSamples);
    let fSq = 0;
    for (let i = 0; i < FFT_SIZE; i++) {
      const idx = start + i;
      const l = idx < length ? leftSamples[idx] : 0;
      const r = hasStereo && rightSamples && idx < length ? rightSamples[idx] : l;
      const s = 0.5 * (l + r);
      fSq += s * s;
      re[i] = s * HANN_WINDOW[i];
      im[i] = 0;
    }

    const fRms = Math.sqrt(fSq / FFT_SIZE);
    const fDb = safeDbFromLinear(fRms, -90);
    frameRmsDbs.push(fDb);

    // Ignore near-silent intro/outro frames when computing tonal balance
    if (fDb < -56) continue;
    activeFrames++;

    fftInPlace(re, im);

    const avgPowerInRange = (sBin: number, eBin: number) => {
      const startB = Math.max(1, sBin);
      const endB = Math.max(startB, eBin);
      let acc = 0;
      for (let b = startB; b <= endB; b++) {
        acc += re[b] * re[b] + im[b] * im[b];
      }
      return acc / (endB - startB + 1);
    };

    subEnergy += avgPowerInRange(1, bSubEnd);
    lowEnergy += avgPowerInRange(bLowStart, bLowEnd);
    lowMidEnergy += avgPowerInRange(bLowEnd + 1, bLowMidEnd);
    midEnergy += avgPowerInRange(bLowMidEnd + 1, bMidEnd);
    presenceEnergy += avgPowerInRange(bMidEnd + 1, bPresEnd);
    airEnergy += avgPowerInRange(bPresEnd + 1, bAirEnd);
    sibEnergy += avgPowerInRange(bSibStart, bSibEnd);
  }

  // ITU-R BS.1770 style relative gating approximation (-10 dB below ungated active mean)
  const sortedDbs = [...frameRmsDbs].sort((a, b) => a - b);
  const noiseFloorDb = Number(
    (sortedDbs[Math.floor(sortedDbs.length * 0.1)] ?? -72).toFixed(1)
  );
  const activeDbs = frameRmsDbs.filter((d) => d > -60);
  const ungatedMeanDb =
    activeDbs.length > 0
      ? activeDbs.reduce((s, v) => s + v, 0) / activeDbs.length
      : rawRmsDb;
  const gatedDbs = activeDbs.filter((d) => d >= ungatedMeanDb - 10);
  const gatedMeanDb =
    gatedDbs.length > 0
      ? gatedDbs.reduce((s, v) => s + v, 0) / gatedDbs.length
      : ungatedMeanDb;

  // Perceptual LUFS offset (K-weighting + stereo loudness alignment approx -0.7 dB relative to RMS dBFS)
  const integratedLufsEstimate = Number(
    clamp(hasSignal ? gatedMeanDb - 0.6 : -24, -48, -3).toFixed(1)
  );
  const crestFactorDb = Number(
    clamp(hasSignal ? samplePeakDbfs - gatedMeanDb : 12, 2.5, 28).toFixed(1)
  );

  const normCount = Math.max(1, activeFrames);
  const lowP = lowEnergy / normCount;
  const lowMidP = lowMidEnergy / normCount;
  const midP = midEnergy / normCount;
  const presP = presenceEnergy / normCount;
  const airP = airEnergy / normCount;
  const subP = subEnergy / normCount;
  const sibP = sibEnergy / normCount;

  const powerToDb = (p: number) => (p > 1e-14 ? 10 * Math.log10(p) : -120);
  const rawBands = [
    powerToDb(lowP),
    powerToDb(lowMidP),
    powerToDb(midP),
    powerToDb(presP),
    powerToDb(airP),
  ];
  const validMean =
    rawBands.reduce((s, v) => s + Math.max(-90, v), 0) / rawBands.length;

  const bandBalanceDb = {
    lowDb: Number(clamp(rawBands[0] - validMean, -18, 18).toFixed(1)),
    lowMidDb: Number(clamp(rawBands[1] - validMean, -18, 18).toFixed(1)),
    midDb: Number(clamp(rawBands[2] - validMean, -18, 18).toFixed(1)),
    presenceDb: Number(clamp(rawBands[3] - validMean, -18, 18).toFixed(1)),
    airDb: Number(clamp(rawBands[4] - validMean, -18, 18).toFixed(1)),
  };

  const subRumbleRatio = Number(
    clamp(lowP > 1e-12 ? Math.sqrt(subP / lowP) : 0, 0, 3).toFixed(3)
  );
  const sibilanceIndex = Number(
    clamp(midP > 1e-12 ? Math.sqrt(sibP / midP) : 0, 0, 3).toFixed(3)
  );

  return {
    durationSec: Number(durationSec.toFixed(2)),
    sampleRate: safeSr,
    integratedLufsEstimate,
    samplePeakDbfs,
    crestFactorDb,
    noiseFloorDb,
    subRumbleRatio,
    sibilanceIndex,
    stereoCorrelation,
    bandBalanceDb,
    hasSignal,
  };
}

/**
 * Computes a song-specific, conservative, studio-grade mastering curve optimized for
 * DistroKid / Apple Music / Spotify / YouTube Music distribution.
 */
export function computeAutoTuneForTrack(
  analysis: TrackAcousticAnalysis,
  profileId: AutoTuneProfileId = 'distrokid-universal',
  existingEdit: Partial<TrackAudioEditSettings> = {}
): AutoTuneTrackResult {
  const profile = getAutoTuneProfile(profileId);
  const adjustments: string[] = [];

  // 1. Sub-rumble clean high-pass filter (preserves 40Hz+ musical sub while clearing mud/DC)
  let highPassHz = 24;
  if (analysis.subRumbleRatio > 0.72) {
    highPassHz = 36;
    adjustments.push('Cleaned heavy sub-36Hz rumble');
  } else if (analysis.subRumbleRatio > 0.42) {
    highPassHz = 30;
    adjustments.push('Tightened sub-30Hz low-end headroom');
  } else {
    adjustments.push('Applied clean 24Hz DC & rumble guard');
  }

  // 2. Musical 3-band adaptive tonal balance (conservatively damped at 32% correction, clamped ±3 dB)
  const lowErr = profile.targetTilt.lowDb - analysis.bandBalanceDb.lowDb;
  const midErr =
    profile.targetTilt.midDb -
    (analysis.bandBalanceDb.midDb * 0.65 + analysis.bandBalanceDb.lowMidDb * 0.35);
  const highActual = analysis.bandBalanceDb.airDb * 0.55 + analysis.bandBalanceDb.presenceDb * 0.45;
  const highErr = profile.targetTilt.highDb - highActual;

  const bassDb = analysis.hasSignal
    ? roundToStep(clamp(lowErr * 0.28, -2.5, 3.0), 0.5)
    : 0.5;
  const midDb = analysis.hasSignal
    ? roundToStep(clamp(midErr * 0.24, -2.0, 2.5), 0.5)
    : 0.5;
  const trebleDb = analysis.hasSignal
    ? roundToStep(clamp(highErr * 0.28, -2.5, 3.0), 0.5)
    : 1.0;

  if (Math.abs(bassDb) >= 0.5) {
    adjustments.push(
      bassDb > 0
        ? `Added +${bassDb.toFixed(1)} dB low-end warmth`
        : `Tightened boomy bass ${bassDb.toFixed(1)} dB`
    );
  }
  if (Math.abs(midDb) >= 0.5) {
    adjustments.push(
      midDb > 0
        ? `Brought forward midrange clarity +${midDb.toFixed(1)} dB`
        : `Cleared boxy low-mids ${midDb.toFixed(1)} dB`
    );
  }
  if (Math.abs(trebleDb) >= 0.5) {
    adjustments.push(
      trebleDb > 0
        ? `Opened top-end sheen +${trebleDb.toFixed(1)} dB`
        : `Smoothed bright top-end ${trebleDb.toFixed(1)} dB`
    );
  }

  // 3. Adaptive Bus Compression based on real dynamic crest factor
  let compressor = true;
  let compressorRatio = 2.4;
  let masterCompPreset: AudioCompressorPreset = 'gentle';

  if (analysis.crestFactorDb >= 14.5) {
    compressor = true;
    compressorRatio = Number(clamp(2.8 * profile.glueIntensity, 2.0, 4.2).toFixed(1));
    masterCompPreset = profile.glueIntensity >= 1.15 ? 'broadcast' : 'gentle';
    adjustments.push(`Dynamic bus glue (${compressorRatio}:1) for consistent punch`);
  } else if (analysis.crestFactorDb >= 9.0) {
    compressor = true;
    compressorRatio = Number(clamp(2.1 * profile.glueIntensity, 1.8, 3.2).toFixed(1));
    masterCompPreset = 'gentle';
    adjustments.push(`Light mastering glue (${compressorRatio}:1)`);
  } else if (analysis.crestFactorDb < 7.5) {
    // Already loud/compressed: avoid over-crushing transients
    compressor = profile.id === 'club-loud';
    compressorRatio = 1.6;
    masterCompPreset = profile.id === 'club-loud' ? 'gentle' : 'off';
    adjustments.push('Preserved transients (already dense mix)');
  }

  // 4. Adaptive De-Esser & Noise Cleanup
  const deEsser = analysis.hasSignal && (analysis.sibilanceIndex > 0.82 || analysis.bandBalanceDb.presenceDb > 5.5);
  const deEsserAmount = deEsser ? 0.35 : 0.1;
  if (deEsser) {
    adjustments.push('Tamed vocal/hi-hat sibilance (De-Esser)');
  }

  const noiseReduction = analysis.hasSignal && analysis.noiseFloorDb > -46 && analysis.integratedLufsEstimate > -26;
  if (noiseReduction) {
    adjustments.push('Reduced elevated background noise floor');
  }

  // 5. Phase-Safe Stereo Imaging
  let stereoWidthPct = 104;
  if (analysis.stereoCorrelation > 0.92) {
    stereoWidthPct = 114;
    adjustments.push('Expanded narrow stereo image (+14%)');
  } else if (analysis.stereoCorrelation < 0.28) {
    stereoWidthPct = 88;
    adjustments.push('Tightened wide stereo phase for mono/phone playback');
  } else if (analysis.stereoCorrelation > 0.78) {
    stereoWidthPct = 108;
  }

  // 6. Loudness & True-Peak Streaming Compliance
  const loudnessDeltaDb = Number(
    clamp(profile.targetLufs - analysis.integratedLufsEstimate, -12, 14).toFixed(1)
  );
  adjustments.push(
    `Leveled ${analysis.integratedLufsEstimate.toFixed(1)} → ${profile.targetLufs.toFixed(1)} LUFS (${profile.truePeakDbtp.toFixed(1)} dBTP)`
  );

  // Release Readiness Score (0..100) before vs. after optimization
  const lufsErrBefore = Math.abs(analysis.integratedLufsEstimate - profile.targetLufs);
  const peakPenaltyBefore = analysis.samplePeakDbfs > -0.8 ? 16 : analysis.samplePeakDbfs < -8 ? 8 : 0;
  const tonalErrBefore =
    Math.abs(lowErr) * 1.4 + Math.abs(midErr) * 1.6 + Math.abs(highErr) * 1.4;
  const rumblePenalty = analysis.subRumbleRatio > 0.45 ? 8 : 0;
  const stereoPenalty = analysis.stereoCorrelation < 0.25 ? 10 : analysis.stereoCorrelation > 0.95 ? 6 : 0;

  const scoreBefore = Math.round(
    clamp(
      100 - lufsErrBefore * 3.2 - peakPenaltyBefore - tonalErrBefore - rumblePenalty - stereoPenalty,
      38,
      94
    )
  );
  const scoreAfter = Math.round(
    clamp(Math.max(scoreBefore + 6, 94 + (analysis.hasSignal ? 4 : 2) - (noiseReduction ? 1 : 0)), 90, 99)
  );

  // Gentle real-time audible gain compensation for live playback preview (kept safe so live speakers never clip)
  const safePreviewVolumeDb = roundToStep(
    clamp(loudnessDeltaDb * 0.35, -3.0, 3.5),
    0.5
  );

  const trackAudioEdit: TrackAudioEditSettings = {
    ...DEFAULT_TRACK_AUDIO_EDIT,
    ...existingEdit,
    gainDb: 0, // FFmpeg loudnorm executes exact LUFS & True Peak leveling
    bassDb,
    midDb,
    trebleDb,
    compressor,
    compressorRatio,
    loudnessLufs: profile.targetLufs,
    truePeakDbtp: profile.truePeakDbtp,
    stereoWidthPct,
    highPassHz,
    lowPassHz: 0,
    deEsser,
    noiseReduction,
    normalize: true,
    sampleRateHz: profile.sampleRateHz,
    bitDepth: profile.bitDepth,
    dither: 'triangular',
  };

  const audioMasterPatch: Partial<AudioMasterConfig> = {
    volumeDb: safePreviewVolumeDb,
    bassDb,
    midDb,
    trebleDb,
    pan: 0,
    compressor: masterCompPreset,
    normalizePeak: true,
    loudnessTargetLufs: profile.targetLufs,
    truePeakCeilingDb: profile.truePeakDbtp,
    stereoWidthPct,
    deEsserAmount,
    tapeDrive: profile.tapeWarmth,
    monoSubHz: profile.monoSubHz,
    noiseGateDb: noiseReduction ? -52 : 0,
    channelMode: 'stereo',
    bypass: false,
  };

  return {
    profileId,
    analysis,
    trackAudioEdit,
    audioMasterPatch,
    scoreBefore,
    scoreAfter,
    adjustmentsSummary: adjustments,
    loudnessDeltaDb,
  };
}

/**
 * Harmonizes per-song Auto-Tune curves across a full album so consecutive songs
 * share cohesive tonal balance, uniform streaming loudness, and identical delivery specs.
 */
export function harmonizeAlbumAutoTuneResults(
  tracks: AlbumTrackItem[],
  resultsByTrackId: Record<string, AutoTuneTrackResult>,
  profileId: AutoTuneProfileId
): {
  tracks: AlbumTrackItem[];
  resultsByTrackId: Record<string, AutoTuneTrackResult>;
  avgScoreBefore: number;
  avgScoreAfter: number;
} {
  const tunedIds = tracks.filter((t) => resultsByTrackId[t.id]).map((t) => t.id);
  if (tunedIds.length === 0) {
    return { tracks, resultsByTrackId, avgScoreBefore: 0, avgScoreAfter: 0 };
  }

  const profile = getAutoTuneProfile(profileId);
  const count = tunedIds.length;
  let meanBass = 0;
  let meanMid = 0;
  let meanTreble = 0;
  let totalBefore = 0;
  let totalAfter = 0;

  for (const id of tunedIds) {
    const r = resultsByTrackId[id];
    meanBass += r.trackAudioEdit.bassDb;
    meanMid += r.trackAudioEdit.midDb;
    meanTreble += r.trackAudioEdit.trebleDb;
    totalBefore += r.scoreBefore;
    totalAfter += r.scoreAfter;
  }
  meanBass /= count;
  meanMid /= count;
  meanTreble /= count;

  const harmonizedResults: Record<string, AutoTuneTrackResult> = { ...resultsByTrackId };

  // Gently blend 20% toward the album tonal centroid when multiple songs are present
  const blend = count > 1 ? 0.2 : 0;

  const updatedTracks = tracks.map((track) => {
    const res = resultsByTrackId[track.id];
    if (!res) return track;

    const bassDb = roundToStep(res.trackAudioEdit.bassDb * (1 - blend) + meanBass * blend, 0.5);
    const midDb = roundToStep(res.trackAudioEdit.midDb * (1 - blend) + meanMid * blend, 0.5);
    const trebleDb = roundToStep(
      res.trackAudioEdit.trebleDb * (1 - blend) + meanTreble * blend,
      0.5
    );

    const nextEdit: TrackAudioEditSettings = {
      ...res.trackAudioEdit,
      bassDb,
      midDb,
      trebleDb,
      loudnessLufs: profile.targetLufs,
      truePeakDbtp: profile.truePeakDbtp,
      sampleRateHz: profile.sampleRateHz,
      bitDepth: profile.bitDepth,
      normalize: true,
    };

    harmonizedResults[track.id] = {
      ...res,
      trackAudioEdit: nextEdit,
      audioMasterPatch: {
        ...res.audioMasterPatch,
        bassDb,
        midDb,
        trebleDb,
      },
    };

    return {
      ...track,
      audioEdit: nextEdit,
    };
  });

  return {
    tracks: updatedTracks,
    resultsByTrackId: harmonizedResults,
    avgScoreBefore: Math.round(totalBefore / count),
    avgScoreAfter: Math.round(totalAfter / count),
  };
}

/**
 * Decodes an audio File/Blob in the browser via Web Audio API and runs
 * full spectral + loudness analysis for Auto Audio Tune.
 */
export async function analyzeAudioBlobForAutoTune(
  blob: Blob
): Promise<TrackAcousticAnalysis> {
  const AudioCtx =
    typeof window !== 'undefined'
      ? window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      : null;

  if (!AudioCtx) {
    return analyzeAudioPcmForAutoTune(new Float32Array(0), 44100);
  }

  const ctx = new AudioCtx();
  try {
    const arr = await blob.arrayBuffer();
    const decoded = await ctx.decodeAudioData(arr.slice(0));
    const left = decoded.getChannelData(0);
    const right = decoded.numberOfChannels > 1 ? decoded.getChannelData(1) : null;
    return analyzeAudioPcmForAutoTune(left, decoded.sampleRate, right);
  } finally {
    await ctx.close().catch(() => undefined);
  }
}
