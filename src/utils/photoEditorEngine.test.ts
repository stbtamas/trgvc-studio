import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyLocalSuperResSharpenRgba,
  applyPhotoPresetWithStrength,
  applySpotHealToRgba,
  computeAutoTonePatch,
  computeImageHistogram,
  computeResizedDimensions,
  createBrowserZipBytes,
  createDefaultShapeLayer,
  createDefaultTextLayer,
  createPhotoHistory,
  DEFAULT_PHOTO_DEVELOP_SETTINGS,
  encodePngBytesToIcoBytes,
  encodeRgbaToBmpBytes,
  estimateExportFileSizeBytes,
  isDefaultPhotoDevelopSettings,
  normalizePhotoDevelopSettings,
  PHOTO_EXPORT_FORMATS,
  PHOTO_LUT_PRESETS,
  PHOTO_OUTPUT_SIZE_PRESETS,
  PHOTOSHOP_FILTER_GALLERY_PRESETS,
  processPhotoRgbaBuffer,
  pushPhotoHistory,
  redoPhotoHistory,
  resolveCanvasResizePlacement,
  resolveCropRect,
  resolveExportTargetDimensions,
  undoPhotoHistory,
  wrapPngDataUrlInSvg,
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

test('processPhotoRgbaBuffer supports Photoshop Levels, Invert, Duotone, and Magic BG Cutout', () => {
  const src = new Uint8ClampedArray([
    10, 20, 30, 255, // dark background pixel
    220, 120, 60, 255, // bright foreground pixel
  ]);

  const inverted = processPhotoRgbaBuffer(
    src,
    2,
    1,
    normalizePhotoDevelopSettings({ invertColors: true })
  );
  assert.equal(inverted[0], 245);
  assert.equal(inverted[1], 235);
  assert.equal(inverted[2], 225);

  const levels = processPhotoRgbaBuffer(
    src,
    2,
    1,
    normalizePhotoDevelopSettings({ levelsBlack: 40, levelsGamma: 1, levelsWhite: 200 })
  );
  assert.equal(levels[0], 0);
  assert.equal(levels[4], 255);

  const duotone = processPhotoRgbaBuffer(
    src,
    2,
    1,
    normalizePhotoDevelopSettings({
      duotoneEnabled: true,
      duotoneDarkHex: '#000000',
      duotoneLightHex: '#00ff00',
    })
  );
  assert.equal(duotone[0], 0);
  assert.ok(duotone[5] > duotone[1]);

  const cutout = processPhotoRgbaBuffer(
    src,
    2,
    1,
    normalizePhotoDevelopSettings({
      bgCutoutEnabled: true,
      bgCutoutColorHex: '#0a141e',
      bgCutoutTolerance: 15,
      bgCutoutSoftness: 5,
    })
  );
  assert.equal(cutout[3], 0); // matching background pixel becomes transparent
  assert.equal(cutout[7], 255); // foreground pixel stays opaque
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

test('computeResizedDimensions and resolveCanvasResizePlacement preserve aspect ratio and 9-anchor offsets', () => {
  const lockedW = computeResizedDimensions(1920, 1080, 960, 1080, true, 'width');
  assert.deepEqual(lockedW, { width: 960, height: 540 });

  const lockedH = computeResizedDimensions(1920, 1080, 1920, 2160, true, 'height');
  assert.deepEqual(lockedH, { width: 3840, height: 2160 });

  const unlocked = computeResizedDimensions(1920, 1080, 1080, 1080, false, 'width');
  assert.deepEqual(unlocked, { width: 1080, height: 1080 });

  assert.deepEqual(resolveCanvasResizePlacement(100, 100, 300, 200, 'tl'), { dx: 0, dy: 0 });
  assert.deepEqual(resolveCanvasResizePlacement(100, 100, 300, 200, 'mc'), { dx: 100, dy: 50 });
  assert.deepEqual(resolveCanvasResizePlacement(100, 100, 300, 200, 'br'), { dx: 200, dy: 100 });
});

test('multi-format export specs, target sizes, BMP, ICO, SVG encoders, and size estimator work deterministically', () => {
  assert.equal(PHOTO_EXPORT_FORMATS.length, 7);
  assert.equal(PHOTO_OUTPUT_SIZE_PRESETS.length, 13);

  assert.deepEqual(resolveExportTargetDimensions(1280, 720, 'original', 0, 0, 150), {
    width: 1920,
    height: 1080,
  });
  assert.deepEqual(resolveExportTargetDimensions(1280, 720, 'album-3000', 0, 0, 100), {
    width: 3000,
    height: 3000,
  });
  assert.deepEqual(resolveExportTargetDimensions(1280, 720, 'custom', 2048, 1024, 100), {
    width: 2048,
    height: 1024,
  });

  const rgba = new Uint8ClampedArray([255, 10, 20, 255, 0, 128, 255, 128]);
  const bmp = encodeRgbaToBmpBytes(rgba, 2, 1);
  assert.equal(bmp[0], 0x42); // 'B'
  assert.equal(bmp[1], 0x4d); // 'M'
  assert.equal(bmp.byteLength, 54 + 8);
  assert.equal(bmp[54], 20); // B
  assert.equal(bmp[55], 10); // G
  assert.equal(bmp[56], 255); // R
  assert.equal(bmp[57], 255); // A

  const fakePng = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const ico = encodePngBytesToIcoBytes(fakePng, 256, 256);
  const icoView = new DataView(ico.buffer);
  assert.equal(icoView.getUint16(2, true), 1); // ICO type
  assert.equal(icoView.getUint16(4, true), 1); // 1 image
  assert.equal(ico[6], 0); // 256px encoded as 0
  assert.equal(ico.byteLength, 22 + fakePng.byteLength);

  const svg = wrapPngDataUrlInSvg('data:image/png;base64,AAAA', 800, 600);
  assert.ok(svg.includes('viewBox="0 0 800 600"'));
  assert.ok(svg.includes('href="data:image/png;base64,AAAA"'));

  const bmpEst = estimateExportFileSizeBytes(1920, 1080, 'image/bmp', 92);
  const webpEst = estimateExportFileSizeBytes(1920, 1080, 'image/webp', 85);
  assert.ok(bmpEst > webpEst);
});

test('applyLocalSuperResSharpenRgba enhances edges while preserving alpha', () => {
  const w = 5;
  const h = 5;
  const img = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const idx = (y * w + x) * 4;
      const val = x >= 2 ? 180 : 60;
      img[idx] = val;
      img[idx + 1] = val;
      img[idx + 2] = val;
      img[idx + 3] = 200;
    }
  }
  const sharp = applyLocalSuperResSharpenRgba(img, w, h, 0.8);
  const edgeIdx = (2 * w + 2) * 4; // bright side of edge
  assert.ok(sharp[edgeIdx] > img[edgeIdx]);
  assert.equal(sharp[edgeIdx + 3], 200);
});

test('PhotoHistoryStack supports push, undo, redo, branch truncation, and layer factories', () => {
  let stack = createPhotoHistory({ v: 1 }, 'Original');
  stack = pushPhotoHistory(stack, { v: 2 }, 'Add Text');
  stack = pushPhotoHistory(stack, { v: 3 }, 'Resize');
  assert.equal(stack.index, 2);

  const u1 = undoPhotoHistory(stack);
  assert.deepEqual(u1.state, { v: 2 });
  const u2 = undoPhotoHistory(u1.stack);
  assert.deepEqual(u2.state, { v: 1 });
  const u3 = undoPhotoHistory(u2.stack);
  assert.equal(u3.state, null);

  const r1 = redoPhotoHistory(u2.stack);
  assert.deepEqual(r1.state, { v: 2 });

  const branched = pushPhotoHistory(r1.stack, { v: 99 }, 'AI Upscale');
  assert.equal(branched.entries.length, 3);
  assert.deepEqual(branched.entries[2].state, { v: 99 });

  const txt = createDefaultTextLayer(1, 'HELLO');
  assert.equal(txt.text, 'HELLO');
  assert.equal(txt.visible, true);
  const shp = createDefaultShapeLayer('arrow', 2);
  assert.equal(shp.shape, 'arrow');
  assert.equal(shp.locked, false);
});

test('Photoshop Filter Gallery presets and pixel filters (Mosaic, Emboss, Solarize, Sepia, Cross-Process, Light Leak, Radial & Motion Blur) transform RGBA buffers deterministically', () => {
  assert.equal(PHOTOSHOP_FILTER_GALLERY_PRESETS.length, 8);
  const src = createSyntheticImage(16, 16);
  const neutral = processPhotoRgbaBuffer(src, 16, 16, DEFAULT_PHOTO_DEVELOP_SETTINGS);

  const mosaic = processPhotoRgbaBuffer(
    src,
    16,
    16,
    normalizePhotoDevelopSettings({ pixelateSize: 4 })
  );
  // Pixels inside the same 4x4 block must be identical after mosaic averaging
  assert.equal(mosaic[0], mosaic[4]);
  assert.equal(mosaic[1], mosaic[5]);

  const emboss = processPhotoRgbaBuffer(
    src,
    16,
    16,
    normalizePhotoDevelopSettings({ embossStrength: 80 })
  );
  const solar = processPhotoRgbaBuffer(
    src,
    16,
    16,
    normalizePhotoDevelopSettings({ solarizeAmount: 85 })
  );
  const sepia = processPhotoRgbaBuffer(
    src,
    16,
    16,
    normalizePhotoDevelopSettings({ sepiaWarmth: 85 })
  );
  const cross = processPhotoRgbaBuffer(
    src,
    16,
    16,
    normalizePhotoDevelopSettings({ crossProcess: 80 })
  );
  const leak = processPhotoRgbaBuffer(
    src,
    16,
    16,
    normalizePhotoDevelopSettings({ lightLeakMode: 'warm', lightLeakStrength: 75 })
  );
  const radial = processPhotoRgbaBuffer(
    src,
    16,
    16,
    normalizePhotoDevelopSettings({ radialBlur: 65 })
  );
  const motion = processPhotoRgbaBuffer(
    src,
    16,
    16,
    normalizePhotoDevelopSettings({ motionBlur: 65, motionBlurAngle: 25 })
  );

  const differs = (a: Uint8ClampedArray, b: Uint8ClampedArray) => {
    for (let i = 0; i < a.length; i += 4) {
      if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2]) return true;
    }
    return false;
  };

  assert.equal(differs(neutral, emboss), true);
  assert.equal(differs(neutral, solar), true);
  assert.equal(differs(neutral, sepia), true);
  assert.equal(differs(neutral, cross), true);
  assert.equal(differs(neutral, leak), true);
  assert.equal(differs(neutral, radial), true);
  assert.equal(differs(neutral, motion), true);
  assert.equal(isDefaultPhotoDevelopSettings(normalizePhotoDevelopSettings({ sepiaWarmth: 25 })), false);
});


