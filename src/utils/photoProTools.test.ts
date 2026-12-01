import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyLensGeometryToRgba,
  applyPhotoProColorToRgba,
  buildCurve5Lut,
  createDefaultPhotoProTools,
  isCustomCurvesActive,
  isHslMixerActive,
} from './photoProTools';

test('buildCurve5Lut preserves identity for default 5-point curve and lifts shadows smoothly', () => {
  const idLut = buildCurve5Lut([0, 64, 128, 192, 255]);
  assert.equal(idLut[0], 0);
  assert.equal(idLut[64], 64);
  assert.equal(idLut[128], 128);
  assert.equal(idLut[192], 192);
  assert.equal(idLut[255], 255);

  const matteLut = buildCurve5Lut([28, 80, 134, 196, 248]);
  assert.equal(matteLut[0], 28);
  assert.ok(matteLut[64] >= 78 && matteLut[64] <= 82);
  assert.equal(matteLut[255], 248);
});

test('applyPhotoProColorToRgba selectively modifies target HSL band without affecting distant hues', () => {
  const tools = createDefaultPhotoProTools();
  assert.equal(isHslMixerActive(tools.hsl), false);
  assert.equal(isCustomCurvesActive(tools.curves), false);

  // Boost Blue saturation/luminance and desaturate Red completely
  tools.hsl.red.sat = -100;
  tools.hsl.blue.lum = 40;
  assert.equal(isHslMixerActive(tools.hsl), true);

  // Pixel 0: Pure Red (220, 30, 30), Pixel 1: Pure Blue (30, 60, 220)
  const rgba = new Uint8ClampedArray([
    220, 30, 30, 255,
    30, 60, 220, 255,
  ]);

  applyPhotoProColorToRgba(rgba, tools);

  // Red pixel should now be nearly neutral gray (R ~= G ~= B)
  assert.ok(
    Math.abs(rgba[0] - rgba[1]) <= 4 && Math.abs(rgba[1] - rgba[2]) <= 4,
    `Expected desaturated red pixel, got [${rgba[0]}, ${rgba[1]}, ${rgba[2]}]`
  );

  // Blue pixel should stay strongly blue and noticeably brighter
  assert.ok(rgba[6] > rgba[4] + 80, 'Blue pixel should stay strongly blue');
  assert.ok(rgba[6] >= 220, 'Blue pixel luminance should increase');
});

test('applyPhotoProColorToRgba Color Splash isolates target hue and desaturates others', () => {
  const tools = createDefaultPhotoProTools();
  tools.colorSplash = {
    enabled: true,
    targetHueDeg: 0, // Keep Reds
    toleranceDeg: 25,
    desaturateRestPct: 100,
  };

  // Pixel 0: Red, Pixel 1: Green
  const rgba = new Uint8ClampedArray([
    230, 25, 25, 255,
    25, 210, 40, 255,
  ]);
  applyPhotoProColorToRgba(rgba, tools);

  // Red stays vibrant
  assert.ok(rgba[0] - rgba[1] > 150);
  // Green becomes monochrome
  assert.ok(Math.abs(rgba[4] - rgba[5]) <= 3 && Math.abs(rgba[5] - rgba[6]) <= 3);
});

test('applyLensGeometryToRgba returns valid warped RGBA buffer of identical dimensions', () => {
  const w = 16;
  const h = 16;
  const src = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    src[i * 4] = (i * 7) % 256;
    src[i * 4 + 1] = 120;
    src[i * 4 + 2] = 200;
    src[i * 4 + 3] = 255;
  }

  const out = applyLensGeometryToRgba(src, w, h, {
    distortion: -20,
    perspectiveH: 10,
    perspectiveV: -8,
  });
  assert.equal(out.length, src.length);
  assert.equal(out[3], 255);
});

test('dehaze and clarity modify midtone pixel contrast deterministically', () => {
  const buf = new Uint8ClampedArray([160, 145, 130, 255, 80, 90, 100, 255]);
  const copy = new Uint8ClampedArray(buf);
  const tools = createDefaultPhotoProTools();
  tools.dehaze = 60;
  tools.clarity = 50;
  applyPhotoProColorToRgba(copy, tools);
  assert.notDeepEqual(Array.from(copy), Array.from(buf));
  assert.equal(copy[3], 255);
  assert.equal(copy[7], 255);
});
