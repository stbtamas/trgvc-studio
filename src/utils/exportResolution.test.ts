import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_EXPORT_RESOLUTION,
  EXPORT_CBR_BITRATES_BPS,
  EXPORT_RESOLUTIONS,
  formatBitrateMbps,
  getResolutionDimensions,
  normalizeExportResolution,
  resolveCbrTargetBitrateBps,
} from './exportResolution';

test('EXPORT_RESOLUTIONS exposes HD, Full HD, 2K, and 4K presets in order', () => {
  assert.deepEqual(
    EXPORT_RESOLUTIONS.map((r) => r.label),
    ['HD', 'Full HD', '2K', '4K']
  );
});

test('getResolutionDimensions computes exact horizontal, vertical, and square dimensions and CBR bitrates across all 4 tiers', () => {
  assert.deepEqual(getResolutionDimensions('16:9', 'hd'), {
    width: 1280,
    height: 720,
    totalPixels: 921_600,
    megapixelsLabel: '~0.9 MP',
    label: 'HD',
    qualityTag: '720p',
    videoBitsPerSecond: 15_000_000,
  });
  assert.deepEqual(getResolutionDimensions('16:9', 'fhd'), {
    width: 1920,
    height: 1080,
    totalPixels: 2_073_600,
    megapixelsLabel: '~2.1 MP',
    label: 'Full HD',
    qualityTag: '1080p / FHD',
    videoBitsPerSecond: 30_000_000,
  });
  assert.deepEqual(getResolutionDimensions('16:9', '2k'), {
    width: 2560,
    height: 1440,
    totalPixels: 3_686_400,
    megapixelsLabel: '~3.7 MP',
    label: '2K',
    qualityTag: '1440p / QHD',
    videoBitsPerSecond: 40_000_000,
  });
  assert.deepEqual(getResolutionDimensions('16:9', '4k'), {
    width: 3840,
    height: 2160,
    totalPixels: 8_294_400,
    megapixelsLabel: '~8.3 MP',
    label: '4K',
    qualityTag: '2160p / UHD',
    videoBitsPerSecond: 50_000_000,
  });

  // 9:16 vertical orientation preserves exact pixel counts AND identical CBR target bitrates
  const verticalHd = getResolutionDimensions('9:16', 'hd');
  assert.equal(verticalHd.width, 720);
  assert.equal(verticalHd.height, 1280);
  assert.equal(verticalHd.totalPixels, 921_600);
  assert.equal(verticalHd.videoBitsPerSecond, EXPORT_CBR_BITRATES_BPS.hd);

  const verticalFhd = getResolutionDimensions('9:16', 'fhd');
  assert.equal(verticalFhd.width, 1080);
  assert.equal(verticalFhd.height, 1920);
  assert.equal(verticalFhd.totalPixels, 2_073_600);
  assert.equal(verticalFhd.videoBitsPerSecond, 30_000_000);

  const vertical2k = getResolutionDimensions('9:16', '2k');
  assert.equal(vertical2k.width, 1440);
  assert.equal(vertical2k.height, 2560);
  assert.equal(vertical2k.totalPixels, 3_686_400);
  assert.equal(vertical2k.videoBitsPerSecond, 40_000_000);

  const vertical4k = getResolutionDimensions('9:16', '4k');
  assert.equal(vertical4k.width, 2160);
  assert.equal(vertical4k.height, 3840);
  assert.equal(vertical4k.totalPixels, 8_294_400);
  assert.equal(vertical4k.videoBitsPerSecond, 50_000_000);

  // 1:1 square orientation
  const square2k = getResolutionDimensions('1:1', '2k');
  assert.equal(square2k.width, 1440);
  assert.equal(square2k.height, 1440);
  assert.equal(square2k.totalPixels, 2_073_600);
  assert.equal(square2k.videoBitsPerSecond, 40_000_000);
});

test('resolveCbrTargetBitrateBps returns identical 30M/40M/50M CBR targets for landscape, vertical, and square resolutions', () => {
  assert.equal(resolveCbrTargetBitrateBps(1280, 720), 15_000_000);
  assert.equal(resolveCbrTargetBitrateBps(720, 1280), 15_000_000);
  assert.equal(resolveCbrTargetBitrateBps(1920, 1080), 30_000_000);
  assert.equal(resolveCbrTargetBitrateBps(1080, 1920), 30_000_000);
  assert.equal(resolveCbrTargetBitrateBps(1080, 1080), 30_000_000);
  assert.equal(resolveCbrTargetBitrateBps(2560, 1440), 40_000_000);
  assert.equal(resolveCbrTargetBitrateBps(1440, 2560), 40_000_000);
  assert.equal(resolveCbrTargetBitrateBps(1440, 1440), 40_000_000);
  assert.equal(resolveCbrTargetBitrateBps(3840, 2160), 50_000_000);
  assert.equal(resolveCbrTargetBitrateBps(2160, 3840), 50_000_000);
  assert.equal(resolveCbrTargetBitrateBps(2160, 2160), 50_000_000);

  assert.equal(formatBitrateMbps(30_000_000), '30 Mbps');
  assert.equal(formatBitrateMbps(40_000_000), '40 Mbps');
  assert.equal(formatBitrateMbps(50_000_000), '50 Mbps');
});

test('normalizeExportResolution falls back cleanly for invalid or legacy values', () => {
  assert.equal(normalizeExportResolution('4k'), '4k');
  assert.equal(normalizeExportResolution('hd'), 'hd');
  assert.equal(normalizeExportResolution('unknown'), DEFAULT_EXPORT_RESOLUTION);
  assert.equal(normalizeExportResolution(undefined), DEFAULT_EXPORT_RESOLUTION);
});
