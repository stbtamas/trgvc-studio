import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeLosslessExportBudget,
  evaluateHeapPressure,
  paceExportMemoryBetweenChunks,
} from './exportResourceGuard';

test('evaluateHeapPressure classifies normal, elevated, and critical JS heap utilization', () => {
  assert.equal(evaluateHeapPressure(null, null), 'normal');
  assert.equal(evaluateHeapPressure(400, 2048), 'normal');
  assert.equal(evaluateHeapPressure(1400, 2048), 'elevated');
  assert.equal(evaluateHeapPressure(1700, 2048), 'critical');
});

test('computeLosslessExportBudget never caps or mutates 4K, 2K, or 1080p dimensions or fps', () => {
  const budget4k = computeLosslessExportBudget({
    width: 3840,
    height: 2160,
    fps: 60,
    workerMode: 'mjpeg',
    pacingMode: 'low-ram',
    deviceMemoryGb: 2,
    cpuCores: 2,
    usedHeapMb: 1900,
    heapLimitMb: 2048,
    isHardwareGpu: false,
  });

  // 100% exact requested resolution & FPS preserved even under critical low-RAM conditions
  assert.equal(budget4k.width, 3840);
  assert.equal(budget4k.height, 2160);
  assert.equal(budget4k.fps, 60);
  // Strictly bounded concurrency & streaming burst to prevent OOM
  assert.equal(budget4k.maxWorkers, 1);
  assert.equal(budget4k.ringBufferSize, 1);
  assert.equal(budget4k.chunkFrameCount, 4);
  assert.equal(budget4k.maxInFlightChunks, 0);
  assert.equal(budget4k.heapPressureLevel, 'critical');
  assert.ok(budget4k.yieldPauseMs >= 30);
});

test('computeLosslessExportBudget scales workers safely for 4K vs 1080p based on RAM and GPU', () => {
  const laptop4k = computeLosslessExportBudget({
    width: 3840,
    height: 2160,
    fps: 60,
    workerMode: 'mjpeg',
    pacingMode: 'auto',
    deviceMemoryGb: 8,
    cpuCores: 8,
    isHardwareGpu: true,
  });
  assert.equal(laptop4k.maxWorkers, 1);
  assert.equal(laptop4k.chunkFrameCount, 6);

  const workstation4k = computeLosslessExportBudget({
    width: 3840,
    height: 2160,
    fps: 60,
    workerMode: 'webcodecs',
    pacingMode: 'auto',
    deviceMemoryGb: 16,
    cpuCores: 12,
    isHardwareGpu: true,
  });
  assert.equal(workstation4k.maxWorkers, 2);
  assert.equal(workstation4k.chunkFrameCount, 12);

  const desktop1080p = computeLosslessExportBudget({
    width: 1920,
    height: 1080,
    fps: 60,
    workerMode: 'webcodecs',
    pacingMode: 'auto',
    deviceMemoryGb: 16,
    cpuCores: 12,
    isHardwareGpu: true,
  });
  assert.equal(desktop1080p.maxWorkers, 3);
  assert.equal(desktop1080p.chunkFrameCount, 24);
  assert.ok(desktop1080p.estimatedPeakBufferMb < 350);
});

test('low-ram pacing mode strictly enforces 1 sequential worker with smaller bursts and lower peak buffer', () => {
  const auto2k = computeLosslessExportBudget({
    width: 2560,
    height: 1440,
    fps: 60,
    workerMode: 'mjpeg',
    pacingMode: 'auto',
    deviceMemoryGb: 16,
    cpuCores: 8,
    isHardwareGpu: true,
  });
  const lowRam2k = computeLosslessExportBudget({
    width: 2560,
    height: 1440,
    fps: 60,
    workerMode: 'mjpeg',
    pacingMode: 'low-ram',
    deviceMemoryGb: 16,
    cpuCores: 8,
    isHardwareGpu: true,
  });

  assert.equal(auto2k.width, lowRam2k.width);
  assert.equal(auto2k.height, lowRam2k.height);
  assert.equal(lowRam2k.maxWorkers, 1);
  assert.equal(lowRam2k.maxInFlightChunks, 0);
  assert.ok(lowRam2k.chunkFrameCount < auto2k.chunkFrameCount);
  assert.ok(lowRam2k.estimatedPeakBufferMb < auto2k.estimatedPeakBufferMb);
});

test('paceExportMemoryBetweenChunks yields cleanly in low-ram pacing mode', async () => {
  const result = await paceExportMemoryBetweenChunks({
    pacingMode: 'low-ram',
    baseYieldPauseMs: 5,
  });
  assert.ok(result.pauseMs >= 12);
  assert.equal(result.heapPressure, 'normal');
});
