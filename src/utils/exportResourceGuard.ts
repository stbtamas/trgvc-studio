export type ExportResourcePacingMode = 'auto' | 'low-ram';

export type HeapPressureLevel = 'normal' | 'elevated' | 'critical';

export interface SystemMemoryTelemetry {
  deviceMemoryGb: number;
  cpuCores: number;
  usedHeapMb: number | null;
  heapLimitMb: number | null;
  heapUtilizationRatio: number | null;
}

export interface LosslessExportBudgetInput {
  width: number;
  height: number;
  fps: number;
  workerMode: 'webcodecs' | 'mjpeg';
  pacingMode?: ExportResourcePacingMode;
  recoveredFromCrash?: boolean;
  deviceMemoryGb?: number;
  cpuCores?: number;
  usedHeapMb?: number | null;
  heapLimitMb?: number | null;
  isHardwareGpu?: boolean;
}

export interface LosslessExportResourceBudget {
  /** Exact requested export dimensions — never capped or downgraded. */
  width: number;
  height: number;
  fps: number;
  /** Bounded worker concurrency to keep total VRAM and RAM strictly within safe limits. */
  maxWorkers: number;
  /** Number of rendered frames flushed per streamed upload burst. */
  chunkFrameCount: number;
  /** Number of OffscreenCanvas surfaces allocated per worker. */
  ringBufferSize: number;
  /** Maximum unacknowledged upload chunks allowed in flight per worker (0 = strict sequential ACK). */
  maxInFlightChunks: number;
  /** Inter-chunk macrotask breathing delay (ms) to let V8/Chromium reclaim detached ArrayBuffers. */
  yieldPauseMs: number;
  /** Estimated peak active RAM + GPU buffer footprint across all active workers (MB). */
  estimatedPeakBufferMb: number;
  heapPressureLevel: HeapPressureLevel;
  pacingMode: ExportResourcePacingMode;
  /** Recommends server-nvenc streaming when crash recovery or high-VRAM pressure makes client WebCodecs risky. */
  recommendedPipeline: 'server-nvenc' | 'auto';
  summaryLabel: string;
}

interface PerformanceWithMemory extends Performance {
  memory?: {
    usedJSHeapSize?: number;
    totalJSHeapSize?: number;
    jsHeapSizeLimit?: number;
  };
}

interface NavigatorWithMemory extends Navigator {
  deviceMemory?: number;
}

export function detectSystemMemoryTelemetry(): SystemMemoryTelemetry {
  const nav =
    typeof navigator !== 'undefined' ? (navigator as NavigatorWithMemory) : undefined;
  const perf =
    typeof performance !== 'undefined' ? (performance as PerformanceWithMemory) : undefined;

  const rawMem = nav && typeof nav.deviceMemory === 'number' && Number.isFinite(nav.deviceMemory)
    ? nav.deviceMemory
    : 8;
  const deviceMemoryGb = Math.max(1, rawMem);

  const rawCores =
    nav && typeof nav.hardwareConcurrency === 'number' && Number.isFinite(nav.hardwareConcurrency)
      ? nav.hardwareConcurrency
      : 4;
  const cpuCores = Math.max(1, Math.round(rawCores));

  const usedBytes = perf?.memory?.usedJSHeapSize;
  const limitBytes = perf?.memory?.jsHeapSizeLimit;
  const hasHeapMetrics =
    typeof usedBytes === 'number' &&
    Number.isFinite(usedBytes) &&
    usedBytes >= 0 &&
    typeof limitBytes === 'number' &&
    Number.isFinite(limitBytes) &&
    limitBytes > 0;

  const usedHeapMb = hasHeapMetrics ? usedBytes / (1024 * 1024) : null;
  const heapLimitMb = hasHeapMetrics ? limitBytes / (1024 * 1024) : null;
  const heapUtilizationRatio =
    hasHeapMetrics && limitBytes > 0 ? Math.min(1, Math.max(0, usedBytes / limitBytes)) : null;

  return {
    deviceMemoryGb,
    cpuCores,
    usedHeapMb,
    heapLimitMb,
    heapUtilizationRatio,
  };
}

export function evaluateHeapPressure(
  usedHeapMb: number | null | undefined,
  heapLimitMb: number | null | undefined
): HeapPressureLevel {
  if (
    typeof usedHeapMb !== 'number' ||
    typeof heapLimitMb !== 'number' ||
    !Number.isFinite(usedHeapMb) ||
    !Number.isFinite(heapLimitMb) ||
    heapLimitMb <= 0
  ) {
    return 'normal';
  }
  const ratio = usedHeapMb / heapLimitMb;
  if (ratio >= 0.78) return 'critical';
  if (ratio >= 0.62) return 'elevated';
  return 'normal';
}

/**
 * Computes a strictly bounded RAM & GPU streaming budget for export while preserving
 * 100% of the user's requested resolution, format, codec, frame rate, and visual effects.
 */
export function computeLosslessExportBudget(
  input: LosslessExportBudgetInput
): LosslessExportResourceBudget {
  const width = Math.max(2, Math.round(input.width));
  const height = Math.max(2, Math.round(input.height));
  const fps = Math.max(1, Math.round(input.fps));
  const recoveredFromCrash = Boolean(input.recoveredFromCrash);
  const pacingMode: ExportResourcePacingMode = recoveredFromCrash
    ? 'low-ram'
    : (input.pacingMode ?? 'auto');
  const deviceMemoryGb = Math.max(1, input.deviceMemoryGb ?? 8);
  const cpuCores = Math.max(1, Math.round(input.cpuCores ?? 4));
  const isHardwareGpu = input.isHardwareGpu ?? true;
  const heapPressureLevel = evaluateHeapPressure(input.usedHeapMb, input.heapLimitMb);

  const pixels = width * height;
  const is4k = pixels >= 3840 * 2160 * 0.85;
  const is2k = !is4k && pixels >= 2560 * 1440 * 0.85;

  let maxWorkers: number;
  let chunkFrameCount: number;
  let ringBufferSize: number;
  let maxInFlightChunks: number;
  let yieldPauseMs: number;

  if (
    recoveredFromCrash ||
    pacingMode === 'low-ram' ||
    heapPressureLevel === 'critical' ||
    deviceMemoryGb <= 4
  ) {
    // Ultra-safe bounded sequential streaming: 1 worker, 1 canvas surface,
    // strict per-chunk ACK before allocating the next burst — zero quality/resolution loss.
    maxWorkers = 1;
    ringBufferSize = 1;
    chunkFrameCount = is4k ? 4 : is2k ? 6 : 8;
    maxInFlightChunks = 0;
    yieldPauseMs = heapPressureLevel === 'critical' ? 40 : recoveredFromCrash ? 20 : 16;
  } else {
    const coreWorkerCap = Math.max(1, Math.floor(cpuCores / 2));

    if (is4k) {
      // 4K canvases consume ~33 MB RGBA each + effect scratch buffers (~100 MB per worker).
      // Single surface per worker and cap at 1 worker unless high-RAM workstation (>=16GB, >=12 cores).
      const allowDual4k =
        deviceMemoryGb >= 16 &&
        cpuCores >= 12 &&
        isHardwareGpu &&
        heapPressureLevel === 'normal';
      maxWorkers = allowDual4k ? Math.min(2, coreWorkerCap) : 1;
      ringBufferSize = 1;
      chunkFrameCount = input.workerMode === 'webcodecs' ? 12 : 6;
      maxInFlightChunks = heapPressureLevel === 'elevated' ? 0 : 1;
      yieldPauseMs = heapPressureLevel === 'elevated' ? 18 : 6;
    } else if (is2k) {
      const allowDual2k =
        deviceMemoryGb > 8 &&
        input.workerMode !== 'webcodecs' &&
        isHardwareGpu &&
        heapPressureLevel === 'normal';
      maxWorkers = Math.min(allowDual2k ? 2 : 1, coreWorkerCap);
      ringBufferSize = 1;
      chunkFrameCount = input.workerMode === 'webcodecs' ? 16 : 10;
      maxInFlightChunks = heapPressureLevel === 'elevated' ? 0 : 1;
      yieldPauseMs = heapPressureLevel === 'elevated' ? 16 : 4;
    } else {
      // 1080p / 720p: high throughput while keeping total RAM cleanly bounded
      let targetHd = deviceMemoryGb >= 16 && isHardwareGpu ? 3 : 2;
      if (heapPressureLevel === 'elevated') {
        targetHd = Math.min(targetHd, 2);
      }
      maxWorkers = Math.min(targetHd, coreWorkerCap);
      ringBufferSize = 2;
      chunkFrameCount = input.workerMode === 'webcodecs' ? 24 : 16;
      maxInFlightChunks = heapPressureLevel === 'elevated' ? 0 : 1;
      yieldPauseMs = heapPressureLevel === 'elevated' ? 12 : 0;
    }
  }

  const recommendedPipeline: 'server-nvenc' | 'auto' =
    recoveredFromCrash ||
    pacingMode === 'low-ram' ||
    heapPressureLevel === 'critical' ||
    (is4k && deviceMemoryGb <= 8)
      ? 'server-nvenc'
      : 'auto';

  // Estimate peak active buffer footprint (MB):
  // - OffscreenCanvas ring surfaces + 2 internal scratch/effect canvases per worker (RGBA 4 bytes/px)
  // - Encoded frames buffered in active chunk + in-flight upload chunk(s)
  const rawFrameBytes = width * height * 4;
  const perWorkerCanvasBytes = rawFrameBytes * (ringBufferSize + 2);
  const estEncodedFrameBytes =
    input.workerMode === 'webcodecs'
      ? Math.max(45_000, Math.round((pixels / (1920 * 1080)) * 120_000))
      : Math.max(110_000, Math.round((pixels / (1920 * 1080)) * 340_000));
  const perWorkerStreamBytes =
    chunkFrameCount * estEncodedFrameBytes * (maxInFlightChunks + 1);
  const estimatedPeakBufferMb = Math.max(
    16,
    Math.round(((perWorkerCanvasBytes + perWorkerStreamBytes) * maxWorkers) / (1024 * 1024))
  );

  const summaryLabel = `${maxWorkers}× worker · ${chunkFrameCount}f burst · ~${estimatedPeakBufferMb} MB peak`;

  return {
    width,
    height,
    fps,
    maxWorkers,
    chunkFrameCount,
    ringBufferSize,
    maxInFlightChunks,
    yieldPauseMs,
    estimatedPeakBufferMb,
    heapPressureLevel,
    pacingMode,
    recommendedPipeline,
    summaryLabel,
  };
}

/**
 * Adaptive inter-chunk memory pacing called between streamed upload bursts.
 * Never alters output resolution or quality — only yields to the event loop and
 * requests optional GC when memory pressure rises so Chromium reclaims detached
 * ArrayBuffers and textures before allocating the next batch.
 */
export async function paceExportMemoryBetweenChunks(options: {
  pacingMode: ExportResourcePacingMode;
  baseYieldPauseMs?: number;
}): Promise<{ heapPressure: HeapPressureLevel; pauseMs: number; gcInvoked: boolean }> {
  const telemetry = detectSystemMemoryTelemetry();
  const heapPressure = evaluateHeapPressure(telemetry.usedHeapMb, telemetry.heapLimitMb);

  let pauseMs = Math.max(0, options.baseYieldPauseMs ?? 0);
  if (heapPressure === 'critical') {
    pauseMs = Math.max(pauseMs, 45);
  } else if (heapPressure === 'elevated') {
    pauseMs = Math.max(pauseMs, 18);
  } else if (options.pacingMode === 'low-ram') {
    pauseMs = Math.max(pauseMs, 12);
  }

  let gcInvoked = false;
  if (heapPressure !== 'normal' || options.pacingMode === 'low-ram') {
    const gcFn = (globalThis as { gc?: () => void }).gc;
    if (typeof gcFn === 'function') {
      try {
        gcFn();
        gcInvoked = true;
      } catch {
        // Ignore restricted GC calls
      }
    }
  }

  if (pauseMs > 0) {
    await new Promise<void>((resolve) => setTimeout(resolve, pauseMs));
  }

  return { heapPressure, pauseMs, gcInvoked };
}
