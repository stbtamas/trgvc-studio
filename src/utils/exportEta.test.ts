import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeLiveExportProgress,
  estimateExportTiming,
  formatElapsedClock,
  formatEtaDuration,
  formatEtaRemaining,
  formatMinutesHoursDuration,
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

test('estimateExportTiming differentiates audio-only, video-only, and video formats cleanly', () => {
  const audioOnly = estimateExportTiming({
    totalFrames: 0,
    width: 1920,
    height: 1080,
    gpuAccelerated: true,
    streamMode: 'audio-only',
    audioFormat: 'wav',
    clipDurationSec: 240,
  });
  assert.equal(audioOnly.estimatedRenderSec, 0);
  assert.ok(audioOnly.estimatedTotalSec > 0 && audioOnly.estimatedTotalSec < 15);

  const vp9 = estimateExportTiming({
    totalFrames: 1800,
    width: 1920,
    height: 1080,
    gpuAccelerated: true,
    streamMode: 'both',
    videoFormat: 'webm-vp9',
  });
  const h264 = estimateExportTiming({
    totalFrames: 1800,
    width: 1920,
    height: 1080,
    gpuAccelerated: true,
    streamMode: 'both',
    videoFormat: 'mp4-h264',
    hasWebCodecs: true,
    hasServerGpu: true,
  });
  assert.ok(vp9.estimatedTotalSec > h264.estimatedTotalSec);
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

test('formatEtaDuration, formatMinutesHoursDuration, and formatElapsedClock format seconds, minutes, and hours cleanly', () => {
  assert.equal(formatEtaDuration(0), '< 1s');
  assert.equal(formatEtaDuration(14.2), '~15s');
  assert.equal(formatEtaDuration(125), '~2m 5s');
  assert.equal(formatEtaDuration(4320), '~1h 12m');
  assert.equal(formatEtaRemaining(0.2), '< 1s left');
  assert.equal(formatEtaRemaining(18), '~18s left');

  assert.equal(formatMinutesHoursDuration(45), '45 sec');
  assert.equal(formatMinutesHoursDuration(252), '4 min 12 sec');
  assert.equal(formatMinutesHoursDuration(4500), '1 hr 15 min');

  assert.equal(formatElapsedClock(42), '00:42');
  assert.equal(formatElapsedClock(4325), '01:12:05');
});
