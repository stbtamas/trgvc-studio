import test from 'node:test';
import assert from 'node:assert/strict';
import { PALETTE_PRESETS } from '../constants/presets';
import type { AudioMetrics } from '../types';
import {
  clampPulseIntensity,
  clampStrobeIntensity,
  computeBeatFrameHighlight,
  computeBeatPulseVisuals,
  computeStrobeFlashVisuals,
  PULSE_INTENSITY_LIMITS,
  STROBE_EFFECT_LIMITS,
} from './beatPulseEffect';
import { DEFAULT_STUDIO_CONFIG } from './inspectorSections';
import { renderVisualizerFrame } from './visualizerRenderer';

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

test('computeStrobeFlashVisuals flashes at full opacity on beat onset when enabled and scales by intensity', () => {
  assert.equal(clampStrobeIntensity(0), STROBE_EFFECT_LIMITS.min);
  assert.equal(clampStrobeIntensity(2.5), STROBE_EFFECT_LIMITS.max);
  assert.equal(clampStrobeIntensity(Number.NaN), STROBE_EFFECT_LIMITS.default);

  const beatOnset = makeMetrics({ isBeat: true, beatPulse: 1.0 });
  const off = computeStrobeFlashVisuals(beatOnset, false, 1.0);
  assert.equal(off.active, false);
  assert.equal(off.alpha, 0);

  const fullStrobe = computeStrobeFlashVisuals(beatOnset, true, 1.0);
  assert.equal(fullStrobe.active, true);
  assert.equal(fullStrobe.alpha, 1);

  const halfStrobe = computeStrobeFlashVisuals(beatOnset, true, 0.5);
  assert.equal(halfStrobe.active, true);
  assert.equal(halfStrobe.alpha, 0.5);

  const decayed = computeStrobeFlashVisuals(makeMetrics({ isBeat: false, beatPulse: 0.4 }), true, 1.0);
  assert.equal(decayed.active, true);
  assert.ok(decayed.alpha > 0 && decayed.alpha < 0.25);

  const idle = computeStrobeFlashVisuals(makeMetrics({ isBeat: false, beatPulse: 0 }), true, 1.0);
  assert.equal(idle.active, false);
  assert.equal(idle.alpha, 0);
});

test('renderVisualizerFrame draws full-opacity strobe fillRect only when strobeEnabled is true on beat', () => {
  const fillCalls: Array<{ fillStyle: string; w: number; h: number }> = [];
  const grad = { addColorStop() {} };
  const ctx = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineJoin: 'miter',
    lineCap: 'butt',
    globalAlpha: 1,
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    shadowColor: '',
    shadowBlur: 0,
    save() {},
    restore() {},
    translate() {},
    rotate() {},
    scale() {},
    beginPath() {},
    moveTo() {},
    lineTo() {},
    arc() {},
    stroke() {},
    fill() {},
    roundRect() {},
    strokeRect() {},
    fillText() {},
    createRadialGradient() {
      return grad;
    },
    createLinearGradient() {
      return grad;
    },
    fillRect(_x: number, _y: number, w: number, h: number) {
      fillCalls.push({ fillStyle: String(ctx.fillStyle), w, h });
    },
  } as unknown as CanvasRenderingContext2D;

  const freq = new Uint8Array(64).fill(80);
  const time = new Uint8Array(64).fill(128);
  const peakCaps = new Float32Array(64);
  const palette = PALETTE_PRESETS[0];
  const beatOnset = makeMetrics({ isBeat: true, beatPulse: 1.0 });

  renderVisualizerFrame({
    ctx,
    width: 640,
    height: 360,
    currentTime: 1.0,
    duration: 20,
    isPlaying: true,
    frequencyData: freq,
    timeDomainData: time,
    metrics: beatOnset,
    config: { ...DEFAULT_STUDIO_CONFIG, strobeEnabled: false, strobeIntensity: 1.0 },
    palette,
    peakCaps,
  });
  assert.equal(
    fillCalls.some((c) => c.fillStyle === 'rgba(255, 255, 255, 1)'),
    false
  );

  fillCalls.length = 0;
  renderVisualizerFrame({
    ctx,
    width: 640,
    height: 360,
    currentTime: 1.0,
    duration: 20,
    isPlaying: true,
    frequencyData: freq,
    timeDomainData: time,
    metrics: beatOnset,
    config: { ...DEFAULT_STUDIO_CONFIG, strobeEnabled: true, strobeIntensity: 1.0 },
    palette,
    peakCaps,
  });
  const lastFill = fillCalls[fillCalls.length - 1];
  assert.deepEqual(lastFill, { fillStyle: 'rgba(255, 255, 255, 1)', w: 640, h: 360 });
});

