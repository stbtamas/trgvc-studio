import test from 'node:test';
import assert from 'node:assert/strict';
import { PALETTE_PRESETS } from '../constants/presets';
import type { AudioMetrics } from '../types';
import {
  computeBackgroundDrawRect,
  computeBeatBackgroundAlpha,
  DEFAULT_BACKGROUND_IMAGE_SETTINGS,
  normalizeBackgroundImageSettings,
  validateBackgroundImageFile,
} from './backgroundImage';
import { DEFAULT_STUDIO_CONFIG } from './inspectorSections';
import { renderVisualizerFrame } from './visualizerRenderer';

function makeMetrics(overrides: Partial<AudioMetrics> = {}): AudioMetrics {
  return {
    bass: 0.2,
    mid: 0.2,
    treble: 0.15,
    overall: 0.2,
    isBeat: false,
    beatPulse: 0,
    estimatedBpm: 120,
    beatPhase: 0,
    ...overrides,
  };
}

test('validateBackgroundImageFile accepts supported images and rejects invalid/oversized files', () => {
  assert.deepEqual(
    validateBackgroundImageFile({ type: 'image/png', name: 'cover.png', size: 1024 }),
    { valid: true }
  );
  assert.deepEqual(
    validateBackgroundImageFile({ type: '', name: 'artwork.WEBP', size: 2048 }),
    { valid: true }
  );

  const badType = validateBackgroundImageFile({
    type: 'audio/mpeg',
    name: 'song.mp3',
    size: 1024,
  });
  assert.equal(badType.valid, false);

  const tooBig = validateBackgroundImageFile({
    type: 'image/jpeg',
    name: 'huge.jpg',
    size: 30 * 1024 * 1024,
  });
  assert.equal(tooBig.valid, false);
});

test('normalizeBackgroundImageSettings clamps opacity, blur, and falls back safely', () => {
  const normalized = normalizeBackgroundImageSettings(DEFAULT_BACKGROUND_IMAGE_SETTINGS, {
    opacity: 2.5,
    blurPx: -5,
    fit: 'contain',
  });
  assert.deepEqual(normalized, { opacity: 1.0, blurPx: 0, fit: 'contain' });

  const clampedLow = normalizeBackgroundImageSettings(DEFAULT_BACKGROUND_IMAGE_SETTINGS, {
    opacity: 0.01,
    blurPx: 60,
  });
  assert.deepEqual(clampedLow, { opacity: 0.1, blurPx: 24, fit: 'cover' });
});

test('computeBackgroundDrawRect center-crops in cover mode and preserves aspect in contain mode', () => {
  // Wide 2000x1000 image in square 1000x1000 canvas (cover) -> crops 500px off left/right
  const coverRect = computeBackgroundDrawRect(2000, 1000, 1000, 1000, 'cover');
  assert.deepEqual(coverRect, {
    sx: 500,
    sy: 0,
    sw: 1000,
    sh: 1000,
    dx: 0,
    dy: 0,
    dw: 1000,
    dh: 1000,
  });

  // Wide 2000x1000 image in square 1000x1000 canvas (contain) -> letterboxed 1000x500 centered vertically
  const containRect = computeBackgroundDrawRect(2000, 1000, 1000, 1000, 'contain');
  assert.deepEqual(containRect, {
    sx: 0,
    sy: 0,
    sw: 2000,
    sh: 1000,
    dx: 0,
    dy: 250,
    dw: 1000,
    dh: 500,
  });
});

test('computeBeatBackgroundAlpha keeps configured opacity when idle and subtly fades during intense beats', () => {
  const baseOpacity = 0.6;
  const idleAlpha = computeBeatBackgroundAlpha(baseOpacity, makeMetrics({ beatPulse: 0, isBeat: false }));
  assert.equal(idleAlpha, baseOpacity);

  const softDecayAlpha = computeBeatBackgroundAlpha(
    baseOpacity,
    makeMetrics({ beatPulse: 0.35, bass: 0.25, overall: 0.2, isBeat: false })
  );
  assert.ok(softDecayAlpha < baseOpacity && softDecayAlpha > 0.52);

  const intenseBeatAlpha = computeBeatBackgroundAlpha(
    baseOpacity,
    makeMetrics({ beatPulse: 1.0, bass: 0.95, overall: 0.85, isBeat: true })
  );
  assert.ok(intenseBeatAlpha < softDecayAlpha);
  assert.ok(intenseBeatAlpha >= 0.42 && intenseBeatAlpha <= 0.5);

  const disabledPulseAlpha = computeBeatBackgroundAlpha(
    baseOpacity,
    makeMetrics({ beatPulse: 1.0, bass: 1.0, isBeat: true }),
    0
  );
  assert.equal(disabledPulseAlpha, baseOpacity);
});

test('renderVisualizerFrame applies beat-based alpha fade to background imagery without leaking globalAlpha', () => {
  const drawnAlphas: number[] = [];
  const alphaStack: number[] = [];
  const grad = { addColorStop() {} };
  const ctx = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineJoin: 'miter',
    lineCap: 'butt',
    globalAlpha: 1,
    filter: 'none',
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    shadowColor: '',
    shadowBlur: 0,
    save() {
      alphaStack.push(ctx.globalAlpha);
    },
    restore() {
      ctx.globalAlpha = alphaStack.pop() ?? 1;
    },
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
    fillRect() {},
    drawImage() {
      drawnAlphas.push(ctx.globalAlpha);
    },
    createRadialGradient() {
      return grad;
    },
    createLinearGradient() {
      return grad;
    },
  } as unknown as CanvasRenderingContext2D;

  const mockBgImage = {
    complete: true,
    naturalWidth: 1280,
    naturalHeight: 720,
  } as unknown as HTMLImageElement;

  const freq = new Uint8Array(64).fill(90);
  const time = new Uint8Array(64).fill(128);
  const peakCaps = new Float32Array(64);
  const palette = PALETTE_PRESETS[0];
  const config = {
    ...DEFAULT_STUDIO_CONFIG,
    backgroundImage: { opacity: 0.7, blurPx: 0, fit: 'cover' as const },
  };

  renderVisualizerFrame({
    ctx,
    width: 640,
    height: 360,
    currentTime: 1.0,
    duration: 20,
    isPlaying: true,
    frequencyData: freq,
    timeDomainData: time,
    metrics: makeMetrics({ beatPulse: 0, isBeat: false }),
    config,
    palette,
    peakCaps,
    backgroundImage: mockBgImage,
  });
  assert.equal(drawnAlphas[0], 0.7);
  assert.equal(ctx.globalAlpha, 1);

  drawnAlphas.length = 0;
  renderVisualizerFrame({
    ctx,
    width: 640,
    height: 360,
    currentTime: 1.0,
    duration: 20,
    isPlaying: true,
    frequencyData: freq,
    timeDomainData: time,
    metrics: makeMetrics({ beatPulse: 1.0, bass: 0.95, overall: 0.85, isBeat: true }),
    config,
    palette,
    peakCaps,
    backgroundImage: mockBgImage,
  });
  assert.equal(drawnAlphas.length, 1);
  assert.ok(drawnAlphas[0] < 0.7 && drawnAlphas[0] >= 0.48);
  assert.equal(ctx.globalAlpha, 1);
});
