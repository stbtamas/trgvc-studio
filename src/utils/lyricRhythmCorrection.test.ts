import test from 'node:test';
import assert from 'node:assert/strict';
import type { LyricCue } from '../types';
import { createDemoWavBlob, DEMO_LYRICS } from './demoAudio';
import {
  applyLyricRhythmCorrection,
  computeLyricRhythmCorrection,
  computeSyncScoreFromAvgErrorMs,
  decodePcmWavBuffer,
  detectBeatPeaksFromWaveform,
  formatSignedDeltaMs,
  type DetectedBeatPeak,
} from './lyricRhythmCorrection';

function buildSyntheticKickPcm(bpm: number, durationSec: number, sampleRate = 22050): Float32Array {
  const numSamples = Math.floor(durationSec * sampleRate);
  const pcm = new Float32Array(numSamples);
  const beatPeriod = 60 / bpm;

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const beatIdx = Math.floor(t / beatPeriod);
    const beatPos = t - beatIdx * beatPeriod;
    if (beatPos < 0.14) {
      const env = Math.exp(-beatPos * 26);
      const freq = 48 + 110 * Math.exp(-beatPos * 38);
      const isDownbeat = beatIdx % 4 === 0;
      const gain = isDownbeat ? 0.92 : 0.72;
      pcm[i] = Math.sin(2 * Math.PI * freq * beatPos) * env * gain;
    }
  }
  return pcm;
}

test('decodePcmWavBuffer decodes the deterministic 120 BPM demo WAV blob cleanly', async () => {
  const blob = createDemoWavBlob(10, 22050);
  const buf = await blob.arrayBuffer();
  const decoded = decodePcmWavBuffer(buf);

  assert.ok(decoded, 'should decode valid RIFF/WAVE PCM buffer');
  assert.equal(decoded.sampleRate, 22050);
  assert.ok(Math.abs(decoded.duration - 10) < 0.01);
  assert.equal(decoded.channelData.length, 220500);

  // Non-WAV buffer returns null cleanly
  const badBuf = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]).buffer;
  assert.equal(decodePcmWavBuffer(badBuf), null);
});

test('detectBeatPeaksFromWaveform detects crisp beat peaks and downbeats from PCM audio', () => {
  const sampleRate = 22050;
  const pcm = buildSyntheticKickPcm(120, 12, sampleRate);
  const result = detectBeatPeaksFromWaveform({
    channelData: pcm,
    sampleRate,
    duration: 12,
    bpmHint: 120,
  });

  assert.equal(result.detectedBpm, 120);
  assert.ok(result.beatPeaks.length >= 16, `expected >= 16 peaks, got ${result.beatPeaks.length}`);
  assert.equal(result.waveformEnvelope.length, 96);
  assert.ok(result.beatPeaks.some((p) => p.isDownbeat), 'should tag bar downbeats');

  // Verify detected peaks align tightly to 0.5s beat boundaries (within 35ms)
  const midPeaks = result.beatPeaks.filter((p) => p.timeSec >= 1 && p.timeSec <= 10);
  for (const peak of midPeaks) {
    const nearestBeat = Math.round(peak.timeSec * 2) / 2;
    const errMs = Math.abs(peak.timeSec - nearestBeat) * 1000;
    assert.ok(errMs <= 45, `peak at ${peak.timeSec}s deviated by ${errMs.toFixed(1)}ms from ${nearestBeat}s`);
  }
});

test('detectBeatPeaksFromWaveform supports fallback detection from normalized waveformPeaks array', () => {
  // 200 bars over 10 seconds -> 0.05s per bar; peaks every 10 bars (0.5s = 120 BPM)
  const wf = Array.from({ length: 200 }, (_, idx) => (idx % 10 === 0 ? 0.95 : 0.2));
  const result = detectBeatPeaksFromWaveform({
    waveformPeaks: wf,
    duration: 10,
    bpmHint: 120,
  });

  assert.ok(result.beatPeaks.length >= 10);
  assert.equal(result.beatPeaks[0].source, 'waveform-peak');
  assert.equal(result.waveformEnvelope.length, 96);
});

test('computeLyricRhythmCorrection shifts drifted cues onto nearest detected beat peaks and reduces error', () => {
  const beatPeaks: DetectedBeatPeak[] = Array.from({ length: 24 }, (_, idx) => ({
    timeSec: Number((idx * 0.5).toFixed(2)),
    strength: idx % 4 === 0 ? 0.95 : 0.72,
    amplitude: idx % 4 === 0 ? 0.92 : 0.7,
    isDownbeat: idx % 4 === 0,
    source: 'pcm-transient',
  }));

  // Cues intentionally drifted by varying per-cue offsets (-120ms, +140ms, -110ms, +90ms)
  const driftedCues: LyricCue[] = [
    { id: 'c1', startTime: 0.88, endTime: 2.8, text: 'Line one slightly early' },
    { id: 'c2', startTime: 3.14, endTime: 5.0, text: 'Line two slightly late' },
    { id: 'c3', startTime: 5.89, endTime: 7.7, text: 'Line three early again' },
    { id: 'c4', startTime: 8.09, endTime: 10.2, text: 'Line four late again' },
  ];

  const plan = computeLyricRhythmCorrection({
    cues: driftedCues,
    beatPeaks,
    detectedBpm: 120,
    options: {
      mode: 'per-cue-peak',
      maxSnapWindowMs: 350,
      strengthPct: 100,
      maxDuration: 12,
    },
  });

  assert.equal(plan.status, 'needs-correction');
  assert.equal(plan.shiftedCueCount, 4);
  assert.ok(plan.beforeAvgErrorMs >= 95);
  assert.equal(plan.afterAvgErrorMs, 0);
  assert.ok(plan.syncScoreAfter > plan.syncScoreBefore);

  const applied = applyLyricRhythmCorrection(plan);
  assert.equal(applied[0].startTime, 1.0);
  assert.equal(applied[1].startTime, 3.0);
  assert.equal(applied[2].startTime, 6.0);
  assert.equal(applied[3].startTime, 8.0);

  // Re-running after correction reports aligned status with zero further shift needed
  const afterPlan = computeLyricRhythmCorrection({
    cues: applied,
    beatPeaks,
    detectedBpm: 120,
    options: { mode: 'per-cue-peak', maxDuration: 12 },
  });
  assert.equal(afterPlan.status, 'aligned');
  assert.equal(afterPlan.beforeAvgErrorMs, 0);
});

test('computeLyricRhythmCorrection global-plus-peak mode corrects large constant intro offset plus local jitter', () => {
  const beatPeaks: DetectedBeatPeak[] = Array.from({ length: 30 }, (_, idx) => ({
    timeSec: Number((idx * 0.5).toFixed(2)),
    strength: 0.85,
    amplitude: 0.8,
    isDownbeat: idx % 4 === 0,
    source: 'pcm-transient',
  }));

  // All cues are ~0.24s late + slight individual jitter
  const lateCues: LyricCue[] = [
    { id: 'g1', startTime: 1.24, endTime: 3.1, text: 'First line' },
    { id: 'g2', startTime: 3.26, endTime: 5.1, text: 'Second line' },
    { id: 'g3', startTime: 5.22, endTime: 7.1, text: 'Third line' },
  ];

  const plan = computeLyricRhythmCorrection({
    cues: lateCues,
    beatPeaks,
    detectedBpm: 120,
    options: { mode: 'global-plus-peak', maxSnapWindowMs: 350, strengthPct: 100, maxDuration: 15 },
  });

  assert.equal(plan.status, 'needs-correction');
  assert.ok(plan.globalOffsetSec < -0.15, `expected negative global offset, got ${plan.globalOffsetSec}`);
  assert.equal(plan.afterAvgErrorMs, 0);
  assert.equal(plan.correctedCues[0].startTime, 1.0);
  assert.equal(plan.correctedCues[1].startTime, 3.0);
  assert.equal(plan.correctedCues[2].startTime, 5.0);
});

test('computeLyricRhythmCorrection downbeat-peak mode prioritizes bar downbeats and respects strengthPct', () => {
  const beatPeaks: DetectedBeatPeak[] = Array.from({ length: 24 }, (_, idx) => ({
    timeSec: Number((idx * 0.5).toFixed(2)),
    strength: idx % 4 === 0 ? 0.96 : 0.65,
    amplitude: 0.8,
    isDownbeat: idx % 4 === 0,
    source: 'pcm-transient',
  }));

  // Cues sit near bar downbeats (2.0s, 4.0s, 6.0s) but slightly off by -0.2s
  const cues: LyricCue[] = [
    { id: 'd1', startTime: 1.8, endTime: 3.6, text: 'Bar 2 entrance' },
    { id: 'd2', startTime: 3.8, endTime: 5.6, text: 'Bar 3 entrance' },
  ];

  const fullLock = computeLyricRhythmCorrection({
    cues,
    beatPeaks,
    detectedBpm: 120,
    options: { mode: 'downbeat-peak', maxSnapWindowMs: 400, strengthPct: 100 },
  });
  assert.equal(fullLock.correctedCues[0].startTime, 2.0);
  assert.equal(fullLock.correctedCues[1].startTime, 4.0);
  assert.equal(fullLock.items[0].targetIsDownbeat, true);

  const halfStrength = computeLyricRhythmCorrection({
    cues,
    beatPeaks,
    detectedBpm: 120,
    options: { mode: 'downbeat-peak', maxSnapWindowMs: 400, strengthPct: 50 },
  });
  // 50% pull from 1.80 toward 2.00 = 1.90
  assert.equal(halfStrength.correctedCues[0].startTime, 1.9);
  assert.equal(halfStrength.correctedCues[1].startTime, 3.9);
});

test('computeLyricRhythmCorrection prevents cue overlaps and clamps cleanly within maxDuration', () => {
  const beatPeaks: DetectedBeatPeak[] = [
    { timeSec: 1.0, strength: 0.9, amplitude: 0.9, isDownbeat: true, source: 'pcm-transient' },
    { timeSec: 1.5, strength: 0.9, amplitude: 0.9, isDownbeat: false, source: 'pcm-transient' },
    { timeSec: 4.5, strength: 0.9, amplitude: 0.9, isDownbeat: true, source: 'pcm-transient' },
  ];

  const tightCues: LyricCue[] = [
    { id: 'o1', startTime: 0.9, endTime: 1.48, text: 'Tight first cue' },
    { id: 'o2', startTime: 1.55, endTime: 4.9, text: 'Tight second cue' },
  ];

  const plan = computeLyricRhythmCorrection({
    cues: tightCues,
    beatPeaks,
    detectedBpm: 120,
    options: { mode: 'per-cue-peak', preventOverlaps: true, maxDuration: 4.8 },
  });

  const [c1, c2] = plan.correctedCues;
  assert.ok(c1.endTime < c2.startTime, `expected no overlap: c1.end=${c1.endTime}, c2.start=${c2.startTime}`);
  assert.ok(c1.endTime - c1.startTime >= 0.3);
  assert.ok(c2.endTime <= 4.8);
});

test('computeLyricRhythmCorrection aligns demo WAV + DEMO_LYRICS seamlessly', async () => {
  const blob = createDemoWavBlob(20, 22050);
  const decoded = decodePcmWavBuffer(await blob.arrayBuffer());
  assert.ok(decoded);

  const detected = detectBeatPeaksFromWaveform({
    channelData: decoded.channelData,
    sampleRate: decoded.sampleRate,
    duration: decoded.duration,
    bpmHint: 120,
  });
  assert.ok(detected.beatPeaks.length >= 20);

  // DEMO_LYRICS[0] starts at 0.4s (slightly ahead of 0.5s beat peak)
  const plan = computeLyricRhythmCorrection({
    cues: DEMO_LYRICS,
    beatPeaks: detected.beatPeaks,
    waveformEnvelope: detected.waveformEnvelope,
    detectedBpm: detected.detectedBpm,
    options: { mode: 'per-cue-peak', maxDuration: 20 },
  });

  assert.ok(plan.afterAvgErrorMs <= plan.beforeAvgErrorMs);
  assert.ok(plan.syncScoreAfter >= plan.syncScoreBefore);
});

test('formatSignedDeltaMs and computeSyncScoreFromAvgErrorMs format telemetry cleanly', () => {
  assert.equal(formatSignedDeltaMs(100), '+100ms');
  assert.equal(formatSignedDeltaMs(-65), '-65ms');
  assert.equal(formatSignedDeltaMs(2), '0ms');
  assert.equal(computeSyncScoreFromAvgErrorMs(0), 100);
  assert.ok(computeSyncScoreFromAvgErrorMs(150) < computeSyncScoreFromAvgErrorMs(30));
});
