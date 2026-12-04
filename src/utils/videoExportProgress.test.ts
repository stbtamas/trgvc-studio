import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeVideoExportEtaSec,
  estimatePreExportVideoRender,
  formatBitrateKbps,
  formatEtaRemaining,
  parseFfmpegProgressChunk,
} from './videoExportProgress';

test('parseFfmpegProgressChunk parses complete and split FFmpeg -progress pipe:1 blocks accurately', () => {
  const part1 = [
    'frame=420',
    'fps=142.50',
    'bitrate=48250.4kbits/s',
    'total_size=42100000',
    'out_time_us=7000000',
    'speed=2.38x',
    'progress=continue',
    'frame=480',
    'fps=148.',
  ].join('\n');

  const res1 = parseFfmpegProgressChunk(part1);
  assert.equal(res1.samples.length, 1);
  assert.equal(res1.samples[0].frame, 420);
  assert.equal(res1.samples[0].fps, 142.5);
  assert.equal(res1.samples[0].bitrateKbps, 48250.4);
  assert.equal(res1.samples[0].totalSizeBytes, 42100000);
  assert.equal(res1.samples[0].outTimeSec, 7);
  assert.equal(res1.samples[0].speedX, 2.38);
  assert.equal(res1.samples[0].isEnd, false);
  assert.equal(res1.carry, 'fps=148.');

  const part2 = [
    '25',
    'bitrate=50.1Mbits/s',
    'total_size=51200000',
    'out_time=00:00:08.500000',
    'speed=2.45x',
    'progress=end',
    '',
  ].join('\n');

  const res2 = parseFfmpegProgressChunk(part2, res1.carry);
  assert.equal(res2.samples.length, 1);
  assert.equal(res2.samples[0].fps, 148.25);
  assert.equal(res2.samples[0].bitrateKbps, 50100);
  assert.equal(res2.samples[0].outTimeSec, 8.5);
  assert.equal(res2.samples[0].speedX, 2.45);
  assert.equal(res2.samples[0].isEnd, true);
});

test('computeVideoExportEtaSec blends FFmpeg speedX and wall-clock ratio smoothly without jitter', () => {
  const eta1 = computeVideoExportEtaSec({
    progressRatio: 0.25,
    elapsedSec: 10,
    totalDurationSec: 120,
    encodedDurationSec: 30,
    speedX: 3.0,
  });
  assert.ok(eta1 !== null && Math.abs(eta1 - 30) < 0.5, `Expected ~30s ETA, got ${eta1}`);

  // Smoothing dampens sudden speed spikes so countdown stays calm
  const etaSmoothed = computeVideoExportEtaSec({
    progressRatio: 0.3,
    elapsedSec: 11,
    totalDurationSec: 120,
    encodedDurationSec: 36,
    speedX: 12.0,
    previousEtaSec: eta1,
  });
  assert.ok(
    etaSmoothed !== null && etaSmoothed > 18 && etaSmoothed < 30,
    `Expected smoothed ETA between 18 and 30s, got ${etaSmoothed}`
  );

  // Near completion clamps cleanly to 0
  const etaDone = computeVideoExportEtaSec({
    progressRatio: 1,
    elapsedSec: 40,
    totalDurationSec: 120,
    encodedDurationSec: 120,
    speedX: 3.0,
    previousEtaSec: 1.2,
  });
  assert.equal(etaDone, 0);
});

test('formatEtaRemaining and formatBitrateKbps produce clean tabular labels', () => {
  assert.equal(formatEtaRemaining(null), 'Calculating…');
  assert.equal(formatEtaRemaining(0.4), '< 1s left');
  assert.equal(formatEtaRemaining(18.2), '19s left');
  assert.equal(formatEtaRemaining(84), '1m 24s left');
  assert.equal(formatEtaRemaining(3725), '1h 02m left');
  assert.equal(formatBitrateKbps(null), '—');
  assert.equal(formatBitrateKbps(48500), '48.5 Mbps');
  assert.equal(formatBitrateKbps(768), '768 kbps');
});

test('estimatePreExportVideoRender scales accurately across GPU Max Turbo, Balanced, and CPU', () => {
  const gpuMax = estimatePreExportVideoRender({
    durationSec: 60,
    width: 3840,
    height: 2160,
    fps: 60,
    bitrateMbps: 50,
    backend: 'nvenc',
    gpuUtilizationMode: 'max-gpu',
    clipCount: 1,
    hasTransitions: false,
  });
  const cpuSlow = estimatePreExportVideoRender({
    durationSec: 60,
    width: 3840,
    height: 2160,
    fps: 60,
    bitrateMbps: 50,
    backend: 'cpu',
    gpuUtilizationMode: 'balanced',
    clipCount: 2,
    hasTransitions: true,
  });

  assert.equal(gpuMax.estimatedTotalFrames, 3600);
  assert.ok(gpuMax.estimatedRenderSec < cpuSlow.estimatedRenderSec);
  assert.ok(gpuMax.estimatedOutputBytes > 350_000_000);
});
