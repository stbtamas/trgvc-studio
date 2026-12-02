import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampMetronomeBpm,
  computeTapTempoBpm,
  dbToSafeLinearGain,
  getBeatsPerBar,
  getMetronomeIntervalMs,
  REFERENCE_TONE_PRESETS,
} from './studioAudioTools';

test('metronome BPM clamping, beats per bar, and interval math stay bounded and accurate', () => {
  assert.equal(clampMetronomeBpm(20), 40);
  assert.equal(clampMetronomeBpm(320), 240);
  assert.equal(clampMetronomeBpm(128.4), 128);
  assert.equal(clampMetronomeBpm(Number.NaN), 120);

  assert.equal(getBeatsPerBar('4/4'), 4);
  assert.equal(getBeatsPerBar('3/4'), 3);
  assert.equal(getBeatsPerBar('6/8'), 6);
  assert.equal(getBeatsPerBar('2/4'), 2);

  assert.equal(getMetronomeIntervalMs(120), 500);
  assert.equal(getMetronomeIntervalMs(60), 1000);
});

test('computeTapTempoBpm calculates stable BPM from tap timestamps and ignores stale gaps', () => {
  assert.equal(computeTapTempoBpm([1000]), null);
  assert.equal(computeTapTempoBpm([1000, 1500, 2000, 2500]), 120);
  // Stale gap (> 2000ms) ignored in interval averaging
  assert.equal(computeTapTempoBpm([1000, 5000, 5500, 6000]), 120);
});

test('dbToSafeLinearGain enforces [-48, -12] dBFS safety range and reference tone presets are defined', () => {
  const safeMax = dbToSafeLinearGain(0); // clamped to -12 dBFS
  const minus12 = dbToSafeLinearGain(-12);
  assert.equal(safeMax, minus12);
  assert.ok(safeMax > 0.24 && safeMax < 0.26);

  const safeMin = dbToSafeLinearGain(-72); // clamped to -48 dBFS
  const minus48 = dbToSafeLinearGain(-48);
  assert.equal(safeMin, minus48);

  assert.ok(REFERENCE_TONE_PRESETS.some((p) => p.id === 'a440' && p.frequencyHz === 440));
  assert.ok(REFERENCE_TONE_PRESETS.some((p) => p.id === 'cal1k' && p.frequencyHz === 1000));
  assert.ok(REFERENCE_TONE_PRESETS.some((p) => p.id === 'pink-noise' && p.frequencyHz === null));
});
