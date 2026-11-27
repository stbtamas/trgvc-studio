import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_STUDIO_CONFIG } from './inspectorSections';
import {
  computeEffectiveCanvasDpr,
  computeScratchBufferScale,
  estimateExportVramMb,
  getGpuProfileSpec,
  optimizeConfigForLivePreview,
  releaseCanvasSurface,
  resolvePreviewFrameIntervalMs,
  shouldRecommendSafeMode,
} from './gpuResourceOptimizer';

test('GPU profiles cap DPR and preview long-edge cleanly', () => {
  assert.equal(computeEffectiveCanvasDpr(3, 'performance'), 2);
  assert.equal(computeEffectiveCanvasDpr(3, 'balanced'), 1.5);
  assert.equal(computeEffectiveCanvasDpr(2, 'eco'), 1);
  assert.equal(getGpuProfileSpec('eco').previewMaxLongEdge, 960);
  assert.equal(getGpuProfileSpec('balanced').previewMaxLongEdge, 1280);
  assert.equal(getGpuProfileSpec('performance').previewMaxLongEdge, 1920);
});

test('resolvePreviewFrameIntervalMs suspends rendering when hidden or exporting and throttles when paused', () => {
  assert.equal(
    resolvePreviewFrameIntervalMs({
      profile: 'performance',
      isPlaying: true,
      isDocumentHidden: true,
      isExporting: false,
    }),
    Number.POSITIVE_INFINITY
  );
  assert.equal(
    resolvePreviewFrameIntervalMs({
      profile: 'performance',
      isPlaying: true,
      isDocumentHidden: false,
      isExporting: true,
    }),
    Number.POSITIVE_INFINITY
  );

  const activeBalanced = resolvePreviewFrameIntervalMs({
    profile: 'balanced',
    isPlaying: true,
    isDocumentHidden: false,
    isExporting: false,
  });
  const idleBalanced = resolvePreviewFrameIntervalMs({
    profile: 'balanced',
    isPlaying: false,
    isDocumentHidden: false,
    isExporting: false,
  });
  assert.ok(idleBalanced > activeBalanced * 5);
});

test('optimizeConfigForLivePreview strips heavy bloom/blur in eco profile', () => {
  const heavy = {
    ...DEFAULT_STUDIO_CONFIG,
    glowBloomEnabled: true,
    motionBlurEnabled: true,
    outerGlowIntensity: 1.4,
  };
  const eco = optimizeConfigForLivePreview(heavy, 'eco');
  assert.equal(eco.glowBloomEnabled, false);
  assert.equal(eco.motionBlurEnabled, false);
  assert.equal(eco.outerGlowIntensity, 0);

  const balanced = optimizeConfigForLivePreview(heavy, 'balanced');
  assert.ok(balanced.outerGlowIntensity < heavy.outerGlowIntensity);
});

test('estimateExportVramMb and shouldRecommendSafeMode detect heavy 4K GPU load', () => {
  const normal4k = estimateExportVramMb({
    width: 3840,
    height: 2160,
    workerCount: 4,
    ringBufferSize: 2,
    glowBloomEnabled: true,
    motionBlurEnabled: true,
    chromaticAberrationEnabled: true,
    safeMode: false,
  });
  const safe1080 = estimateExportVramMb({
    width: 1920,
    height: 1080,
    workerCount: 2,
    ringBufferSize: 1,
    glowBloomEnabled: false,
    motionBlurEnabled: false,
    chromaticAberrationEnabled: false,
    safeMode: true,
  });
  assert.ok(normal4k > 650);
  assert.ok(safe1080 < 80);

  const rec = shouldRecommendSafeMode({
    width: 3840,
    height: 2160,
    fps: 60,
    isHardwareGpu: true,
    hardwareConcurrency: 8,
    estimatedVramMb: normal4k,
  });
  assert.equal(rec.recommended, true);
  assert.ok(rec.reason && rec.reason.includes('MB'));

  const noRec = shouldRecommendSafeMode({
    width: 1920,
    height: 1080,
    fps: 30,
    isHardwareGpu: true,
    hardwareConcurrency: 8,
    estimatedVramMb: 120,
  });
  assert.equal(noRec.recommended, false);
});

test('releaseCanvasSurface zeroes dimensions and computeScratchBufferScale scales down for eco/4K', () => {
  const mockSurface = { width: 1920, height: 1080 };
  releaseCanvasSurface(mockSurface);
  assert.equal(mockSurface.width, 0);
  assert.equal(mockSurface.height, 0);

  assert.equal(computeScratchBufferScale(3840, 2160, 'eco'), 0.25);
  assert.equal(computeScratchBufferScale(1920, 1080, 'balanced'), 0.35);
});

test('resolvePreviewFrameIntervalMs suspends rendering when occluded by a full-screen studio modal', () => {
  assert.equal(
    resolvePreviewFrameIntervalMs({
      profile: 'performance',
      isPlaying: true,
      isDocumentHidden: false,
      isExporting: false,
      isOccludedByModal: true,
    }),
    Number.POSITIVE_INFINITY
  );

  const adaptive = optimizeConfigForLivePreview(
    {
      ...DEFAULT_STUDIO_CONFIG,
      outerGlowIntensity: 1.0,
      glowBloomIntensity: 0.8,
      motionBlur: 0.4,
    },
    'balanced',
    0.75
  );
  assert.ok(adaptive.motionBlur < 0.4);
  assert.ok(adaptive.outerGlowIntensity < 0.65);
});
