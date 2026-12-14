import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CLEAN_STUDIO_LOOK_PATCH,
  computeOpeningFlashAttenuation,
  computeVideoFadeOverlayAlpha,
  DEFAULT_PROGRESS_BAR_CONFIG,
  drawMusicProgressBarOverlay,
  drawVideoFadeOverlay,
  isDefaultProgressBarConfig,
  normalizeProgressBarConfig,
  VISUALIZER_TEMPLATE_CATEGORIES,
} from './visualizerStagePolish';
import { PALETTE_PRESETS } from '../constants/presets';

test('computeOpeningFlashAttenuation suppresses frame-0 flash and ramps smoothly to 1', () => {
  assert.equal(computeOpeningFlashAttenuation(0, true, true), 0);
  const early = computeOpeningFlashAttenuation(0.15, true, true);
  const mid = computeOpeningFlashAttenuation(0.375, true, true);
  const done = computeOpeningFlashAttenuation(0.8, true, true);

  assert.ok(early > 0 && early < 0.25, `Expected gentle early ramp, got ${early}`);
  assert.ok(mid > 0.45 && mid < 0.55, `Expected smooth midpoint ~0.5, got ${mid}`);
  assert.equal(done, 1);

  // Guard disabled or paused returns 1 immediately
  assert.equal(computeOpeningFlashAttenuation(0, true, false), 1);
  assert.equal(computeOpeningFlashAttenuation(0, false, true), 1);
});

test('computeVideoFadeOverlayAlpha computes smooth intro fade-in and outro fade-out curtains', () => {
  // Paused frames remain fully visible for editing
  assert.equal(computeVideoFadeOverlayAlpha(0, 30, 1.5, 2.0, false), 0);

  // Playing with 1.0s intro fade
  assert.equal(computeVideoFadeOverlayAlpha(0, 30, 1.0, 0, true), 1);
  const midIntro = computeVideoFadeOverlayAlpha(0.5, 30, 1.0, 0, true);
  assert.ok(midIntro > 0.45 && midIntro < 0.55);
  assert.equal(computeVideoFadeOverlayAlpha(1.2, 30, 1.0, 0, true), 0);

  // Playing with 2.0s outro fade
  assert.equal(computeVideoFadeOverlayAlpha(27.5, 30, 0, 2.0, true), 0);
  const midOutro = computeVideoFadeOverlayAlpha(29.0, 30, 0, 2.0, true);
  assert.ok(midOutro > 0.45 && midOutro < 0.55);
  assert.equal(computeVideoFadeOverlayAlpha(30.0, 30, 0, 2.0, true), 1);
});

test('normalizeProgressBarConfig sanitizes invalid inputs and preserves valid presets', () => {
  assert.deepEqual(normalizeProgressBarConfig(undefined), DEFAULT_PROGRESS_BAR_CONFIG);
  assert.equal(isDefaultProgressBarConfig(DEFAULT_PROGRESS_BAR_CONFIG), true);

  const normalized = normalizeProgressBarConfig({
    style: 'timecode-bar',
    position: 'top',
    showTimecodes: false,
  });
  assert.deepEqual(normalized, {
    style: 'timecode-bar',
    position: 'top',
    showTimecodes: false,
  });
  assert.equal(isDefaultProgressBarConfig(normalized), false);

  const bad = normalizeProgressBarConfig({ style: 'unknown', position: 'left' });
  assert.equal(bad.style, 'off');
  assert.equal(bad.position, 'bottom');
});

test('drawMusicProgressBarOverlay and drawVideoFadeOverlay draw cleanly across styles', () => {
  let fillRectCount = 0;
  let fillCount = 0;
  let textCount = 0;
  const grad = { addColorStop() {} };
  const ctx = {
    fillStyle: '',
    strokeStyle: '',
    globalAlpha: 1,
    shadowColor: '',
    shadowBlur: 0,
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    save() {},
    restore() {},
    beginPath() {},
    roundRect() {},
    rect() {},
    arc() {},
    fill() {
      fillCount++;
    },
    fillRect() {
      fillRectCount++;
    },
    fillText() {
      textCount++;
    },
    createLinearGradient() {
      return grad;
    },
  } as unknown as CanvasRenderingContext2D;

  // Off draws nothing
  drawMusicProgressBarOverlay(ctx, 1280, 720, 10, 100, DEFAULT_PROGRESS_BAR_CONFIG, PALETTE_PRESETS[0]);
  assert.equal(fillCount, 0);

  // Timecode bar draws track, progress fill, and 2 timecode labels
  drawMusicProgressBarOverlay(
    ctx,
    1280,
    720,
    42,
    180,
    { style: 'timecode-bar', position: 'bottom', showTimecodes: true },
    PALETTE_PRESETS[0]
  );
  assert.equal(fillCount, 2);
  assert.equal(textCount, 2);

  // Fade curtain draws black rect when alpha > 0
  drawVideoFadeOverlay(ctx, 1280, 720, 0);
  assert.equal(fillRectCount, 0);
  drawVideoFadeOverlay(ctx, 1280, 720, 0.5);
  assert.equal(fillRectCount, 1);

  assert.equal(VISUALIZER_TEMPLATE_CATEGORIES.length, 5);
  assert.equal(CLEAN_STUDIO_LOOK_PATCH.pulseIntensity, 0);
  assert.equal(CLEAN_STUDIO_LOOK_PATCH.glowBloomEnabled, false);
  assert.equal(CLEAN_STUDIO_LOOK_PATCH.cleanOpeningGuard, true);
});
