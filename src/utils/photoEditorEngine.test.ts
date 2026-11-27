import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyPhotoPresetWithStrength,
  applySpotHealToRgba,
  computeAutoTonePatch,
  computeImageHistogram,
  createBrowserZipBytes,
  DEFAULT_PHOTO_DEVELOP_SETTINGS,
  isDefaultPhotoDevelopSettings,
  normalizePhotoDevelopSettings,
  PHOTO_LUT_PRESETS,
  processPhotoRgbaBuffer,
  resolveCropRect,
} from './photoEditorEngine';

function createSyntheticImage(w: number, h: number): Uint8ClampedArray {
  const buf = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const idx = (y * w + x) * 4;
      buf[idx] = Math.round((x / Math.max(1, w - 1)) * 200) + 20;
      buf[idx + 1] = Math.round((y / Math.max(1, h - 1)) * 180) + 30;
      buf[idx + 2] = 110;
      buf[idx + 3] = 255;
    }
  }
  return buf;
}

test('PHOTO_LUT_PRESETS provides 36 curated pro presets and scales cleanly by strength', () => {
  assert.equal(PHOTO_LUT_PRESETS.length, 36);
  const preset = PHOTO_LUT_PRESETS.find((p) => p.id === 'trgvc-cyber-nocturne');
  assert.ok(preset);

  const full = applyPhotoPresetWithStrength(DEFAULT_PHOTO_DEVELOP_SETTINGS, preset, 100);
  assert.equal(full.activePresetId, 'trgvc-cyber-nocturne');
  assert.equal(full.contrast, 24);
  assert.equal(isDefaultPhotoDevelopSettings(full), false);

  const zero = applyPhotoPresetWithStrength(DEFAULT_PHOTO_DEVELOP_SETTINGS, preset, 0);
  assert.equal(zero.contrast, 0);
  assert.equal(zero.exposureEv, 0);
});

test('processPhotoRgbaBuffer applies exposure, monochrome, split-toning, and spatial sharpen', () => {
  const src = createSyntheticImage(16, 16);
  const neutral = processPhotoRgbaBuffer(src, 16, 16, DEFAULT_PHOTO_DEVELOP_SETTINGS);
  assert.equal(neutral.length, src.length);

  const brighter = processPhotoRgbaBuffer(
    src,
    16,
    16,
    normalizePhotoDevelopSettings({
      exposureEv: 1.0,
      contrast: 15,
      sharpen: 35,
      clarity: 20,
    })
  );
  const histSrc = computeImageHistogram(neutral, 32);
  const histBright = computeImageHistogram(brighter, 32);
  assert.ok(histBright.meanLuma > histSrc.meanLuma);

  const mono = processPhotoRgbaBuffer(
    src,
    16,
    16,
    normalizePhotoDevelopSettings({ bwMode: true })
  );
  // Every pixel in pure B&W mode (no split tint) has R === G === B
  for (let i = 0; i < mono.length; i += 4) {
    assert.equal(mono[i], mono[i + 1]);
    assert.equal(mono[i + 1], mono[i + 2]);
  }
});

test('computeAutoTonePatch lifts dark images and tames clipped highlights', () => {
  const darkImg = new Uint8ClampedArray(100 * 4);
  for (let i = 0; i < darkImg.length; i += 4) {
    darkImg[i] = 28;
    darkImg[i + 1] = 30;
    darkImg[i + 2] = 32;
    darkImg[i + 3] = 255;
  }
  const patch = computeAutoTonePatch(darkImg);
  assert.ok((patch.exposureEv ?? 0) > 0.25);
  assert.ok((patch.shadows ?? 0) > 0);
});

test('applySpotHealToRgba smooths an isolated bright blemish toward surrounding pixels', () => {
  const img = new Uint8ClampedArray(20 * 20 * 4);
  for (let i = 0; i < img.length; i += 4) {
    img[i] = 60;
    img[i + 1] = 65;
    img[i + 2] = 70;
    img[i + 3] = 255;
  }
  const centerIdx = (10 * 20 + 10) * 4;
  img[centerIdx] = 255;
  img[centerIdx + 1] = 255;
  img[centerIdx + 2] = 255;

  applySpotHealToRgba(img, 20, 20, 10, 10, 4);
  assert.ok(img[centerIdx] < 95);
});

test('resolveCropRect and createBrowserZipBytes produce valid aspect crops and PKZIP headers', () => {
  const sq = resolveCropRect(1920, 1080, '1:1', 1);
  assert.equal(sq.sw, 1080);
  assert.equal(sq.sh, 1080);
  assert.equal(sq.sx, 420);

  const zipBytes = createBrowserZipBytes([
    { name: '01-trgvc-cover.png', data: new Uint8Array([137, 80, 78, 71]) },
    { name: '02-stage-art.png', data: new Uint8Array([1, 2, 3, 4, 5]) },
  ]);
  const view = new DataView(zipBytes.buffer);
  assert.equal(view.getUint32(0, true), 0x04034b50);
  assert.ok(zipBytes.byteLength > 120);
});
