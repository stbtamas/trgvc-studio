import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeBackgroundDrawRect,
  DEFAULT_BACKGROUND_IMAGE_SETTINGS,
  normalizeBackgroundImageSettings,
  validateBackgroundImageFile,
} from './backgroundImage';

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
