import test from 'node:test';
import assert from 'node:assert/strict';
import { DEMO_LYRICS } from './demoAudio';
import {
  analyzeLyricRhythmSync,
  applyBestFitLyricSync,
  extractRhythmProfileFromPcm,
} from './lyricAutoSync';
import { shiftLyricCues } from './lyrics';

function synthesizeGroovePcm(
  bpm: number,
  durationSec = 20,
  sampleRate = 22050,
  phaseOffsetSec = 0
): Float32Array {
  const numSamples = Math.floor(durationSec * sampleRate);
  const pcm = new Float32Array(numSamples);
  const beatDur = 60 / bpm;

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate - phaseOffsetSec;
    if (t < 0) continue;
    const beatIdx = Math.floor(t / beatDur);
    const beatPos = t - beatIdx * beatDur;
    let sample = 0;

    // Punchy kick on every beat, slightly stronger downbeat every 4 beats
    if (beatPos < 0.16) {
      const env = Math.exp(-beatPos * 22);
      const freq = 48 + 96 * Math.exp(-beatPos * 32);
      const barBoost = beatIdx % 4 === 0 ? 1.0 : 0.78;
      sample += Math.sin(2 * Math.PI * freq * beatPos) * env * 0.8 * barBoost;
    }

    // Crisp transient accent on beats 2 & 4
    if (beatIdx % 2 === 1 && beatPos < 0.08) {
      sample += Math.sin(2 * Math.PI * 195 * beatPos) * Math.exp(-beatPos * 35) * 0.25;
    }

    pcm[i] = sample;
  }

  return pcm;
}

test('extractRhythmProfileFromPcm detects tempo, onset peaks, and beat origin phase from PCM', () => {
  const pcmZero = synthesizeGroovePcm(120, 20, 22050, 0);
  const profileZero = extractRhythmProfileFromPcm(pcmZero, 22050);

  assert.equal(profileZero.hasRhythmicSignal, true);
  assert.ok(Math.abs(profileZero.detectedBpm - 120) <= 2, `Got BPM ${profileZero.detectedBpm}`);
  assert.ok(profileZero.onsetPeaks.length >= 25, `Expected >=25 peaks, got ${profileZero.onsetPeaks.length}`);
  assert.ok(
    profileZero.beatOriginSec <= 0.05 || profileZero.beatOriginSec >= 0.45,
    `Expected beatOriginSec near 0, got ${profileZero.beatOriginSec}`
  );

  // Shifted audio groove starting at 0.35s
  const pcmShifted = synthesizeGroovePcm(120, 20, 22050, 0.35);
  const profileShifted = extractRhythmProfileFromPcm(pcmShifted, 22050);
  assert.equal(profileShifted.hasRhythmicSignal, true);
  assert.ok(
    Math.abs(profileShifted.beatOriginSec - 0.35) <= 0.06,
    `Expected beatOriginSec ~0.35s, got ${profileShifted.beatOriginSec}`
  );
});

test('DEMO_LYRICS stays in-sync against 120 BPM groove without false divergence alerts', () => {
  const pcm = synthesizeGroovePcm(120, 20, 22050, 0);
  const profile = extractRhythmProfileFromPcm(pcm, 22050, { bpmHint: 120 });

  const analysis = analyzeLyricRhythmSync({
    cues: DEMO_LYRICS,
    rhythmProfile: profile,
    maxDuration: 20,
  });

  assert.equal(analysis.status, 'in-sync');
  assert.equal(analysis.divergesSignificantly, false);
  assert.ok(
    analysis.currentAvgDivergenceMs < 80,
    `Expected low divergence for DEMO_LYRICS, got ${analysis.currentAvgDivergenceMs}ms`
  );
});

test('analyzeLyricRhythmSync detects late or early manual cue offsets and computes best-fit shift', () => {
  const pcm = synthesizeGroovePcm(120, 20, 22050, 0);
  const profile = extractRhythmProfileFromPcm(pcm, 22050, { bpmHint: 120 });

  // Cues trailing 0.21s behind beats (at 4.21, 8.21, 12.21, 16.21)
  const lateCues = shiftLyricCues(DEMO_LYRICS.slice(1), 0.21, 20);
  const lateAnalysis = analyzeLyricRhythmSync({
    cues: lateCues,
    rhythmProfile: profile,
    maxDuration: 20,
  });

  assert.equal(lateAnalysis.status, 'suggested');
  assert.equal(lateAnalysis.divergesSignificantly, true);
  assert.ok(
    Math.abs(lateAnalysis.suggestedShiftSec - -0.21) <= 0.05,
    `Expected ~-0.21s shift, got ${lateAnalysis.suggestedShiftSec}s`
  );

  const syncedLate = applyBestFitLyricSync(lateCues, lateAnalysis, 20);
  const postLate = analyzeLyricRhythmSync({
    cues: syncedLate,
    rhythmProfile: profile,
    maxDuration: 20,
  });
  assert.equal(postLate.divergesSignificantly, false);
  assert.ok(postLate.currentAvgDivergenceMs <= 50, `Expected <=50ms, got ${postLate.currentAvgDivergenceMs}`);

  // Cues leading 0.22s early (at 3.78, 7.78, 11.78, 15.78)
  const earlyCues = shiftLyricCues(DEMO_LYRICS.slice(1), -0.22, 20);
  const earlyAnalysis = analyzeLyricRhythmSync({
    cues: earlyCues,
    rhythmProfile: profile,
    maxDuration: 20,
  });

  assert.equal(earlyAnalysis.status, 'suggested');
  assert.equal(earlyAnalysis.divergesSignificantly, true);
  assert.ok(
    Math.abs(earlyAnalysis.suggestedShiftSec - 0.22) <= 0.05,
    `Expected ~+0.22s shift, got ${earlyAnalysis.suggestedShiftSec}s`
  );

  const syncedEarly = applyBestFitLyricSync(earlyCues, earlyAnalysis, 20);
  const postEarly = analyzeLyricRhythmSync({
    cues: syncedEarly,
    rhythmProfile: profile,
    maxDuration: 20,
  });
  assert.equal(postEarly.divergesSignificantly, false);
});

test('analyzeLyricRhythmSync detects progressive tempo drift when manual cues drift off BPM', () => {
  const pcm = synthesizeGroovePcm(120, 20, 22050, 0);
  const profile = extractRhythmProfileFromPcm(pcm, 22050, { bpmHint: 120 });

  // Cues written ~8% too slow (e.g. 111 BPM timing against a 120 BPM audio track)
  const driftedCues = [
    { id: 'd1', startTime: 2.0, endTime: 4.0, text: 'Line 1' },
    { id: 'd2', startTime: 6.32, endTime: 8.32, text: 'Line 2' },
    { id: 'd3', startTime: 10.64, endTime: 12.64, text: 'Line 3' },
    { id: 'd4', startTime: 14.96, endTime: 16.96, text: 'Line 4' },
  ];

  const analysis = analyzeLyricRhythmSync({
    cues: driftedCues,
    rhythmProfile: profile,
    maxDuration: 20,
  });

  assert.equal(analysis.status, 'suggested');
  assert.equal(analysis.divergesSignificantly, true);
  assert.equal(analysis.adjustmentMode, 'shift-and-tempo');
  assert.ok(
    analysis.projectedAvgDivergenceMs < 55,
    `Expected projected error <55ms, got ${analysis.projectedAvgDivergenceMs}ms`
  );

  const applied = applyBestFitLyricSync(driftedCues, analysis, 20);
  const after = analyzeLyricRhythmSync({
    cues: applied,
    rhythmProfile: profile,
    maxDuration: 20,
  });
  assert.equal(after.divergesSignificantly, false);
});

test('handles silent audio and empty cue lists gracefully', () => {
  const silent = new Float32Array(22050 * 4);
  const silentProfile = extractRhythmProfileFromPcm(silent, 22050);
  assert.equal(silentProfile.hasRhythmicSignal, false);

  const resSilent = analyzeLyricRhythmSync({
    cues: DEMO_LYRICS,
    rhythmProfile: silentProfile,
    maxDuration: 20,
  });
  assert.equal(resSilent.status, 'unavailable');
  assert.equal(resSilent.divergesSignificantly, false);

  const activeProfile = extractRhythmProfileFromPcm(synthesizeGroovePcm(120), 22050);
  const resEmpty = analyzeLyricRhythmSync({
    cues: [],
    rhythmProfile: activeProfile,
    maxDuration: 20,
  });
  assert.equal(resEmpty.status, 'unavailable');
});
