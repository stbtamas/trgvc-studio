import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCinemaColorGradeFilter,
  buildCustomAccentPalette,
  computeBeatCameraMotion,
  computeLetterboxBarHeight,
  DEFAULT_CINEMA_FX,
  drawAmbientParticlesLayer,
  isDefaultCinemaFx,
  isValidHexColor,
  normalizeCinemaFx,
  sanitizeWatermarkText,
} from './studioCinemaFx';
import { PALETTE_PRESETS } from '../constants/presets';
import type { AudioMetrics } from '../types';

test('normalizeCinemaFx clamps bounds and preserves safe defaults', () => {
  const def = normalizeCinemaFx(undefined);
  assert.deepEqual(def, DEFAULT_CINEMA_FX);
  assert.equal(isDefaultCinemaFx(def), true);

  const clamped = normalizeCinemaFx({
    vignette: 4.5,
    filmGrain: -2,
    scanlines: 2,
    ambientParticles: 1.8,
    beatCameraShake: -1,
    beatCameraZoom: 9,
    mirrorMode: 'quad',
    hueShiftDeg: 999,
    saturationPct: 5,
    letterbox: '2.35:1',
    watermarkText: '  TRGVC\nLIVE  ',
    watermarkOpacity: 2,
    watermarkPosition: 'top-left',
  });

  assert.equal(clamped.vignette, 1);
  assert.equal(clamped.filmGrain, 0);
  assert.equal(clamped.scanlines, 0.65);
  assert.equal(clamped.ambientParticles, 1);
  assert.equal(clamped.beatCameraShake, 0);
  assert.equal(clamped.beatCameraZoom, 1);
  assert.equal(clamped.mirrorMode, 'quad');
  assert.equal(clamped.hueShiftDeg, 180);
  assert.equal(clamped.saturationPct, 40);
  assert.equal(clamped.letterbox, '2.35:1');
  assert.equal(clamped.watermarkText, 'TRGVC LIVE');
  assert.equal(clamped.watermarkOpacity, 0.85);
  assert.equal(clamped.watermarkPosition, 'top-left');
  assert.equal(isDefaultCinemaFx(clamped), false);
});

test('sanitizeWatermarkText strips control characters and caps length at 42', () => {
  const dirty = '  @TRGVC\x00\r\n   STUDIO   BROADCAST   CHANNEL   EXTRA_LONG_SUFFIX_TEXT  ';
  const clean = sanitizeWatermarkText(dirty);
  assert.ok(!/[\r\n\x00-\x1F]/.test(clean));
  assert.ok(clean.length <= 42);
  assert.equal(clean.startsWith('@TRGVC STUDIO'), true);
});

test('computeBeatCameraMotion produces zero transform when disabled and reactive punch on beat', () => {
  const metrics: AudioMetrics = {
    bass: 0.85,
    mid: 0.5,
    treble: 0.4,
    overall: 0.7,
    isBeat: true,
    beatPulse: 0.9,
    estimatedBpm: 128,
  };

  const off = computeBeatCameraMotion(
    { ...DEFAULT_CINEMA_FX, beatCameraShake: 0, beatCameraZoom: 0 },
    metrics,
    1080,
    2.5
  );
  assert.equal(off.active, false);
  assert.equal(off.scale, 1);
  assert.equal(off.offsetX, 0);
  assert.equal(off.offsetY, 0);

  const active = computeBeatCameraMotion(
    { ...DEFAULT_CINEMA_FX, beatCameraShake: 0.8, beatCameraZoom: 0.75 },
    metrics,
    1080,
    2.5
  );
  assert.equal(active.active, true);
  assert.ok(active.scale > 1.01 && active.scale <= 1.25);
  assert.ok(Math.abs(active.offsetX) > 0 || Math.abs(active.offsetY) > 0);
});

test('buildCinemaColorGradeFilter and computeLetterboxBarHeight compute cinema optics accurately', () => {
  assert.equal(buildCinemaColorGradeFilter(DEFAULT_CINEMA_FX), null);

  const filter = buildCinemaColorGradeFilter({
    ...DEFAULT_CINEMA_FX,
    hueShiftDeg: 45,
    saturationPct: 135,
  });
  assert.equal(filter, 'hue-rotate(45deg) saturate(135%)');

  assert.equal(computeLetterboxBarHeight(1920, 1080, 'off'), 0);
  const bar185 = computeLetterboxBarHeight(1920, 1080, '1.85:1');
  const bar235 = computeLetterboxBarHeight(1920, 1080, '2.35:1');
  assert.ok(bar185 > 0 && bar235 > bar185);
});

test('isValidHexColor and buildCustomAccentPalette produce valid custom palettes', () => {
  assert.equal(isValidHexColor('#00d8ff'), true);
  assert.equal(isValidHexColor('#fff'), false);
  assert.equal(isValidHexColor('not-a-color'), false);

  const custom = buildCustomAccentPalette(PALETTE_PRESETS[0], '#ff3366', '#22ffaa');
  assert.equal(custom.primary, '#FF3366');
  assert.equal(custom.secondary, '#22FFAA');
  assert.equal(custom.background, PALETTE_PRESETS[0].background);
});

test('drawAmbientParticlesLayer respects empty-center aperture exclusion zone', () => {
  const arcs: Array<{ x: number; y: number; r: number }> = [];
  const ctx = {
    fillStyle: '#fff',
    save: () => {},
    restore: () => {},
    beginPath: () => {},
    arc: (x: number, y: number, r: number) => {
      arcs.push({ x, y, r });
    },
    fill: () => {},
  } as unknown as CanvasRenderingContext2D;

  const metrics: AudioMetrics = {
    bass: 0.6,
    mid: 0.4,
    treble: 0.3,
    overall: 0.5,
    isBeat: false,
    beatPulse: 0.4,
    estimatedBpm: 120,
  };

  const cx = 640;
  const cy = 360;
  const clearRadius = 180;

  drawAmbientParticlesLayer(ctx, 1280, 720, 3.5, metrics, PALETTE_PRESETS[0], 0.9, {
    cx,
    cy,
    radius: clearRadius,
  });

  assert.ok(arcs.length > 0, 'Expected ambient particles to draw outside aperture');
  for (const arc of arcs) {
    const dist = Math.hypot(arc.x - cx, arc.y - cy);
    assert.ok(
      dist >= clearRadius,
      `Expected particle outside clear aperture (${clearRadius}), got ${dist.toFixed(1)}`
    );
  }
});
