import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createBeatDetectorState,
  extractFrequencyBands,
  stepBeatDetector,
} from './beatDetector';

test('extractFrequencyBands returns zeroed metrics on empty array', () => {
  const bands = extractFrequencyBands(new Uint8Array(0));
  assert.deepEqual(bands, { kick: 0, bass: 0, mid: 0, treble: 0, overall: 0 });
});

test('extractFrequencyBands isolates bass, mid, and treble energy accurately', () => {
  const bins = new Uint8Array(100);
  // Fill bass bins (0..7) with 255
  for (let i = 0; i < 8; i++) bins[i] = 255;
  // Leave mid and treble silent
  const bands = extractFrequencyBands(bins);
  assert.equal(bands.bass, 1);
  assert.equal(bands.mid, 0);
  assert.equal(bands.treble, 0);
  assert.ok(bands.overall > 0.4);
});

test('stepBeatDetector triggers beat onset on sudden bass transient and decays pulse', () => {
  const state = createBeatDetectorState();
  const quiet = new Uint8Array(128).fill(20);

  // Build baseline rolling energy
  for (let i = 0; i < 12; i++) {
    stepBeatDetector(state, quiet, i * 30, 1.0, 0.5);
  }

  // Inject kick transient
  const kick = new Uint8Array(128).fill(20);
  for (let i = 0; i < 10; i++) kick[i] = 240;

  const beatMetrics = stepBeatDetector(state, kick, 600, 1.2, 0.4);
  assert.equal(beatMetrics.isBeat, true);
  assert.equal(beatMetrics.beatPulse, 1.0);

  // Next frame back to quiet should not re-trigger and should decay beatPulse
  const decayMetrics = stepBeatDetector(state, quiet, 630, 1.2, 0.4);
  assert.equal(decayMetrics.isBeat, false);
  assert.ok(decayMetrics.beatPulse < 1.0 && decayMetrics.beatPulse > 0.5);
});

test('stepBeatDetector honors bpmOverride to lock beat timing grid', () => {
  const state = createBeatDetectorState();
  const activeSignal = new Uint8Array(128).fill(40);
  const kick = new Uint8Array(128).fill(40);
  for (let i = 0; i < 10; i++) kick[i] = 240;

  // Override BPM to 100 (600ms beat period -> beats at 1200ms, 1800ms, ...)
  const first = stepBeatDetector(state, kick, 1200, 1.2, 0.5, 100);
  assert.equal(first.isBeat, true);
  assert.equal(first.estimatedBpm, 100);

  // At +350ms (1550ms), even a strong kick must wait for the overridden tempo grid
  const tooEarly = stepBeatDetector(state, kick, 1550, 1.5, 0.5, 100);
  assert.equal(tooEarly.isBeat, false);

  // At +600ms (1800ms), clock grid triggers beat cleanly even without sudden transient spike
  const onBeat = stepBeatDetector(state, activeSignal, 1800, 1.0, 0.5, 100);
  assert.equal(onBeat.isBeat, true);
  assert.equal(onBeat.beatPulse, 1.0);
  assert.equal(onBeat.estimatedBpm, 100);
});

test('stepBeatDetector shifts beat triggers by beatPhaseOffsetMs relative to audio clock', () => {
  const quiet = new Uint8Array(128).fill(20);
  const kick = new Uint8Array(128).fill(20);
  for (let i = 0; i < 10; i++) kick[i] = 240;

  // 1. Negative phase offset (-100ms) delays transient firing by 100ms
  const delayedState = createBeatDetectorState();
  for (let i = 0; i < 10; i++) {
    stepBeatDetector(delayedState, quiet, i * 20, 1.0, 0.5, null, -100, i * 20);
  }
  const atTransient = stepBeatDetector(delayedState, kick, 500, 1.2, 0.4, null, -100, 500);
  assert.equal(atTransient.isBeat, false);

  const beforeDue = stepBeatDetector(delayedState, quiet, 580, 1.2, 0.4, null, -100, 580);
  assert.equal(beforeDue.isBeat, false);

  const atDelayedTarget = stepBeatDetector(delayedState, quiet, 600, 1.2, 0.4, null, -100, 600);
  assert.equal(atDelayedTarget.isBeat, true);

  // 2. Positive phase offset (+120ms) shifts BPM-locked grid 120ms earlier relative to audio clock
  // At 120 BPM (500ms period), beat boundary with +120ms offset hits at 380ms, 880ms, etc.
  const earlyState = createBeatDetectorState();
  const active = new Uint8Array(128).fill(40);
  stepBeatDetector(earlyState, active, 100, 1.0, 0.5, 120, 120, 100);
  const beforeShifted = stepBeatDetector(earlyState, active, 360, 1.0, 0.5, 120, 120, 360);
  assert.equal(beforeShifted.isBeat, false);

  const onShifted = stepBeatDetector(earlyState, active, 385, 1.0, 0.5, 120, 120, 385);
  assert.equal(onShifted.isBeat, true);
});

test('stepBeatDetector suppresses false opening beat/kick flash right at t = 0ms', () => {
  const loudKick = new Uint8Array(128).fill(35);
  for (let i = 0; i < 10; i++) loudKick[i] = 245;

  // BPM-locked startup right at frame 0 (t = 0ms) must not flash
  const bpmState = createBeatDetectorState();
  const frame0Bpm = stepBeatDetector(bpmState, loudKick, 0, 1.2, 0.5, 120, 0, 0);
  assert.equal(frame0Bpm.isBeat, false);
  assert.equal(frame0Bpm.beatPulse, 0);
  assert.equal(frame0Bpm.isKick, false);

  // Auto-BPM startup right at frame 0 (t = 0ms) must not flash before baseline warms up
  const autoState = createBeatDetectorState();
  const frame0Auto = stepBeatDetector(autoState, loudKick, 0, 1.3, 0.5, null, 0, 0);
  assert.equal(frame0Auto.isBeat, false);
  assert.equal(frame0Auto.beatPulse, 0);
  assert.equal(frame0Auto.isKick, false);
});

