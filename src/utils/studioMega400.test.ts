import assert from 'node:assert/strict';
import test from 'node:test';
import { PALETTE_PRESETS } from '../constants/presets';
import { DEFAULT_STUDIO_CONFIG } from './inspectorSections';
import {
  computeAutoOptimizationPlan,
  executeMega400Feature,
  filterMega400Features,
  MEGA_400_CATEGORIES,
  MEGA_400_FEATURES,
  type Mega400ExecutionContext,
} from './studioMega400';

function makeContext(): Mega400ExecutionContext {
  return {
    config: { ...DEFAULT_STUDIO_CONFIG },
    activePalette: PALETTE_PRESETS[0],
    cues: [
      { id: 'c1', startTime: 0.4, endTime: 3.8, text: 'Static clears across the midnight dial' },
      { id: 'c2', startTime: 4.0, endTime: 7.8, text: 'Every kickdrum shakes the studio glass' },
      { id: 'c3', startTime: 8.0, endTime: 11.8, text: 'Hold the frequency until the morning breaks' },
    ],
    markers: [
      { id: 'm1', timeSec: 0, label: 'Intro' },
      { id: 'm2', timeSec: 8, label: 'Drop' },
    ],
    durationSec: 48,
    currentTime: 6.5,
    effectiveBpm: 124,
    hardwareConcurrency: 8,
    deviceMemoryGb: 8,
    p95FrameMs: 18,
  };
}

test('MEGA_400_FEATURES exposes exactly 400 unique, numbered features across 8 categories of 50 each', () => {
  assert.equal(MEGA_400_FEATURES.length, 400);
  assert.equal(MEGA_400_CATEGORIES.length, 8);

  const ids = new Set<string>();
  const titles = new Set<string>();
  const perCategory = new Map<string, number>();

  MEGA_400_FEATURES.forEach((feat, idx) => {
    assert.equal(feat.number, idx + 1);
    assert.ok(feat.id.length > 0);
    assert.ok(feat.title.length > 0);
    assert.ok(feat.description.length > 0);
    assert.ok(!ids.has(feat.id), `Duplicate feature id: ${feat.id}`);
    assert.ok(!titles.has(feat.title), `Duplicate feature title: ${feat.title}`);
    ids.add(feat.id);
    titles.add(feat.title);
    perCategory.set(feat.category, (perCategory.get(feat.category) ?? 0) + 1);
  });

  for (const cat of MEGA_400_CATEGORIES) {
    assert.equal(cat.count, 50);
    assert.equal(perCategory.get(cat.id), 50, `Expected 50 features in ${cat.id}`);
  }
});

test('Every single one of the 400 features executes cleanly and produces a real studio mutation or action', () => {
  const ctx = makeContext();

  for (const feat of MEGA_400_FEATURES) {
    const res = executeMega400Feature(feat.id, ctx);
    assert.ok(res, `Feature ${feat.id} returned null`);
    assert.equal(res.feature.id, feat.id);
    assert.ok(res.summary.length > 5, `Feature ${feat.id} missing summary`);

    const hasEffect = Boolean(
      res.configPatch ||
        res.nextCues ||
        res.nextMarkers ||
        typeof res.seekSec === 'number' ||
        res.flushCaches ||
        res.releaseBuffers ||
        res.downloadFile ||
        res.copyText
    );
    assert.equal(hasEffect, true, `Feature ${feat.id} (${feat.title}) produced no executable effect`);
  }

  assert.equal(executeMega400Feature('non-existent-id', ctx), null);
});

test('filterMega400Features filters accurately by category, keyword, tag, and feature number', () => {
  assert.equal(filterMega400Features('all', '').length, 400);
  assert.equal(filterMega400Features('audio-dsp', '').length, 50);
  assert.equal(filterMega400Features('perf-optimization', '').length, 50);

  const kodak = filterMega400Features('all', 'Kodak');
  assert.ok(kodak.length >= 1);
  assert.ok(kodak.some((f) => f.title.includes('Kodak')));

  const byNum = filterMega400Features('all', '400');
  assert.ok(byNum.some((f) => f.number === 400));

  const vram = filterMega400Features('perf-optimization', 'VRAM');
  assert.ok(vram.length >= 3);
});

test('computeAutoOptimizationPlan adapts GPU profile & VRAM budget to hardware constraints', () => {
  const lowEndCtx: Mega400ExecutionContext = {
    ...makeContext(),
    config: {
      ...DEFAULT_STUDIO_CONFIG,
      exportResolution: '4k',
      glowBloomEnabled: true,
      motionBlurEnabled: true,
      chromaticAberrationEnabled: true,
      exportSafeMode: false,
    },
    hardwareConcurrency: 4,
    deviceMemoryGb: 4,
    p95FrameMs: 42,
  };

  const lowPlan = computeAutoOptimizationPlan(lowEndCtx);
  assert.equal(lowPlan.recommendedProfile, 'eco');
  assert.equal(lowPlan.configPatch.exportSafeMode, true);
  assert.ok(lowPlan.estimatedVramAfterMb < lowPlan.estimatedVramBeforeMb);

  const workstationPlan = computeAutoOptimizationPlan({
    ...makeContext(),
    hardwareConcurrency: 16,
    deviceMemoryGb: 32,
    p95FrameMs: 12,
  });
  assert.equal(workstationPlan.recommendedProfile, 'performance');
});
