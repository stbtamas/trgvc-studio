import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_STUDIO_CONFIG } from './inspectorSections';
import {
  applySafeModeToVisualizerConfig,
  getSafeModeWorkerPlan,
  resolveSafeModeDimensions,
  resolveSafeModeResolutionId,
  summarizeSafeModeSavings,
} from './safeModeExport';

test('resolveSafeModeResolutionId caps 4K/2K to 1080p or 720p and never upscales HD', () => {
  assert.equal(
    resolveSafeModeResolutionId('4k', { enabled: false, maxResolution: '1080p' }),
    '4k'
  );
  assert.equal(
    resolveSafeModeResolutionId('4k', { enabled: true, maxResolution: '1080p' }),
    'fhd'
  );
  assert.equal(
    resolveSafeModeResolutionId('2k', { enabled: true, maxResolution: '1080p' }),
    'fhd'
  );
  assert.equal(
    resolveSafeModeResolutionId('hd', { enabled: true, maxResolution: '1080p' }),
    'hd'
  );
  assert.equal(
    resolveSafeModeResolutionId('fhd', { enabled: true, maxResolution: '720p' }),
    'hd'
  );
});

test('resolveSafeModeDimensions reduces 4K 16:9 pixels by 75% at 1080p cap and 89% at 720p cap', () => {
  const res1080 = resolveSafeModeDimensions('16:9', '4k', {
    enabled: true,
    maxResolution: '1080p',
  });
  assert.equal(res1080.dimensions.width, 1920);
  assert.equal(res1080.dimensions.height, 1080);
  assert.equal(res1080.wasResolutionCapped, true);
  assert.equal(res1080.pixelReductionPct, 75);

  const res720 = resolveSafeModeDimensions('9:16', '4k', {
    enabled: true,
    maxResolution: '720p',
  });
  assert.equal(res720.dimensions.width, 720);
  assert.equal(res720.dimensions.height, 1280);
  assert.equal(res720.pixelReductionPct, 89);
});

test('applySafeModeToVisualizerConfig strips heavy bloom, motion blur, chromatic, and cinema shaders', () => {
  const heavyConfig = {
    ...DEFAULT_STUDIO_CONFIG,
    exportResolution: '4k' as const,
    glowBloomEnabled: true,
    glowBloomIntensity: 1.2,
    motionBlurEnabled: true,
    motionBlur: 0.7,
    chromaticAberrationEnabled: true,
    beatPulseOverlayEnabled: true,
    outerGlowIntensity: 1.5,
    strobeEnabled: true,
    backgroundImage: { ...DEFAULT_STUDIO_CONFIG.backgroundImage, blurPx: 14 },
    cinemaFx: {
      ...DEFAULT_STUDIO_CONFIG.cinemaFx!,
      vignette: 0.6,
      filmGrain: 0.4,
      scanlines: 0.3,
      ambientParticles: 0.8,
      mirrorMode: 'quad' as const,
    },
  };

  const result = applySafeModeToVisualizerConfig(heavyConfig, {
    enabled: true,
    maxResolution: '1080p',
  });

  assert.equal(result.config.exportResolution, 'fhd');
  assert.equal(result.config.glowBloomEnabled, false);
  assert.equal(result.config.motionBlurEnabled, false);
  assert.equal(result.config.chromaticAberrationEnabled, false);
  assert.equal(result.config.beatPulseOverlayEnabled, false);
  assert.equal(result.config.outerGlowIntensity, 0);
  assert.equal(result.config.backgroundImage.blurPx, 0);
  assert.equal(result.config.cinemaFx?.filmGrain, 0);
  assert.equal(result.config.cinemaFx?.mirrorMode, 'off');
  assert.ok(result.disabledEffects.length >= 6);
});

test('getSafeModeWorkerPlan constrains workers & ring buffers for low-VRAM stability', () => {
  const plan1080 = getSafeModeWorkerPlan(4, 60, { enabled: true, maxResolution: '1080p' });
  assert.equal(plan1080.maxWorkers, 2);
  assert.equal(plan1080.ringBufferSize, 1);

  const plan720 = getSafeModeWorkerPlan(4, 60, { enabled: true, maxResolution: '720p' });
  assert.equal(plan720.maxWorkers, 1);
  assert.equal(plan720.ringBufferSize, 1);
});

test('summarizeSafeModeSavings reports substantial VRAM reduction on 4K projects', () => {
  const summary = summarizeSafeModeSavings(
    {
      ...DEFAULT_STUDIO_CONFIG,
      exportResolution: '4k',
      glowBloomEnabled: true,
      motionBlurEnabled: true,
    },
    { enabled: true, maxResolution: '1080p' },
    4
  );

  assert.equal(summary.originalDimsLabel, '3840×2160');
  assert.equal(summary.effectiveDimsLabel, '1920×1080');
  assert.ok(summary.estimatedVramAfterMb < summary.estimatedVramBeforeMb);
  assert.ok(summary.vramSavingsPct >= 80);
});
