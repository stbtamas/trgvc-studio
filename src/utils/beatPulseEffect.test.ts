import test from 'node:test';
import assert from 'node:assert/strict';
import type { AudioMetrics } from '../types';
import {
  clampPulseIntensity,
  computeBeatFrameHighlight,
  computeBeatPulseVisuals,
  PULSE_INTENSITY_LIMITS,
} from './beatPulseEffect';

function makeMetrics(overrides: Partial<AudioMetrics> = {}): AudioMetrics {
  return {
    bass: 0.3,
    mid: 0.2,
    treble: 0.15,
    overall: 0.25,
    isBeat: false,
    beatPulse: 0,
    estimatedBpm: 120,
    beatPhase: 0,
    ...overrides,
  };
}

test('computeBeatPulseVisuals stays inactive when beatPulse is near zero and isBeat is false', () => {
  const idle = computeBeatPulseVisuals(makeMetrics({ isBeat: false, beatPulse: 0.01 }));
  assert.equal(idle.active, false);
  assert.equal(idle.ringAlpha, 0);
  assert.equal(idle.flashAlpha, 0);
  assert.equal(idle.borderAlpha, 0);
});

test('computeBeatPulseVisuals peaks at onset when isBeat is true and expands outward during decay', () => {
  const onset = computeBeatPulseVisuals(makeMetrics({ isBeat: true, beatPulse: 1.0 }));
  assert.equal(onset.active, true);
  assert.equal(onset.isOnset, true);
  assert.equal(onset.intensity, 1);
  assert.equal(onset.ringProgress, 0);
  assert.ok(onset.flashAlpha > 0.2);
  assert.ok(onset.ringAlpha > 0.65);
  assert.ok(onset.borderAlpha > 0.45);

  const midDecay = computeBeatPulseVisuals(makeMetrics({ isBeat: false, beatPulse: 0.55 }));
  assert.equal(midDecay.active, true);
  assert.equal(midDecay.isOnset, false);
  assert.ok(midDecay.ringRadiusFactor > onset.ringRadiusFactor);
  assert.ok(midDecay.ringAlpha < onset.ringAlpha);
  assert.ok(midDecay.flashAlpha < onset.flashAlpha);
  assert.ok(midDecay.borderAlpha < onset.borderAlpha);
});

test('computeBeatPulseVisuals triggers onset cleanly even if caller only flips isBeat=true', () => {
  const onsetOnly = computeBeatPulseVisuals(makeMetrics({ isBeat: true, beatPulse: 0.2 }));
  assert.equal(onsetOnly.active, true);
  assert.equal(onsetOnly.intensity, 1);
  assert.equal(onsetOnly.ringProgress, 0);
});

test('computeBeatPulseVisuals and computeBeatFrameHighlight scale flash magnitude by pulseIntensity', () => {
  assert.equal(clampPulseIntensity(-1), PULSE_INTENSITY_LIMITS.min);
  assert.equal(clampPulseIntensity(9), PULSE_INTENSITY_LIMITS.max);
  assert.equal(clampPulseIntensity(Number.NaN), PULSE_INTENSITY_LIMITS.default);

  const beatMetrics = makeMetrics({ isBeat: true, beatPulse: 1.0, beatPhase: 0.02 });
  const off = computeBeatPulseVisuals(beatMetrics, 0);
  assert.equal(off.active, false);
  assert.equal(off.flashAlpha, 0);

  const half = computeBeatPulseVisuals(beatMetrics, 0.5);
  const normal = computeBeatPulseVisuals(beatMetrics, 1.0);
  const boosted = computeBeatPulseVisuals(beatMetrics, 2.0);
  assert.ok(half.flashAlpha < normal.flashAlpha);
  assert.ok(boosted.flashAlpha > normal.flashAlpha);
  assert.ok(boosted.borderWidthScale > normal.borderWidthScale);

  const frameOff = computeBeatFrameHighlight(beatMetrics, '#FF5A1F', 0);
  assert.equal(frameOff.active, false);
  assert.equal(frameOff.pulseIntensityAttr, '0.00');

  const frameMax = computeBeatFrameHighlight(beatMetrics, '#FF5A1F', 2.0);
  assert.equal(frameMax.active, true);
  assert.equal(frameMax.pulseIntensityAttr, '2.00');
  assert.ok(frameMax.boxShadow.includes('0 0 72px'));
});

test('computeBeatFrameHighlight produces rgba frame pulse attributes on beat onset and clears when idle', () => {
  const idle = computeBeatFrameHighlight(makeMetrics({ isBeat: false, beatPulse: 0 }), '#FF5A1F');
  assert.equal(idle.active, false);
  assert.equal(idle.isBeatAttr, 'false');
  assert.equal(idle.beatPulseAttr, '0.000');
  assert.equal(idle.borderColor, '');
  assert.equal(idle.boxShadow, '');

  const onset = computeBeatFrameHighlight(
    makeMetrics({ isBeat: true, beatPulse: 1.0, beatPhase: 0.02 }),
    '#FF5A1F'
  );
  assert.equal(onset.active, true);
  assert.equal(onset.isBeatAttr, 'true');
  assert.equal(onset.beatPulseAttr, '1.000');
  assert.equal(onset.beatPhaseAttr, '0.020');
  assert.ok(onset.borderColor.startsWith('rgba(255, 90, 31,'));
  assert.ok(onset.boxShadow.includes('rgba(255, 90, 31,'));
});
