import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeExportPreflight,
  getRecommendedBitrateMbps,
  sanitizeExportBaseName,
  SMART_VIDEO_DELIVERY_PRESETS,
  solveBitrateForTargetSize,
  STILL_DELIVERY_PRESETS,
} from './exportOptimizer';

test('SMART_VIDEO_DELIVERY_PRESETS and STILL_DELIVERY_PRESETS have unique IDs and valid settings', () => {
  assert.ok(SMART_VIDEO_DELIVERY_PRESETS.length >= 8);
  const videoIds = new Set(SMART_VIDEO_DELIVERY_PRESETS.map((p) => p.id));
  assert.equal(videoIds.size, SMART_VIDEO_DELIVERY_PRESETS.length);

  for (const preset of SMART_VIDEO_DELIVERY_PRESETS) {
    assert.ok(preset.bitrateMbps >= 4 && preset.bitrateMbps <= 120);
    assert.ok([24, 30, 60].includes(preset.fps));
    assert.ok(['hd', 'fhd', '2k', '4k'].includes(preset.resolutionId));
  }

  assert.ok(STILL_DELIVERY_PRESETS.length >= 5);
  const stillIds = new Set(STILL_DELIVERY_PRESETS.map((p) => p.id));
  assert.equal(stillIds.size, STILL_DELIVERY_PRESETS.length);
});

test('solveBitrateForTargetSize calculates bitrate and resolution within file cap', () => {
  // 10 MB for a 30s clip should stay cleanly under 10 MB and recommend HD
  const discord10 = solveBitrateForTargetSize({
    targetMb: 10,
    durationSec: 30,
    fps: 30,
  });
  assert.ok(discord10.estimatedFinalMb <= 10.2);
  assert.equal(discord10.recommendedResolution, 'hd');
  assert.equal(discord10.tightBudget, true);

  // 100 MB for a 20s clip has plenty of headroom for 4K 60fps
  const highBudget = solveBitrateForTargetSize({
    targetMb: 100,
    durationSec: 20,
    fps: 60,
  });
  assert.equal(highBudget.recommendedResolution, '4k');
  assert.equal(highBudget.recommendedFps, 60);
  assert.equal(highBudget.tightBudget, false);
});

test('sanitizeExportBaseName strips unsafe path characters and extensions cleanly', () => {
  assert.equal(sanitizeExportBaseName('My Track: Final/Cut?.mp4'), 'My-Track-Final-Cut');
  assert.equal(sanitizeExportBaseName('   ...   ', 'fallback-clip'), 'fallback-clip');
  assert.equal(sanitizeExportBaseName('Summer_Vlog 2026'), 'Summer_Vlog-2026');
});

test('analyzeExportPreflight detects GPU off, guard throttling, oversized bitrate, and upscaling', () => {
  const report = analyzeExportPreflight({
    sourceWidth: 1280,
    sourceHeight: 720,
    targetWidth: 3840,
    targetHeight: 2160,
    fps: 30,
    bitrateMbps: 96,
    isCpuOnlyFormat: false,
    gpuAccelerationEnabled: false,
    gpuAvailable: true,
    gpuUtilizationMode: 'max-gpu',
    guardSensitivity: 'aggressive',
    clipDurationSec: 45,
  });

  assert.equal(report.status, 'warn');
  assert.equal(report.canAutoOptimize, true);
  assert.equal(report.patch.gpuAccelerationEnabled, true);
  assert.equal(report.patch.guardSensitivity, 'standard');
  assert.equal(report.patch.resolutionId, 'hd');
  assert.equal(report.patch.bitrateMbps, getRecommendedBitrateMbps(3840, 2160, 30));
  assert.ok(report.issues.length >= 3);
});

test('analyzeExportPreflight reports optimal when pipeline is well-balanced', () => {
  const report = analyzeExportPreflight({
    sourceWidth: 1920,
    sourceHeight: 1080,
    targetWidth: 1920,
    targetHeight: 1080,
    fps: 30,
    bitrateMbps: 16,
    isCpuOnlyFormat: false,
    gpuAccelerationEnabled: true,
    gpuAvailable: true,
    gpuUtilizationMode: 'max-gpu',
    guardSensitivity: 'standard',
    clipDurationSec: 60,
  });

  assert.equal(report.status, 'optimal');
  assert.equal(report.canAutoOptimize, false);
  assert.equal(report.issues.length, 0);
});
