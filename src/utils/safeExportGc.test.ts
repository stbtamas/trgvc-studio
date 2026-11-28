import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getColorParseCacheStats,
  getOffscreenTextureRegistryStats,
  hexToRgbaCached,
  registerOffscreenTexture,
  sharedFftScratchPool,
} from './renderPerfCache';
import { prepareSafeExportGpuMemory, runSafeExportMemoryPurge } from './safeExportGc';

test('prepareSafeExportGpuMemory zeroes registered render-perf-cache textures, extra surfaces, ImageBitmaps, and caches', async () => {
  let clearedCount = 0;
  const makeStubCanvas = (w: number, h: number) => ({
    width: w,
    height: h,
    getContext: () => ({
      clearRect: () => {
        clearedCount += 1;
      },
    }),
  });

  const tex1 = makeStubCanvas(1920, 1080);
  const tex2 = makeStubCanvas(3840, 2160);
  const extraPreview = makeStubCanvas(1280, 720);

  registerOffscreenTexture(tex1, 'bloom-extract');
  registerOffscreenTexture(tex2, 'motion-blur-history');

  hexToRgbaCached('#00d8ff', 0.5);
  hexToRgbaCached('#ff4d9e', 0.8);
  const buf = sharedFftScratchPool.acquire(64);
  sharedFftScratchPool.release(buf);

  let closedBitmaps = 0;
  let stageReleased = false;

  const beforeTextures = getOffscreenTextureRegistryStats();
  assert.equal(beforeTextures.textureCount, 2);
  assert.ok(beforeTextures.estimatedVramMb > 35);

  const report = await prepareSafeExportGpuMemory({
    extraSurfaces: [extraPreview],
    imageBitmaps: [{ close: () => { closedBitmaps += 1; } }],
    yieldTicks: 0,
    onReleaseLiveStage: () => {
      stageReleased = true;
    },
  });

  assert.equal(stageReleased, true);
  assert.equal(closedBitmaps, 1);
  assert.equal(tex1.width, 0);
  assert.equal(tex1.height, 0);
  assert.equal(tex2.width, 0);
  assert.equal(tex2.height, 0);
  assert.equal(extraPreview.width, 0);
  assert.equal(extraPreview.height, 0);
  assert.equal(clearedCount, 3);

  assert.equal(report.releasedTextures, 3);
  assert.equal(report.releasedExtraSurfaces, 1);
  assert.equal(report.releasedImageBitmaps, 1);
  assert.ok(report.clearedColorEntries >= 4);
  assert.equal(report.clearedFftBuffers, 1);
  assert.ok(report.estimatedReclaimedVramMb > 40);
  assert.match(report.summary, /Safe Export GC purged 3 offscreen textures/);

  assert.equal(getOffscreenTextureRegistryStats().textureCount, 0);
  assert.equal(getColorParseCacheStats().rgbEntries, 0);
  assert.equal(sharedFftScratchPool.stats().pooledBuffers, 0);
});

test('runSafeExportMemoryPurge alias handles read-only surfaces and empty state safely', async () => {
  let setAttempts = 0;
  const pickySurface = {
    _w: 640,
    _h: 360,
    get width() {
      return this._w;
    },
    set width(v: number) {
      setAttempts += 1;
      if (v === 0) throw new Error('0 disallowed');
      this._w = v;
    },
    get height() {
      return this._h;
    },
    set height(v: number) {
      if (v === 0) throw new Error('0 disallowed');
      this._h = v;
    },
  };

  registerOffscreenTexture(pickySurface, 'picky-stub');
  const report = await runSafeExportMemoryPurge({ yieldTicks: 0 });
  assert.equal(report.releasedTextures, 1);
  assert.equal(pickySurface.width, 1);
  assert.equal(pickySurface.height, 1);
  assert.ok(setAttempts >= 2);
});
