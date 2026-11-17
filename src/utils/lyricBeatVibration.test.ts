import test from 'node:test';
import assert from 'node:assert/strict';
import { computeLyricBeatVibration } from './lyricBeatVibration';

test('computeLyricBeatVibration resets textShadow and transform when beatPulse is idle', () => {
  const idle = computeLyricBeatVibration({
    beatPulse: 0.01,
    isBeat: false,
    timeMs: 500,
  });
  assert.equal(idle.active, false);
  assert.equal(idle.intensity, 0);
  assert.equal(idle.textShadow, 'none');
  assert.equal(idle.transform, 'translate3d(0px, 0px, 0)');
  assert.equal(idle.offsetX, 0);
  assert.equal(idle.offsetY, 0);
});

test('computeLyricBeatVibration produces dynamic multi-layer text-shadow and vibration on beatPulse peaks', () => {
  const peakA = computeLyricBeatVibration({
    beatPulse: 1.0,
    isBeat: true,
    beatPhase: 0.05,
    primaryHex: '#FF5A1F',
    secondaryHex: '#FDBA74',
    timeMs: 12,
  });

  const peakB = computeLyricBeatVibration({
    beatPulse: 0.9,
    isBeat: false,
    beatPhase: 0.12,
    primaryHex: '#FF5A1F',
    secondaryHex: '#FDBA74',
    timeMs: 32,
  });

  assert.equal(peakA.active, true);
  assert.equal(peakA.intensity, 1);
  assert.ok(peakA.textShadow.includes('rgba(255, 90, 31,'));
  assert.ok(peakA.textShadow.includes('rgba(253, 186, 116,'));
  assert.notEqual(peakA.textShadow, peakB.textShadow);
  assert.ok(peakA.transform.startsWith('translate3d('));
  assert.ok(peakA.transform.includes('scale('));
});

test('computeLyricBeatVibration attenuates shadow and jitter as beatPulse decays', () => {
  const onset = computeLyricBeatVibration({ beatPulse: 1.0, timeMs: 10 });
  const decayed = computeLyricBeatVibration({ beatPulse: 0.25, timeMs: 10 });

  assert.ok(onset.intensity > decayed.intensity);
  assert.ok(Math.abs(onset.offsetX) >= Math.abs(decayed.offsetX));
});

test('computeLyricBeatVibration respects reducedMotion by suppressing spatial jitter while keeping glow', () => {
  const reduced = computeLyricBeatVibration({
    beatPulse: 1.0,
    isBeat: true,
    timeMs: 25,
    reducedMotion: true,
    primaryHex: '#38BDF8',
  });

  assert.equal(reduced.active, true);
  assert.equal(reduced.offsetX, 0);
  assert.equal(reduced.offsetY, 0);
  assert.equal(reduced.transform, 'translate3d(0px, 0px, 0)');
  assert.ok(reduced.textShadow.startsWith('0px 0px'));
  assert.ok(reduced.textShadow.includes('rgba(56, 189, 248,'));
});
