import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeLiveExportProgress,
  estimateExportTiming,
  formatEtaDuration,
  formatEtaRemaining,
} from './exportEta';

test('estimateExportTiming uses GPU acceleration toggle as primary driver and scales with resolution', () => {
  const gpuFast = estimateExportTiming({
    totalFrames: 900,
    width: 1920,
    height: 1080,
    gpuAccelerated: true,
    hasWebCodecs: true,
    hasServerGpu: true,
  });

  const cpuSlow = estimateExportTiming({
    totalFrames: 900,
    width: 1920,
    height: 1080,
    gpuAccelerated: false,
    hasWebCodecs: true,
    hasServerGpu: true,
  });

  assert.ok(
    gpuFast.estimatedTotalSec < cpuSlow.estimatedTotalSec * 0.4,
    `Expected GPU estimate (${gpuFast.estimatedTotalSec}s) << CPU estimate (${cpuSlow.estimatedTotalSec}s)`
  );
  assert.ok(gpuFast.renderWeight > cpuSlow.renderWeight);
  assert.equal(Math.round((gpuFast.renderWeight + gpuFast.encodeWeight) * 100), 100);
  assert.equal(Math.round((cpuSlow.renderWeight + cpuSlow.encodeWeight) * 100), 100);

  const fourK = estimateExportTiming({
    totalFrames: 900,
    width: 3840,
    height: 2160,
    gpuAccelerated: true,
    hasWebCodecs: true,
  });
  assert.ok(fourK.estimatedTotalSec > gpuFast.estimatedTotalSec);
});

test('computeLiveExportProgress tracks rendering ETA using observed speed and encoding phase cleanly', () => {
  const estimate = estimateExportTiming({
    totalFrames: 600,
    width: 1920,
    height: 1080,
    gpuAccelerated: true,
    hasWebCodecs: false,
    hasServerGpu: true,
  });

  const idle = computeLiveExportProgress({
    status: 'idle',
    currentFrame: 0,
    totalFrames: 600,
    elapsedRenderSec: 0,
    elapsedEncodeSec: 0,
    estimate,
  });
  assert.equal(idle.progressPct, 0);
  assert.equal(idle.remainingSec, estimate.estimatedTotalSec);

  const midRender = computeLiveExportProgress({
    status: 'rendering',
    currentFrame: 300,
    totalFrames: 600,
    elapsedRenderSec: 6.0,
    elapsedEncodeSec: 0,
    estimate,
  });
  assert.ok(midRender.progressPct > 0 && midRender.progressPct < 100);
  assert.ok(midRender.remainingSec > estimate.estimatedEncodeSec);
  assert.ok(midRender.etaLabel.includes('left'));

  const midEncode = computeLiveExportProgress({
    status: 'encoding',
    currentFrame: 600,
    totalFrames: 600,
    elapsedRenderSec: 12.0,
    elapsedEncodeSec: estimate.estimatedEncodeSec * 0.5,
    estimate,
  });
  assert.ok(midEncode.progressPct > midRender.progressPct);
  assert.ok(midEncode.progressPct <= 99);
  assert.ok(midEncode.remainingSec < estimate.estimatedEncodeSec);

  const overEncode = computeLiveExportProgress({
    status: 'encoding',
    currentFrame: 600,
    totalFrames: 600,
    elapsedRenderSec: 12.0,
    elapsedEncodeSec: estimate.estimatedEncodeSec * 2,
    estimate,
  });
  assert.equal(overEncode.etaLabel, 'Finalizing .mp4...');
  assert.ok(overEncode.progressPct <= 99);

  const done = computeLiveExportProgress({
    status: 'done',
    currentFrame: 600,
    totalFrames: 600,
    elapsedRenderSec: 12.0,
    elapsedEncodeSec: 4.0,
    estimate,
  });
  assert.equal(done.progressPct, 100);
  assert.equal(done.remainingSec, 0);
});

test('formatEtaDuration and formatEtaRemaining format seconds and minutes cleanly', () => {
  assert.equal(formatEtaDuration(0), '< 1s');
  assert.equal(formatEtaDuration(14.2), '~15s');
  assert.equal(formatEtaDuration(125), '~2m 5s');
  assert.equal(formatEtaRemaining(0.2), '< 1s left');
  assert.equal(formatEtaRemaining(18), '~18s left');
});
