import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeLosslessExportBudget,
  evaluateHeapPressure,
  evaluateSystemMemoryPressure,
  MEMORY_GUARD_SENSITIVITY_PROFILES,
  paceExportMemoryBetweenChunks,
  planBoundedWorkerBatches,
  planGpuWorkerStepDownLadder,
} from './exportResourceGuard';

test('evaluateHeapPressure classifies normal, elevated, and critical JS heap utilization per sensitivity', () => {
  assert.equal(evaluateHeapPressure(null, null, 'standard'), 'normal');
  assert.equal(evaluateHeapPressure(400, 2048, 'standard'), 'normal');
  assert.equal(evaluateHeapPressure(1400, 2048, 'standard'), 'elevated');
  assert.equal(evaluateHeapPressure(1700, 2048, 'standard'), 'critical');
  // Aggressive flags elevated/critical much earlier than Relaxed
  assert.equal(evaluateHeapPressure(1150, 2048, 'aggressive'), 'elevated');
  assert.equal(evaluateHeapPressure(1150, 2048, 'relaxed'), 'normal');
});

test('evaluateSystemMemoryPressure enforces real PC RAM ceilings and free-memory floors', () => {
  const lowUse = { totalMb: 16384, freeMb: 10240, usedMb: 6144, usedRatio: 0.375, serverRssMb: 180, serverHeapMb: 70 };
  const mediumUse = { totalMb: 16384, freeMb: 3800, usedMb: 12584, usedRatio: 0.768, serverRssMb: 240, serverHeapMb: 90 };
  const highUse = { totalMb: 16384, freeMb: 900, usedMb: 15484, usedRatio: 0.945, serverRssMb: 310, serverHeapMb: 120 };

  assert.equal(evaluateSystemMemoryPressure(lowUse, 'aggressive'), 'normal');
  assert.equal(evaluateSystemMemoryPressure(mediumUse, 'aggressive'), 'elevated');
  assert.equal(evaluateSystemMemoryPressure(mediumUse, 'standard'), 'normal');
  assert.equal(evaluateSystemMemoryPressure(highUse, 'relaxed'), 'critical');
});

test('planBoundedWorkerBatches slices long 4K exports into exact contiguous batches with zero gaps or overlaps', () => {
  // 4-minute 4K 60fps song = 14,400 frames recycled every 150 frames -> 96 clean batches
  const batches = planBoundedWorkerBatches(0, 14400, 150);
  assert.equal(batches.length, 96);
  assert.equal(batches[0].startFrame, 0);
  assert.equal(batches[batches.length - 1].endFrame, 14400);

  let covered = 0;
  for (let i = 0; i < batches.length; i++) {
    const b = batches[i];
    assert.equal(b.frameCount, b.endFrame - b.startFrame);
    assert.ok(b.frameCount <= 150);
    if (i > 0) {
      assert.equal(b.startFrame, batches[i - 1].endFrame);
    }
    covered += b.frameCount;
  }
  assert.equal(covered, 14400);

  // Partial non-zero segment offset
  const partial = planBoundedWorkerBatches(100, 520, 150);
  assert.deepEqual(
    partial.map((b) => [b.startFrame, b.endFrame]),
    [
      [100, 250],
      [250, 400],
      [400, 520],
    ]
  );
});

test('computeLosslessExportBudget never caps or mutates 4K, 2K, or 1080p dimensions or fps across all sensitivities', () => {
  for (const sensitivity of ['aggressive', 'standard', 'relaxed'] as const) {
    const budget4k = computeLosslessExportBudget({
      width: 3840,
      height: 2160,
      fps: 60,
      workerMode: 'mjpeg',
      sensitivity,
      deviceMemoryGb: 2,
      cpuCores: 2,
      usedHeapMb: 1900,
      heapLimitMb: 2048,
      isHardwareGpu: false,
    });
    assert.equal(budget4k.width, 3840);
    assert.equal(budget4k.height, 2160);
    assert.equal(budget4k.fps, 60);
  }
});

test('Aggressive, Standard, and Relaxed sensitivities scale worker recycle cadence, bursts, and RAM ceilings monotonically', () => {
  const base = {
    width: 3840,
    height: 2160,
    fps: 60,
    workerMode: 'mjpeg' as const,
    deviceMemoryGb: 32,
    cpuCores: 16,
    isHardwareGpu: true,
    serverMemory: {
      totalMb: 32768,
      freeMb: 24576,
      usedMb: 8192,
      usedRatio: 0.25,
      serverRssMb: 160,
      serverHeapMb: 60,
    },
  };

  const agg = computeLosslessExportBudget({ ...base, sensitivity: 'aggressive' });
  const std = computeLosslessExportBudget({ ...base, sensitivity: 'standard' });
  const rel = computeLosslessExportBudget({ ...base, sensitivity: 'relaxed' });

  assert.equal(agg.maxWorkers, 1);
  assert.equal(std.maxWorkers, 1);
  assert.equal(rel.maxWorkers, 2);

  assert.equal(agg.workerRecycleFrames, MEMORY_GUARD_SENSITIVITY_PROFILES.aggressive.workerRecycleFrames4k);
  assert.equal(std.workerRecycleFrames, MEMORY_GUARD_SENSITIVITY_PROFILES.standard.workerRecycleFrames4k);
  assert.equal(rel.workerRecycleFrames, MEMORY_GUARD_SENSITIVITY_PROFILES.relaxed.workerRecycleFrames4k);
  assert.ok(agg.workerRecycleFrames < std.workerRecycleFrames);
  assert.ok(std.workerRecycleFrames < rel.workerRecycleFrames);

  assert.ok(agg.chunkFrameCount < std.chunkFrameCount);
  assert.ok(std.chunkFrameCount < rel.chunkFrameCount);
  assert.ok(agg.systemRamCeilingPct < std.systemRamCeilingPct);
  assert.ok(std.systemRamCeilingPct < rel.systemRamCeilingPct);
  assert.equal(agg.recommendedPipeline, 'server-nvenc');
});

test('recoveredFromCrash defaults to aggressive sensitivity, 1 worker, and server-nvenc while keeping full 4K quality', () => {
  const recovered = computeLosslessExportBudget({
    width: 3840,
    height: 2160,
    fps: 60,
    workerMode: 'webcodecs',
    recoveredFromCrash: true,
    deviceMemoryGb: 16,
    cpuCores: 16,
    isHardwareGpu: true,
  });

  assert.equal(recovered.width, 3840);
  assert.equal(recovered.height, 2160);
  assert.equal(recovered.fps, 60);
  assert.equal(recovered.sensitivity, 'aggressive');
  assert.equal(recovered.pacingMode, 'low-ram');
  assert.equal(recovered.maxWorkers, 1);
  assert.equal(recovered.ringBufferSize, 1);
  assert.equal(recovered.maxInFlightChunks, 0);
  assert.equal(recovered.chunkFrameCount, 4);
  assert.equal(recovered.workerRecycleFrames, 150);
  assert.equal(recovered.recommendedPipeline, 'server-nvenc');
});

test('paceExportMemoryBetweenChunks throttles & polls server memory until PC RAM drops below ceiling', async () => {
  let pollCalls = 0;
  const result = await paceExportMemoryBetweenChunks({
    sensitivity: 'aggressive',
    baseYieldPauseMs: 5,
    maxCooldownMs: 600,
    serverMemory: {
      totalMb: 16384,
      freeMb: 1500,
      usedMb: 14884,
      usedRatio: 0.908,
      serverRssMb: 280,
      serverHeapMb: 100,
    },
    pollServerMemory: async () => {
      pollCalls += 1;
      return {
        totalMb: 16384,
        freeMb: 9000,
        usedMb: 7384,
        usedRatio: 0.45,
        serverRssMb: 180,
        serverHeapMb: 70,
      };
    },
  });

  assert.equal(result.throttledByCeiling, true);
  assert.equal(pollCalls, 1);
  assert.equal(result.systemPressure, 'normal');
  assert.ok(result.pauseMs >= 90);
});

test('gpuUtilizationMode max-gpu saturates GPU with higher workers/bursts and 0ms yield under normal RAM, while still throttling on critical RAM', () => {
  const normalSys = {
    totalMb: 32768,
    freeMb: 22000,
    usedMb: 10768,
    usedRatio: 0.328,
    serverRssMb: 180,
    serverHeapMb: 70,
  };

  const balanced = computeLosslessExportBudget({
    width: 3840,
    height: 2160,
    fps: 60,
    workerMode: 'mjpeg',
    sensitivity: 'standard',
    gpuUtilizationMode: 'balanced',
    deviceMemoryGb: 32,
    cpuCores: 16,
    isHardwareGpu: true,
    serverMemory: normalSys,
  });

  const maxGpu = computeLosslessExportBudget({
    width: 3840,
    height: 2160,
    fps: 60,
    workerMode: 'mjpeg',
    sensitivity: 'standard',
    gpuUtilizationMode: 'max-gpu',
    deviceMemoryGb: 32,
    cpuCores: 16,
    isHardwareGpu: true,
    serverMemory: normalSys,
  });

  assert.ok(maxGpu.maxWorkers > balanced.maxWorkers, 'max-gpu should dispatch more parallel workers');
  assert.ok(maxGpu.chunkFrameCount > balanced.chunkFrameCount, 'max-gpu should use larger GPU frame bursts');
  assert.ok(maxGpu.maxInFlightChunks >= 1, 'max-gpu should pipeline in-flight chunks');
  assert.equal(maxGpu.yieldPauseMs, 0, 'max-gpu should not stall GPU with sleep delays under normal RAM');

  // Under critical RAM pressure, RAM guard MUST still override and throttle safely!
  const criticalRam = computeLosslessExportBudget({
    width: 3840,
    height: 2160,
    fps: 60,
    workerMode: 'mjpeg',
    sensitivity: 'standard',
    gpuUtilizationMode: 'max-gpu',
    deviceMemoryGb: 16,
    cpuCores: 16,
    isHardwareGpu: true,
    serverMemory: {
      totalMb: 16384,
      freeMb: 900,
      usedMb: 15484,
      usedRatio: 0.945,
      serverRssMb: 400,
      serverHeapMb: 150,
    },
  });
  assert.equal(criticalRam.maxWorkers, 1);
  assert.equal(criticalRam.maxInFlightChunks, 0);
  assert.ok(criticalRam.yieldPauseMs > 0);
  assert.equal(criticalRam.maxGpuOverriddenByGuard, true);
  assert.ok(criticalRam.maxGpuOverrideReason);
});

test('max-gpu unlocks 4K multi-worker + double-buffered ring even under Chromium 8 GB deviceMemory cap and flags Aggressive Guard overrides', () => {
  // Chromium caps navigator.deviceMemory at 8 GB even on 32/64 GB RTX PCs before serverMemory loads
  const chromiumCap4k = computeLosslessExportBudget({
    width: 3840,
    height: 2160,
    fps: 60,
    workerMode: 'mjpeg',
    sensitivity: 'standard',
    gpuUtilizationMode: 'max-gpu',
    deviceMemoryGb: 8,
    cpuCores: 12,
    isHardwareGpu: true,
    serverMemory: null,
  });

  assert.ok(chromiumCap4k.maxWorkers >= 3, `Expected >= 3 workers on 12-core Max GPU 4K, got ${chromiumCap4k.maxWorkers}`);
  assert.ok(chromiumCap4k.ringBufferSize >= 2, '4K Max GPU must double-buffer surfaces to avoid readback stalls');
  assert.equal(chromiumCap4k.yieldPauseMs, 0);
  assert.equal(chromiumCap4k.maxGpuOverriddenByGuard, false);
  assert.equal(chromiumCap4k.maxGpuOverrideReason, null);
  assert.ok(
    chromiumCap4k.workerRecycleFrames >= MEMORY_GUARD_SENSITIVITY_PROFILES.standard.workerRecycleFrames4k * 3,
    'Max GPU should extend worker recycle cadence to avoid frequent cold restarts'
  );

  // Aggressive guard intentionally overrides Max GPU and reports an actionable reason for the UI
  const aggOverride = computeLosslessExportBudget({
    width: 3840,
    height: 2160,
    fps: 60,
    workerMode: 'mjpeg',
    sensitivity: 'aggressive',
    gpuUtilizationMode: 'max-gpu',
    deviceMemoryGb: 32,
    cpuCores: 16,
    isHardwareGpu: true,
  });
  assert.equal(aggOverride.maxWorkers, 1);
  assert.equal(aggOverride.maxGpuOverriddenByGuard, true);
  assert.match(aggOverride.maxGpuOverrideReason || '', /Aggressive/i);
});

test('planGpuWorkerStepDownLadder preserves high parallel GPU concurrency and 2-surface rings across step-down tiers', () => {
  // 4K WebCodecs unlocks up to 4 concurrent hardware VideoEncoders, stepping down 4 -> 2 -> 1
  const webcodecs4k = planGpuWorkerStepDownLadder({
    workerMode: 'webcodecs',
    budgetMaxWorkers: 4,
    budgetRingBufferSize: 2,
    width: 3840,
    height: 2160,
  });
  assert.deepEqual(
    webcodecs4k.map((s) => [s.maxWorkers, s.ringBufferSize]),
    [
      [4, 2],
      [2, 2],
      [1, 2],
    ]
  );

  // 4K MJPEG starts at full 4x GPU Canvas workers, then steps down to 2x low-VRAM GPU workers before ever touching main thread
  const mjpeg4k = planGpuWorkerStepDownLadder({
    workerMode: 'mjpeg',
    budgetMaxWorkers: 4,
    budgetRingBufferSize: 2,
    width: 3840,
    height: 2160,
  });
  assert.deepEqual(
    mjpeg4k.map((s) => [s.maxWorkers, s.ringBufferSize]),
    [
      [4, 2],
      [2, 1],
    ]
  );

  // 1080p WebCodecs steps down cleanly 6 -> 4 -> 2 -> 1
  const webcodecsHd = planGpuWorkerStepDownLadder({
    workerMode: 'webcodecs',
    budgetMaxWorkers: 6,
    budgetRingBufferSize: 3,
    width: 1920,
    height: 1080,
  });
  assert.deepEqual(
    webcodecsHd.map((s) => [s.maxWorkers, s.ringBufferSize]),
    [
      [6, 3],
      [4, 3],
      [2, 2],
      [1, 1],
    ]
  );

  // High-core 4K MJPEG workstation scales to 8x GPU Canvas workers with 2-surface ring and steps 8 -> 6 -> 4 -> 2
  const highCore4kBudget = computeLosslessExportBudget({
    width: 3840,
    height: 2160,
    fps: 60,
    workerMode: 'mjpeg',
    sensitivity: 'standard',
    gpuUtilizationMode: 'max-gpu',
    deviceMemoryGb: 32,
    cpuCores: 16,
    isHardwareGpu: true,
    serverMemory: {
      totalMb: 32768,
      freeMb: 24000,
      usedMb: 8768,
      usedRatio: 0.268,
      serverRssMb: 180,
      serverHeapMb: 70,
    },
  });
  assert.equal(highCore4kBudget.maxWorkers, 8);
  assert.equal(highCore4kBudget.ringBufferSize, 2);

  const mjpeg8Ladder = planGpuWorkerStepDownLadder({
    workerMode: 'mjpeg',
    budgetMaxWorkers: highCore4kBudget.maxWorkers,
    budgetRingBufferSize: highCore4kBudget.ringBufferSize,
    width: 3840,
    height: 2160,
  });
  assert.deepEqual(
    mjpeg8Ladder.map((s) => [s.maxWorkers, s.ringBufferSize]),
    [
      [8, 2],
      [6, 2],
      [4, 2],
      [2, 1],
    ]
  );
});

test('max-gpu soft-throttles gracefully under elevated RAM pressure instead of collapsing to 1 sequential worker', () => {
  const elevated4k = computeLosslessExportBudget({
    width: 3840,
    height: 2160,
    fps: 60,
    workerMode: 'mjpeg',
    sensitivity: 'standard',
    gpuUtilizationMode: 'max-gpu',
    deviceMemoryGb: 32,
    cpuCores: 16,
    isHardwareGpu: true,
    serverMemory: {
      totalMb: 32768,
      freeMb: 4588,
      usedMb: 28180,
      usedRatio: 0.86, // elevated (between 84% standard ceiling and 90% critical)
      serverRssMb: 220,
      serverHeapMb: 90,
    },
  });
  assert.equal(elevated4k.systemPressureLevel, 'elevated');
  assert.equal(elevated4k.maxWorkers, 2);
  assert.equal(elevated4k.ringBufferSize, 2);
  assert.ok(elevated4k.maxInFlightChunks >= 1);
  assert.ok(elevated4k.yieldPauseMs <= 5);
});
