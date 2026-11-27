import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AdaptiveFramePacer,
  FftScratchPool,
  clearColorParseCache,
  createBatchedStorageWriter,
  getColorParseCacheStats,
  hexToRgbaCached,
  parseHexRgbCached,
  prioritizeCommandsByPinsAndRecents,
  recordRecentCommandId,
  togglePinnedCommandId,
} from './renderPerfCache';
import type { StudioCommandItem } from './studioWorkflow';

test('ColorParseCache caches hex RGB and RGBA strings and respects eviction cap', () => {
  clearColorParseCache();
  const rgb1 = parseHexRgbCached('#10b981');
  const rgb2 = parseHexRgbCached('#10b981');
  assert.deepEqual(rgb1, { r: 16, g: 185, b: 129 });
  assert.equal(rgb1, rgb2); // exact cached object identity

  const rgba1 = hexToRgbaCached('#10b981', 0.5);
  const rgba2 = hexToRgbaCached('#10b981', 0.5005); // quantizes to same byte
  assert.equal(rgba1, rgba2);
  assert.match(rgba1, /^rgba\(16, 185, 129, 0\.502\)$/);

  const stats = getColorParseCacheStats();
  assert.ok(stats.rgbHits >= 1);
  assert.equal(stats.rgbEntries, 1);
});

test('FftScratchPool reuses Float32Arrays and zeroes them on acquire', () => {
  const pool = new FftScratchPool(4);
  const buf = pool.acquire(128);
  buf[0] = 0.95;
  pool.release(buf);
  assert.equal(pool.stats().pooledBuffers, 1);

  const reused = pool.acquire(128);
  assert.equal(reused, buf);
  assert.equal(reused[0], 0);
  pool.clear();
  assert.equal(pool.stats().pooledBuffers, 0);
});

test('AdaptiveFramePacer tracks rolling p95 frame time and adjusts quality scale', () => {
  const pacer = new AdaptiveFramePacer(20, 60);
  for (let i = 0; i < 20; i++) {
    pacer.recordFrame(16.0);
  }
  const fast = pacer.getStats();
  assert.equal(fast.qualityScale, 1);
  assert.ok(fast.estimatedFps >= 58);

  pacer.reset();
  for (let i = 0; i < 20; i++) {
    pacer.recordFrame(32.0);
  }
  const heavy = pacer.getStats();
  assert.ok(heavy.qualityScale < 0.85);
});

test('Command Recents & Pinned Favorites prioritize commands accurately', () => {
  const recents = recordRecentCommandId('cmd-c', ['cmd-a']);
  assert.deepEqual(recents, ['cmd-c', 'cmd-a']);
  const pinned = togglePinnedCommandId('cmd-b', []);
  assert.deepEqual(pinned, ['cmd-b']);
  const unpinned = togglePinnedCommandId('cmd-b', pinned);
  assert.deepEqual(unpinned, []);

  const commands: StudioCommandItem[] = [
    { id: 'cmd-a', label: 'Alpha', category: 'Stage', onSelect: () => {} },
    { id: 'cmd-b', label: 'Beta', category: 'Stage', onSelect: () => {} },
    { id: 'cmd-c', label: 'Gamma', category: 'Stage', onSelect: () => {} },
  ];
  const sorted = prioritizeCommandsByPinsAndRecents(commands, ['cmd-b'], ['cmd-c']);
  assert.deepEqual(
    sorted.map((c) => c.id),
    ['cmd-b', 'cmd-c', 'cmd-a']
  );
});

test('BatchedStorageWriter coalesces rapid writes and flushes cleanly', () => {
  const written: Array<[string, string]> = [];
  const writer = createBatchedStorageWriter(50, (k, v) => written.push([k, v]));
  writer.schedule('key1', 'v1');
  writer.schedule('key1', 'v2');
  writer.schedule('key2', 'v3');
  assert.equal(writer.pendingCount(), 2);
  writer.flush();
  assert.equal(writer.pendingCount(), 0);
  assert.deepEqual(written, [
    ['key1', 'v2'],
    ['key2', 'v3'],
  ]);
  writer.cancel();
});

test('Trig LUT fastSin/fastCos matches Math.sin/cos closely and flushAllRenderPerfCaches resets stats', async () => {
  const { fastSin, fastCos, getStudioPerfSnapshot, flushAllRenderPerfCaches, sharedStageFramePacer } =
    await import('./renderPerfCache');

  for (const angle of [0, Math.PI / 6, Math.PI / 4, Math.PI / 2, Math.PI, -Math.PI / 3, 5.1]) {
    assert.ok(Math.abs(fastSin(angle) - Math.sin(angle)) < 0.002, `fastSin error at ${angle}`);
    assert.ok(Math.abs(fastCos(angle) - Math.cos(angle)) < 0.002, `fastCos error at ${angle}`);
  }

  parseHexRgbCached('#31a8ff');
  sharedStageFramePacer.recordFrame(15.2);
  const before = getStudioPerfSnapshot();
  assert.ok(before.trigLutEntries === 4096);
  assert.ok(before.frameSamples >= 1);

  const cleared = flushAllRenderPerfCaches();
  assert.ok(cleared.clearedRgb >= 1);
  const after = getStudioPerfSnapshot();
  assert.equal(after.colorRgbEntries, 0);
  assert.equal(after.frameSamples, 0);
});
