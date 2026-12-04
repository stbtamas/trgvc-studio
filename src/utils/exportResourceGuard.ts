export type ExportResourcePacingMode = 'auto' | 'low-ram';

export type MemoryGuardSensitivity = 'aggressive' | 'standard' | 'relaxed';

export type GpuUtilizationMode = 'balanced' | 'max-gpu';

export type HeapPressureLevel = 'normal' | 'elevated' | 'critical';

export const GUARD_SENSITIVITY_STORAGE_KEY = 'trgvc.exportGuardSensitivity.v1';
export const GPU_UTILIZATION_STORAGE_KEY = 'trgvc.exportGpuUtilization.v1';

export interface ServerSystemMemorySnapshot {
  totalMb: number;
  freeMb: number;
  usedMb: number;
  usedRatio: number;
  serverRssMb: number;
  serverHeapMb: number;
  timestampMs?: number;
}

export interface SystemMemoryTelemetry {
  deviceMemoryGb: number;
  cpuCores: number;
  usedHeapMb: number | null;
  heapLimitMb: number | null;
  heapUtilizationRatio: number | null;
}

export interface MemoryGuardSensitivityProfile {
  id: MemoryGuardSensitivity;
  label: string;
  shortTag: string;
  description: string;
  /** Pause & reclaim memory when PC system RAM utilization reaches this ratio (0-1). */
  systemRamPauseRatio: number;
  /** Pause & reclaim memory when PC free system RAM drops below this floor (MB). */
  minFreeSystemRamMb: number;
  /** Pause & run GC when Chromium JS heap utilization reaches this ratio (0-1). */
  heapPauseRatio: number;
  /** Frames rendered per worker instance before recycling the worker to return 100% of native Skia/GPU/PartitionAlloc RAM to OS. */
  workerRecycleFrames4k: number;
  workerRecycleFrames2k: number;
  workerRecycleFramesHd: number;
  /** Base inter-chunk breathing yield (ms) so V8/Chromium reclaims detached buffers. */
  baseYieldPauseMs: number;
  /** Flush render perf caches every N streamed chunks inside workers. */
  gcFlushEveryChunks: number;
}

export const MEMORY_GUARD_SENSITIVITY_PROFILES: Record<
  MemoryGuardSensitivity,
  MemoryGuardSensitivityProfile
> = {
  aggressive: {
    id: 'aggressive',
    label: 'Aggressive',
    shortTag: 'Strict RAM Limit',
    description:
      'Strictest RAM ceiling (75% PC RAM / 2 GB free floor): 1 worker, recycles worker memory every 150 frames at 4K, sequential ACK, zero quality loss.',
    systemRamPauseRatio: 0.75,
    minFreeSystemRamMb: 2048,
    heapPauseRatio: 0.55,
    workerRecycleFrames4k: 150,
    workerRecycleFrames2k: 240,
    workerRecycleFramesHd: 360,
    baseYieldPauseMs: 22,
    gcFlushEveryChunks: 2,
  },
  standard: {
    id: 'standard',
    label: 'Standard',
    shortTag: 'Balanced Guard',
    description:
      'Balanced RAM ceiling (84% PC RAM / 1.5 GB free floor): 1 worker at 4K/2K, recycles worker memory every 300 frames at 4K, zero quality loss.',
    systemRamPauseRatio: 0.84,
    minFreeSystemRamMb: 1536,
    heapPauseRatio: 0.68,
    workerRecycleFrames4k: 300,
    workerRecycleFrames2k: 480,
    workerRecycleFramesHd: 720,
    baseYieldPauseMs: 10,
    gcFlushEveryChunks: 4,
  },
  relaxed: {
    id: 'relaxed',
    label: 'Relaxed',
    shortTag: 'Max Speed (32GB+)',
    description:
      'High-RAM workstations (90% PC RAM / 1 GB free floor): parallel workers where safe, recycles worker memory every 600 frames at 4K.',
    systemRamPauseRatio: 0.9,
    minFreeSystemRamMb: 1024,
    heapPauseRatio: 0.8,
    workerRecycleFrames4k: 600,
    workerRecycleFrames2k: 900,
    workerRecycleFramesHd: 1200,
    baseYieldPauseMs: 2,
    gcFlushEveryChunks: 8,
  },
};

export const MEMORY_GUARD_SENSITIVITY_ORDER: readonly MemoryGuardSensitivity[] = [
  'aggressive',
  'standard',
  'relaxed',
] as const;

export function normalizeMemoryGuardSensitivity(raw: unknown): MemoryGuardSensitivity {
  if (raw === 'aggressive' || raw === 'standard' || raw === 'relaxed') {
    return raw;
  }
  return 'standard';
}

export function loadSavedGuardSensitivity(): MemoryGuardSensitivity {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return 'standard';
    const raw = window.localStorage.getItem(GUARD_SENSITIVITY_STORAGE_KEY);
    return normalizeMemoryGuardSensitivity(raw);
  } catch {
    return 'standard';
  }
}

export function saveGuardSensitivity(sensitivity: MemoryGuardSensitivity): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(GUARD_SENSITIVITY_STORAGE_KEY, sensitivity);
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function loadSavedGpuUtilizationMode(): GpuUtilizationMode {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return 'max-gpu';
    const raw = window.localStorage.getItem(GPU_UTILIZATION_STORAGE_KEY);
    return raw === 'balanced' ? 'balanced' : 'max-gpu';
  } catch {
    return 'max-gpu';
  }
}

export function saveGpuUtilizationMode(mode: GpuUtilizationMode): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(GPU_UTILIZATION_STORAGE_KEY, mode);
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export interface LosslessExportBudgetInput {
  width: number;
  height: number;
  fps: number;
  workerMode: 'webcodecs' | 'mjpeg';
  /** Manual RAM & GPU Memory Guard sensitivity preset ('aggressive' | 'standard' | 'relaxed'). */
  sensitivity?: MemoryGuardSensitivity;
  /** GPU utilization target: 'balanced' keeps GPU under ~50%; 'max-gpu' saturates GPU up to 100% while RAM stays bounded. */
  gpuUtilizationMode?: GpuUtilizationMode;
  /** Legacy pacing mode alias: 'low-ram' maps to 'aggressive' when sensitivity is omitted. */
  pacingMode?: ExportResourcePacingMode;
  recoveredFromCrash?: boolean;
  deviceMemoryGb?: number;
  cpuCores?: number;
  usedHeapMb?: number | null;
  heapLimitMb?: number | null;
  serverMemory?: ServerSystemMemorySnapshot | null;
  isHardwareGpu?: boolean;
}

export interface LosslessExportResourceBudget {
  /** Exact requested export dimensions — never capped or downgraded. */
  width: number;
  height: number;
  fps: number;
  /** Active sensitivity profile controlling RAM ceiling & worker recycling. */
  sensitivity: MemoryGuardSensitivity;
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
  /** Maximum frames one worker renders before being terminated & respawned to free 100% of Skia/GPU/PartitionAlloc native RAM. */
  workerRecycleFrames: number;
  /** Number of streamed chunks between worker render-cache flushes. */
  gcFlushEveryChunks: number;
  /** PC system RAM ceiling percentage (0-100) before active backpressure pause engages. */
  systemRamCeilingPct: number;
  /** Minimum free PC system RAM floor (MB) before backpressure pause engages. */
  minFreeSystemRamMb: number;
  /** Estimated peak active RAM + GPU buffer footprint across all active workers (MB). */
  estimatedPeakBufferMb: number;
  heapPressureLevel: HeapPressureLevel;
  systemPressureLevel: HeapPressureLevel;
  pacingMode: ExportResourcePacingMode;
  /** Recommends server-nvenc streaming when crash recovery or high-VRAM pressure makes client WebCodecs risky. */
  recommendedPipeline: 'server-nvenc' | 'auto';
  /** True when user requested max-gpu mode but RAM guard (Aggressive/critical/low-RAM) or software GPU forced throttling. */
  maxGpuOverriddenByGuard: boolean;
  /** Human-readable reason explaining why Max GPU mode is currently throttled, or null when running full speed. */
  maxGpuOverrideReason: string | null;
  summaryLabel: string;
}

export interface BoundedWorkerBatch {
  batchIndex: number;
  startFrame: number;
  endFrame: number;
  frameCount: number;
}

/**
 * Slices a frame range `[startFrame, endFrame)` into contiguous, memory-bounded sequential
 * worker batches so long 4K renders recycle the Chromium Worker process cleanly every
 * `maxFramesPerBatch` frames, returning 100% of native Skia/OffscreenCanvas/Blob/PartitionAlloc
 * memory back to the OS with zero dropped or duplicate frames.
 */
export function planBoundedWorkerBatches(
  startFrame: number,
  endFrame: number,
  maxFramesPerBatch: number
): BoundedWorkerBatch[] {
  const safeStart = Math.max(0, Math.floor(startFrame));
  const safeEnd = Math.max(safeStart, Math.floor(endFrame));
  const total = safeEnd - safeStart;
  if (total <= 0) return [];

  const step = Math.max(30, Math.floor(maxFramesPerBatch));
  const batches: BoundedWorkerBatch[] = [];
  let cursor = safeStart;
  let batchIndex = 0;
  while (cursor < safeEnd) {
    const nextEnd = Math.min(safeEnd, cursor + step);
    batches.push({
      batchIndex,
      startFrame: cursor,
      endFrame: nextEnd,
      frameCount: nextEnd - cursor,
    });
    cursor = nextEnd;
    batchIndex += 1;
  }
  return batches;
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

  const rawMem =
    nav && typeof nav.deviceMemory === 'number' && Number.isFinite(nav.deviceMemory)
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

export async function fetchServerMemorySnapshot(
  signal?: AbortSignal
): Promise<ServerSystemMemorySnapshot | null> {
  if (typeof fetch !== 'function') return null;
  try {
    const res = await fetch('/api/system/memory', {
      method: 'GET',
      cache: 'no-store',
      signal,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as Partial<ServerSystemMemorySnapshot>;
    if (
      typeof data.totalMb !== 'number' ||
      typeof data.freeMb !== 'number' ||
      !Number.isFinite(data.totalMb) ||
      data.totalMb <= 0
    ) {
      return null;
    }
    const usedMb =
      typeof data.usedMb === 'number' && Number.isFinite(data.usedMb)
        ? data.usedMb
        : Math.max(0, data.totalMb - data.freeMb);
    const usedRatio =
      typeof data.usedRatio === 'number' && Number.isFinite(data.usedRatio)
        ? Math.min(1, Math.max(0, data.usedRatio))
        : Math.min(1, Math.max(0, usedMb / data.totalMb));
    return {
      totalMb: Math.round(data.totalMb),
      freeMb: Math.max(0, Math.round(data.freeMb)),
      usedMb: Math.max(0, Math.round(usedMb)),
      usedRatio,
      serverRssMb:
        typeof data.serverRssMb === 'number' && Number.isFinite(data.serverRssMb)
          ? Math.round(data.serverRssMb)
          : 0,
      serverHeapMb:
        typeof data.serverHeapMb === 'number' && Number.isFinite(data.serverHeapMb)
          ? Math.round(data.serverHeapMb)
          : 0,
      timestampMs: Date.now(),
    };
  } catch {
    return null;
  }
}

export function evaluateHeapPressure(
  usedHeapMb: number | null | undefined,
  heapLimitMb: number | null | undefined,
  sensitivity: MemoryGuardSensitivity = 'standard'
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
  const profile = MEMORY_GUARD_SENSITIVITY_PROFILES[sensitivity];
  const ratio = usedHeapMb / heapLimitMb;
  const criticalThreshold = Math.min(0.92, profile.heapPauseRatio + 0.1);
  if (ratio >= criticalThreshold) return 'critical';
  if (ratio >= profile.heapPauseRatio - 0.06) return 'elevated';
  return 'normal';
}

export function evaluateSystemMemoryPressure(
  serverMemory: ServerSystemMemorySnapshot | null | undefined,
  sensitivity: MemoryGuardSensitivity = 'standard'
): HeapPressureLevel {
  if (!serverMemory || !Number.isFinite(serverMemory.totalMb) || serverMemory.totalMb <= 0) {
    return 'normal';
  }
  const profile = MEMORY_GUARD_SENSITIVITY_PROFILES[sensitivity];
  const criticalFreeFloor = Math.min(profile.minFreeSystemRamMb * 0.75, serverMemory.totalMb * 0.12);
  const elevatedFreeFloor = Math.min(profile.minFreeSystemRamMb, serverMemory.totalMb * 0.22);

  if (
    serverMemory.usedRatio >= Math.min(0.94, profile.systemRamPauseRatio + 0.06) ||
    serverMemory.freeMb <= criticalFreeFloor
  ) {
    return 'critical';
  }
  if (
    serverMemory.usedRatio >= profile.systemRamPauseRatio ||
    serverMemory.freeMb <= elevatedFreeFloor
  ) {
    return 'elevated';
  }
  return 'normal';
}

function worstPressure(a: HeapPressureLevel, b: HeapPressureLevel): HeapPressureLevel {
  if (a === 'critical' || b === 'critical') return 'critical';
  if (a === 'elevated' || b === 'elevated') return 'elevated';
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

  // Resolve effective sensitivity: explicit sensitivity wins unless omitted,
  // in which case recoveredFromCrash or pacingMode === 'low-ram' maps to 'aggressive'.
  const sensitivity: MemoryGuardSensitivity = input.sensitivity
    ? normalizeMemoryGuardSensitivity(input.sensitivity)
    : recoveredFromCrash || input.pacingMode === 'low-ram'
      ? 'aggressive'
      : 'standard';

  const profile = MEMORY_GUARD_SENSITIVITY_PROFILES[sensitivity];
  const pacingMode: ExportResourcePacingMode =
    sensitivity === 'aggressive' || recoveredFromCrash ? 'low-ram' : 'auto';

  const realSystemGb =
    input.serverMemory && input.serverMemory.totalMb > 0
      ? input.serverMemory.totalMb / 1024
      : null;
  const cpuCores = Math.max(1, Math.round(input.cpuCores ?? 4));
  // Chromium privacy-caps navigator.deviceMemory at 8 GB even on 32-128 GB workstations.
  // When serverMemory isn't available yet and deviceMemory reports the 8 GB cap alongside >=8 cores,
  // treat effective headroom as 16 GB so Max GPU doesn't silently collapse to 1 worker.
  const rawBrowserMemGb = Math.max(1, input.deviceMemoryGb ?? 8);
  const deviceMemoryGb =
    realSystemGb !== null
      ? Math.max(1, realSystemGb)
      : rawBrowserMemGb >= 8 && cpuCores >= 8
        ? 16
        : rawBrowserMemGb;
  const isHardwareGpu = input.isHardwareGpu ?? true;
  const heapPressureLevel = evaluateHeapPressure(input.usedHeapMb, input.heapLimitMb, sensitivity);
  const systemPressureLevel = evaluateSystemMemoryPressure(input.serverMemory, sensitivity);
  const combinedPressure = worstPressure(heapPressureLevel, systemPressureLevel);

  const pixels = width * height;
  const is4k = pixels >= 3840 * 2160 * 0.85;
  const is2k = !is4k && pixels >= 2560 * 1440 * 0.85;

  let workerRecycleFrames = is4k
    ? profile.workerRecycleFrames4k
    : is2k
      ? profile.workerRecycleFrames2k
      : profile.workerRecycleFramesHd;

  let maxWorkers: number;
  let chunkFrameCount: number;
  let ringBufferSize: number;
  let maxInFlightChunks: number;
  let yieldPauseMs: number;
  let maxGpuOverriddenByGuard = false;
  let maxGpuOverrideReason: string | null = null;

  const isMaxGpu = input.gpuUtilizationMode === 'max-gpu';

  if (
    sensitivity === 'aggressive' ||
    combinedPressure === 'critical' ||
    deviceMemoryGb <= 4
  ) {
    // Strictest bounded sequential streaming: 1 worker, 1 canvas surface,
    // strict per-chunk ACK before allocating the next burst — zero quality/resolution loss.
    maxWorkers = 1;
    ringBufferSize = 1;
    chunkFrameCount = is4k ? 4 : is2k ? 6 : 8;
    maxInFlightChunks = 0;
    yieldPauseMs =
      combinedPressure === 'critical'
        ? 45
        : Math.max(profile.baseYieldPauseMs, recoveredFromCrash ? 24 : 20);
    if (isMaxGpu) {
      maxGpuOverriddenByGuard = true;
      maxGpuOverrideReason =
        combinedPressure === 'critical'
          ? 'PC RAM / heap hit critical ceiling — Memory Guard temporarily throttled workers to prevent crash.'
          : sensitivity === 'aggressive'
            ? 'Aggressive Memory Guard is capping export to 1 worker. Switch Memory Guard to Standard or Relaxed for 100% GPU.'
            : 'System RAM <= 4 GB — Memory Guard capped export to 1 worker for stability.';
    }
  } else if (isMaxGpu && combinedPressure === 'normal' && isHardwareGpu) {
    // Max GPU Turbo (80-100% GPU utilization):
    // - Scale parallel GPU workers aggressively (up to 6-8 in MJPEG mode, 4-6 in WebCodecs mode)
    //   so GPU Canvas rasterization + async readback / zero-copy VideoFrame ingestion continuously
    //   saturates RTX/AMD/Intel hardware encoders instead of starving NVENC at 20-30%.
    // - Always keep >= 2 OffscreenCanvas surfaces per worker so GPU draw of Frame N+1 overlaps
    //   asynchronous VideoFrame/JPEG readback of Frame N with zero pipeline bubble.
    // - Deep in-flight chunk pipelining (3-4 chunks) & 0ms artificial sleep.
    // - Extended worker recycle interval (5x MJPEG / 6x WebCodecs) so GPU stays saturated without
    //   burning 120-frame warm-ups & MFT session teardowns every 15 seconds.
    const coreWorkerCap =
      input.workerMode === 'mjpeg'
        ? Math.max(2, Math.min(8, Math.floor(cpuCores * 0.75) || 2))
        : Math.max(2, Math.min(6, Math.floor(cpuCores * 0.5) || 2));
    workerRecycleFrames = Math.round(
      workerRecycleFrames * (input.workerMode === 'webcodecs' ? 6 : 5)
    );
    if (is4k) {
      if (input.workerMode === 'mjpeg') {
        // Double-buffered (2x ring) across 4-8 parallel workers overlaps GPU 2D rasterization
        // with CPU libjpeg-turbo encoding across CPU threads so 4x live NVENC stays fully fed.
        const target4k =
          deviceMemoryGb >= 24 && cpuCores >= 12
            ? 8
            : deviceMemoryGb >= 12 && cpuCores >= 8
              ? 6
              : deviceMemoryGb >= 12 && cpuCores >= 6
                ? 4
                : 3;
        maxWorkers = Math.min(target4k, coreWorkerCap);
        ringBufferSize = 2;
      } else {
        // Zero-copy WebCodecs VideoFrame -> hardware NVENC supports up to 4 parallel 4K sessions
        // on modern drivers (with automatic step-down 4 -> 2 -> 1 if a driver enforces fewer).
        const target4k =
          deviceMemoryGb >= 16 && cpuCores >= 8
            ? 4
            : deviceMemoryGb >= 12 && cpuCores >= 6
              ? 3
              : 2;
        maxWorkers = Math.min(target4k, coreWorkerCap);
        ringBufferSize = 2;
      }
      chunkFrameCount = input.workerMode === 'webcodecs' ? 40 : 16;
      maxInFlightChunks = 4;
      yieldPauseMs = 0;
    } else if (is2k) {
      const target2k =
        input.workerMode === 'mjpeg'
          ? deviceMemoryGb >= 16 && cpuCores >= 10
            ? 8
            : deviceMemoryGb >= 12
              ? 6
              : 4
          : deviceMemoryGb >= 16 && cpuCores >= 10
            ? 5
            : deviceMemoryGb >= 12
              ? 4
              : 3;
      maxWorkers = Math.min(target2k, coreWorkerCap);
      ringBufferSize = 2;
      chunkFrameCount = input.workerMode === 'webcodecs' ? 54 : 24;
      maxInFlightChunks = 4;
      yieldPauseMs = 0;
    } else {
      const targetHd =
        input.workerMode === 'mjpeg'
          ? deviceMemoryGb >= 12 && cpuCores >= 8
            ? 8
            : 6
          : deviceMemoryGb >= 16 && cpuCores >= 12
            ? 6
            : deviceMemoryGb >= 12
              ? 5
              : 4;
      maxWorkers = Math.min(targetHd, coreWorkerCap);
      ringBufferSize = 3;
      chunkFrameCount = input.workerMode === 'webcodecs' ? 60 : 32;
      maxInFlightChunks = 4;
      yieldPauseMs = 0;
    }
  } else if (isMaxGpu && combinedPressure === 'elevated' && isHardwareGpu) {
    // Graceful soft-throttle under elevated (non-critical) RAM pressure:
    // keep 2-3 parallel double-buffered GPU workers active instead of collapsing off a cliff
    // to a single sequential worker (~10-20% GPU), while trimming chunk burst & recycle interval.
    const coreWorkerCap = Math.max(2, Math.min(4, Math.floor(cpuCores / 2) || 2));
    workerRecycleFrames = Math.round(workerRecycleFrames * 2);
    maxGpuOverriddenByGuard = true;
    maxGpuOverrideReason =
      'Elevated RAM pressure detected — Memory Guard stepped down to eco-parallel GPU mode until RAM frees.';
    if (is4k) {
      maxWorkers = Math.min(2, coreWorkerCap);
      ringBufferSize = 2;
      chunkFrameCount = input.workerMode === 'webcodecs' ? 20 : 10;
      maxInFlightChunks = 1;
      yieldPauseMs = 4;
    } else if (is2k) {
      maxWorkers = Math.min(3, coreWorkerCap);
      ringBufferSize = 2;
      chunkFrameCount = input.workerMode === 'webcodecs' ? 28 : 16;
      maxInFlightChunks = 1;
      yieldPauseMs = 4;
    } else {
      maxWorkers = Math.min(3, coreWorkerCap);
      ringBufferSize = 2;
      chunkFrameCount = input.workerMode === 'webcodecs' ? 36 : 20;
      maxInFlightChunks = 2;
      yieldPauseMs = 2;
    }
  } else if (sensitivity === 'standard') {
    if (isMaxGpu) {
      maxGpuOverriddenByGuard = true;
      maxGpuOverrideReason = !isHardwareGpu
        ? 'Software WebGL/Canvas renderer detected (no discrete GPU exposed to browser).'
        : 'Elevated RAM pressure detected — Memory Guard stepped down worker count until RAM frees.';
    }
    const coreWorkerCap = Math.max(1, Math.floor(cpuCores / 2));
    if (is4k) {
      // Standard 4K: strictly 1 worker + 1 surface + sequential ACK so PC RAM never climbs
      maxWorkers = 1;
      ringBufferSize = 1;
      chunkFrameCount = input.workerMode === 'webcodecs' ? 10 : 6;
      maxInFlightChunks = 0;
      yieldPauseMs = combinedPressure === 'elevated' ? 24 : profile.baseYieldPauseMs;
    } else if (is2k) {
      maxWorkers = 1;
      ringBufferSize = 1;
      chunkFrameCount = input.workerMode === 'webcodecs' ? 14 : 8;
      maxInFlightChunks = combinedPressure === 'elevated' ? 0 : 1;
      yieldPauseMs = combinedPressure === 'elevated' ? 18 : profile.baseYieldPauseMs;
    } else {
      const targetHd = deviceMemoryGb >= 12 && isHardwareGpu && combinedPressure === 'normal' ? 2 : 1;
      maxWorkers = Math.min(targetHd, coreWorkerCap);
      ringBufferSize = 1;
      chunkFrameCount = input.workerMode === 'webcodecs' ? 20 : 12;
      maxInFlightChunks = combinedPressure === 'elevated' ? 0 : 1;
      yieldPauseMs = combinedPressure === 'elevated' ? 14 : Math.max(6, profile.baseYieldPauseMs - 2);
    }
  } else {
    if (isMaxGpu) {
      maxGpuOverriddenByGuard = true;
      maxGpuOverrideReason = !isHardwareGpu
        ? 'Software WebGL/Canvas renderer detected (no discrete GPU exposed to browser).'
        : 'Elevated RAM pressure detected — Memory Guard stepped down worker count until RAM frees.';
    }
    // Relaxed: maximizes throughput on high-RAM workstations while still keeping worker recycling & hard ceiling active
    const coreWorkerCap = Math.max(1, Math.floor(cpuCores / 2));
    if (is4k) {
      const allowDual4k =
        deviceMemoryGb >= 16 &&
        cpuCores >= 12 &&
        isHardwareGpu &&
        combinedPressure === 'normal';
      maxWorkers = allowDual4k ? Math.min(2, coreWorkerCap) : 1;
      ringBufferSize = 1;
      chunkFrameCount = input.workerMode === 'webcodecs' ? 14 : 10;
      maxInFlightChunks = combinedPressure === 'elevated' ? 0 : 1;
      yieldPauseMs = combinedPressure === 'elevated' ? 16 : profile.baseYieldPauseMs;
    } else if (is2k) {
      const allowDual2k =
        deviceMemoryGb >= 12 &&
        input.workerMode !== 'webcodecs' &&
        isHardwareGpu &&
        combinedPressure === 'normal';
      maxWorkers = Math.min(allowDual2k ? 2 : 1, coreWorkerCap);
      ringBufferSize = combinedPressure === 'normal' ? 2 : 1;
      chunkFrameCount = input.workerMode === 'webcodecs' ? 18 : 14;
      maxInFlightChunks = combinedPressure === 'elevated' ? 0 : 1;
      yieldPauseMs = combinedPressure === 'elevated' ? 12 : profile.baseYieldPauseMs;
    } else {
      const targetHd = deviceMemoryGb >= 16 && isHardwareGpu ? 3 : 2;
      maxWorkers = Math.min(
        combinedPressure === 'elevated' ? Math.min(targetHd, 2) : targetHd,
        coreWorkerCap
      );
      ringBufferSize = 2;
      chunkFrameCount = input.workerMode === 'webcodecs' ? 24 : 20;
      maxInFlightChunks = combinedPressure === 'elevated' ? 0 : 1;
      yieldPauseMs = combinedPressure === 'elevated' ? 10 : 0;
    }
  }

  const recommendedPipeline: 'server-nvenc' | 'auto' =
    sensitivity === 'aggressive' ||
    recoveredFromCrash ||
    combinedPressure === 'critical' ||
    (is4k && !isMaxGpu && (sensitivity === 'standard' || deviceMemoryGb <= 12))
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
  const perWorkerStreamBytes = chunkFrameCount * estEncodedFrameBytes * (maxInFlightChunks + 1);
  const estimatedPeakBufferMb = Math.max(
    16,
    Math.round(((perWorkerCanvasBytes + perWorkerStreamBytes) * maxWorkers) / (1024 * 1024))
  );

  const systemRamCeilingPct = Math.round(profile.systemRamPauseRatio * 100);
  const summaryLabel = `${maxWorkers}× worker · ${ringBufferSize}× ring · ${chunkFrameCount}f burst · recycle ${workerRecycleFrames}f · ~${estimatedPeakBufferMb} MB peak`;

  return {
    width,
    height,
    fps,
    sensitivity,
    maxWorkers,
    chunkFrameCount,
    ringBufferSize,
    maxInFlightChunks,
    yieldPauseMs,
    workerRecycleFrames,
    gcFlushEveryChunks: profile.gcFlushEveryChunks,
    systemRamCeilingPct,
    minFreeSystemRamMb: profile.minFreeSystemRamMb,
    estimatedPeakBufferMb,
    heapPressureLevel,
    systemPressureLevel,
    pacingMode,
    recommendedPipeline,
    maxGpuOverriddenByGuard,
    maxGpuOverrideReason,
    summaryLabel,
  };
}

export interface MemoryBackpressureResult {
  heapPressure: HeapPressureLevel;
  systemPressure: HeapPressureLevel;
  pauseMs: number;
  gcInvoked: boolean;
  throttledByCeiling: boolean;
  latestServerMemory: ServerSystemMemorySnapshot | null;
}

/**
 * Adaptive inter-chunk / inter-batch RAM ceiling guard.
 * Never alters output resolution or quality — monitors BOTH Chromium JS heap AND real PC
 * system RAM (via server snapshot), triggers GC when available, and pauses rendering while
 * PC RAM is above the active sensitivity ceiling so memory never climbs into an OOM crash.
 */
export async function paceExportMemoryBetweenChunks(options: {
  pacingMode?: ExportResourcePacingMode;
  sensitivity?: MemoryGuardSensitivity;
  baseYieldPauseMs?: number;
  serverMemory?: ServerSystemMemorySnapshot | null;
  pollServerMemory?: () => Promise<ServerSystemMemorySnapshot | null>;
  maxCooldownMs?: number;
  signal?: AbortSignal;
}): Promise<MemoryBackpressureResult> {
  const sensitivity: MemoryGuardSensitivity = options.sensitivity
    ? normalizeMemoryGuardSensitivity(options.sensitivity)
    : options.pacingMode === 'low-ram'
      ? 'aggressive'
      : 'standard';
  const profile = MEMORY_GUARD_SENSITIVITY_PROFILES[sensitivity];

  const telemetry = detectSystemMemoryTelemetry();
  const heapPressure = evaluateHeapPressure(telemetry.usedHeapMb, telemetry.heapLimitMb, sensitivity);
  let latestServerMemory = options.serverMemory ?? null;
  let systemPressure = evaluateSystemMemoryPressure(latestServerMemory, sensitivity);
  let combined = worstPressure(heapPressure, systemPressure);

  let pauseMs = Math.max(0, options.baseYieldPauseMs ?? 0);
  if (combined === 'critical') {
    pauseMs = Math.max(pauseMs, 90);
  } else if (combined === 'elevated') {
    pauseMs = Math.max(pauseMs, 35);
  } else if (sensitivity === 'aggressive' || options.pacingMode === 'low-ram') {
    pauseMs = Math.max(pauseMs, Math.min(profile.baseYieldPauseMs, 16));
  }

  let gcInvoked = false;
  const invokeGcIfAvailable = () => {
    const gcFn = (globalThis as { gc?: () => void }).gc;
    if (typeof gcFn === 'function') {
      try {
        gcFn();
        gcInvoked = true;
      } catch {
        // Ignore restricted GC calls
      }
    }
  };

  if (combined !== 'normal' || sensitivity === 'aggressive' || options.pacingMode === 'low-ram') {
    invokeGcIfAvailable();
  }

  let throttledByCeiling = combined !== 'normal';

  if (pauseMs > 0) {
    await new Promise<void>((resolve) => setTimeout(resolve, pauseMs));
  }

  // If PC RAM or JS heap breached the sensitivity ceiling, actively wait & re-check headroom
  // (up to a bounded cooldown) so FFmpeg/OS/GC finish reclaiming buffers before the next burst.
  if (combined !== 'normal' && options.pollServerMemory) {
    const maxCooldown = Math.max(150, Math.min(6000, options.maxCooldownMs ?? 2500));
    const startedAt = Date.now();
    let stepDelay = combined === 'critical' ? 250 : 120;

    while (Date.now() - startedAt < maxCooldown) {
      if (options.signal?.aborted) break;
      invokeGcIfAvailable();
      await new Promise<void>((resolve) => setTimeout(resolve, stepDelay));
      pauseMs += stepDelay;
      if (options.signal?.aborted) break;

      const freshServer = await options.pollServerMemory().catch(() => null);
      if (freshServer) {
        latestServerMemory = freshServer;
      }
      const freshTelemetry = detectSystemMemoryTelemetry();
      const freshHeap = evaluateHeapPressure(
        freshTelemetry.usedHeapMb,
        freshTelemetry.heapLimitMb,
        sensitivity
      );
      systemPressure = evaluateSystemMemoryPressure(latestServerMemory, sensitivity);
      combined = worstPressure(freshHeap, systemPressure);
      if (combined === 'normal') {
        break;
      }
      stepDelay = Math.min(500, Math.round(stepDelay * 1.4));
    }
  }

  return {
    heapPressure,
    systemPressure,
    pauseMs,
    gcInvoked,
    throttledByCeiling,
    latestServerMemory,
  };
}

export interface GpuWorkerAttemptSpec {
  maxWorkers: number;
  ringBufferSize: number;
  label: string;
}

/**
 * Plans a resilient multi-tier parallel GPU worker step-down ladder so a single
 * 4K VRAM or hardware VideoEncoder session limit never causes an immediate collapse
 * from 4 parallel GPU workers straight down to single-threaded main-thread rendering.
 */
export function planGpuWorkerStepDownLadder(input: {
  workerMode: 'webcodecs' | 'mjpeg';
  budgetMaxWorkers: number;
  budgetRingBufferSize: number;
  width: number;
  height: number;
}): GpuWorkerAttemptSpec[] {
  const safeWorkers = Math.max(1, Math.floor(input.budgetMaxWorkers));
  const safeRing = Math.max(1, Math.floor(input.budgetRingBufferSize));
  const pixels = Math.max(1, Math.round(input.width) * Math.round(input.height));
  const is4k = pixels >= 3840 * 2160 * 0.85;

  const raw: GpuWorkerAttemptSpec[] = [];
  const pushUnique = (maxWorkers: number, ringBufferSize: number, label: string) => {
    const w = Math.max(1, Math.floor(maxWorkers));
    const r = Math.max(1, Math.floor(ringBufferSize));
    if (!raw.some((item) => item.maxWorkers === w && item.ringBufferSize === r)) {
      raw.push({ maxWorkers: w, ringBufferSize: r, label });
    }
  };

  if (input.workerMode === 'webcodecs') {
    if (is4k) {
      // At 4K, modern RTX NVENC handles 3-4 concurrent VideoEncoder sessions cleanly;
      // step down gracefully 4 -> 2 -> 1 before ever falling back to MJPEG readback.
      const initial4k = Math.min(safeWorkers, 4);
      pushUnique(initial4k, safeRing, `${initial4k}× WebCodecs 4K`);
      if (initial4k > 2) {
        pushUnique(2, safeRing, '2× WebCodecs 4K');
      }
      if (initial4k > 1) {
        pushUnique(1, safeRing, '1× WebCodecs 4K');
      } else if (safeRing > 1) {
        pushUnique(1, 1, '1× WebCodecs 4K (1-surface)');
      }
    } else {
      const initialHd = Math.min(safeWorkers, 6);
      pushUnique(initialHd, safeRing, `${initialHd}× WebCodecs`);
      if (initialHd > 4) {
        pushUnique(4, safeRing, '4× WebCodecs');
      }
      if (initialHd > 2) {
        pushUnique(2, Math.min(safeRing, 2), '2× WebCodecs');
      }
      if (initialHd > 1) {
        pushUnique(1, 1, '1× WebCodecs');
      }
    }
    return raw;
  }

  // Parallel MJPEG GPU Canvas workers -> server live NVENC
  // Keep 2-surface double-buffering active across top tiers so GPU draw overlaps JPEG readback.
  pushUnique(safeWorkers, safeRing, `${safeWorkers}× GPU Canvas`);
  if (safeWorkers >= 7) {
    pushUnique(6, Math.min(safeRing, 2), '6× GPU Canvas');
  }
  if (safeWorkers >= 5) {
    pushUnique(4, Math.min(safeRing, 2), '4× GPU Canvas');
  }
  if (safeWorkers >= 3) {
    // Step down to 2 parallel GPU workers with 1-surface ring
    // before ever considering single-threaded main-thread fallback (~10fps).
    pushUnique(2, 1, '2× GPU Canvas (low-VRAM)');
  } else if (safeWorkers === 2 && safeRing > 1) {
    pushUnique(2, 1, '2× GPU Canvas (low-VRAM)');
  }

  return raw;
}

