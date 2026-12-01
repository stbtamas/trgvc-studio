import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAiPictureUpscalePrompt,
  clampUpscaleDimension,
  computeCanvasFitRect,
  computeFreeCustomDimensions,
  computeUpscaleTargetSpec,
  pickClosestSupportedGeminiAspect,
  pickGeminiImageSizeForTarget,
} from './aiImageUpscale';

test('computeUpscaleTargetSpec produces exact 16:9 standard resolutions (720p, 1080p, 1440p, 2160p)', () => {
  const cases = [
    { tier: '720p' as const, w: 1280, h: 720, geminiSize: '2K' },
    { tier: '1080p' as const, w: 1920, h: 1080, geminiSize: '2K' },
    { tier: '1440p' as const, w: 2560, h: 1440, geminiSize: '4K' },
    { tier: '2160p' as const, w: 3840, h: 2160, geminiSize: '4K' },
  ];

  for (const c of cases) {
    const spec = computeUpscaleTargetSpec({
      sourceWidth: 1024,
      sourceHeight: 1024,
      aspectPreset: '16:9',
      resolutionPreset: c.tier,
    });
    assert.equal(spec.targetWidth, c.w);
    assert.equal(spec.targetHeight, c.h);
    assert.equal(spec.geminiAspectRatio, '16:9');
    assert.equal(spec.geminiImageSize, c.geminiSize);
    assert.equal(spec.isAspectRatioChanged, true);
  }
});

test('computeUpscaleTargetSpec produces exact 9:16 vertical resolutions (720p, 1080p, 1440p, 2160p)', () => {
  const cases = [
    { tier: '720p' as const, w: 720, h: 1280 },
    { tier: '1080p' as const, w: 1080, h: 1920 },
    { tier: '1440p' as const, w: 1440, h: 2560 },
    { tier: '2160p' as const, w: 2160, h: 3840 },
  ];

  for (const c of cases) {
    const spec = computeUpscaleTargetSpec({
      sourceWidth: 1920,
      sourceHeight: 1080,
      aspectPreset: '9:16',
      resolutionPreset: c.tier,
    });
    assert.equal(spec.targetWidth, c.w);
    assert.equal(spec.targetHeight, c.h);
    assert.equal(spec.geminiAspectRatio, '9:16');
    assert.equal(spec.isAspectRatioChanged, true);
  }
});

test('computeUpscaleTargetSpec supports original ratio and free custom pixel dimensions', () => {
  const orig = computeUpscaleTargetSpec({
    sourceWidth: 1200,
    sourceHeight: 800,
    aspectPreset: 'original',
    resolutionPreset: '1440p',
  });
  assert.equal(orig.targetWidth, 2160);
  assert.equal(orig.targetHeight, 1440);
  assert.equal(orig.isAspectRatioChanged, false);

  const custom = computeUpscaleTargetSpec({
    sourceWidth: 1000,
    sourceHeight: 1000,
    aspectPreset: 'custom',
    resolutionPreset: 'custom',
    customWidth: 2450,
    customHeight: 1300,
  });
  assert.equal(custom.targetWidth, 2450);
  assert.equal(custom.targetHeight, 1300);
  assert.equal(custom.geminiAspectRatio, '16:9');
  assert.equal(custom.geminiImageSize, '4K');
  assert.equal(custom.isAspectRatioChanged, true);
});

test('computeFreeCustomDimensions respects lockAspect toggle and clamps bounds', () => {
  const locked = computeFreeCustomDimensions(1600, 900, 3200, 900, true, 'width');
  assert.deepEqual(locked, { width: 3200, height: 1800 });

  const unlocked = computeFreeCustomDimensions(1600, 900, 1500, 2100, false, 'width');
  assert.deepEqual(unlocked, { width: 1500, height: 2100 });

  assert.equal(clampUpscaleDimension(10), 64);
  assert.equal(clampUpscaleDimension(99999), 7680);
});

test('pickClosestSupportedGeminiAspect and pickGeminiImageSizeForTarget choose optimal API params', () => {
  assert.equal(pickClosestSupportedGeminiAspect(3840, 2160), '16:9');
  assert.equal(pickClosestSupportedGeminiAspect(1080, 1920), '9:16');
  assert.equal(pickClosestSupportedGeminiAspect(1080, 1080), '1:1');
  assert.equal(pickClosestSupportedGeminiAspect(4000, 1000), '4:1');
  assert.equal(pickGeminiImageSizeForTarget(3840, 2160, '2160p'), '4K');
  assert.equal(pickGeminiImageSizeForTarget(2560, 1440, '1440p'), '4K');
  assert.equal(pickGeminiImageSizeForTarget(1920, 1080, '1080p'), '2K');
  assert.equal(pickGeminiImageSizeForTarget(800, 600, 'custom'), '1K');
});

test('computeCanvasFitRect computes exact zero-distortion rects for cover, contain, and stretch', () => {
  // 1000x1000 square fitted into 1920x1080 cover crops vertically centered
  const cover = computeCanvasFitRect(1000, 1000, 1920, 1080, 'cover');
  assert.equal(cover.dx, 0);
  assert.equal(cover.dy, 0);
  assert.equal(cover.dw, 1920);
  assert.equal(cover.dh, 1080);
  assert.equal(cover.sx, 0);
  assert.equal(cover.sw, 1000);
  assert.ok(Math.abs(cover.sh - 562.5) < 0.01);
  assert.ok(Math.abs(cover.sy - 218.75) < 0.01);

  // 1000x1000 square fitted into 1920x1080 contain centers horizontally
  const contain = computeCanvasFitRect(1000, 1000, 1920, 1080, 'contain');
  assert.equal(contain.dw, 1080);
  assert.equal(contain.dh, 1080);
  assert.equal(contain.dx, 420);
  assert.equal(contain.dy, 0);

  const stretch = computeCanvasFitRect(1000, 1000, 1920, 1080, 'stretch');
  assert.deepEqual(stretch, {
    sx: 0,
    sy: 0,
    sw: 1000,
    sh: 1000,
    dx: 0,
    dy: 0,
    dw: 1920,
    dh: 1080,
  });
});

test('buildAiPictureUpscalePrompt instructs natural outpainting when aspect ratio changes', () => {
  const reframed = buildAiPictureUpscalePrompt({
    styleMode: 'photo-realism',
    sourceWidth: 1080,
    sourceHeight: 1080,
    targetWidth: 1920,
    targetHeight: 1080,
    geminiAspectRatio: '16:9',
  });
  assert.match(reframed, /outpaint\/extend/i);
  assert.match(reframed, /ZERO stretching/i);
  assert.match(reframed, /1920×1080/);

  const sameRatio = buildAiPictureUpscalePrompt({
    styleMode: 'album-artwork',
    sourceWidth: 1280,
    sourceHeight: 720,
    targetWidth: 3840,
    targetHeight: 2160,
    geminiAspectRatio: '16:9',
  });
  assert.match(sameRatio, /Keep the exact composition/i);
  assert.match(sameRatio, /3840×2160/);
});
