import { releaseCanvasSurface } from './gpuResourceOptimizer';
import {
  flushAllRenderPerfCaches,
  unregisterOffscreenTexture,
  type TrackableCanvasTexture,
} from './renderPerfCache';
import {
  clearVisualizerWrapTextCache,
  releaseAllVisualizerEffectBuffers,
  releaseVisualizerEffectBuffers,
} from './visualizerRenderer';

export interface SafeExportGcOptions {
  /** Extra offscreen or preview canvas surfaces to zero & release immediately. */
  extraSurfaces?: Array<TrackableCanvasTexture | null | undefined>;
  /** Explicit visualizer peakCaps stream keys to release in addition to tracked streams. */
  streamKeys?: Array<Float32Array | null | undefined>;
  /** Optional ImageBitmap instances to close immediately to free GPU textures. */
  imageBitmaps?: Array<{ close?: () => void } | null | undefined>;
  /** Number of async browser/macrotask ticks to yield so Skia/D3D11 completes texture eviction. Defaults to 2. */
  yieldTicks?: number;
  /** Optional callback to run before yielding (e.g., pausing live stage worker). */
  onReleaseLiveStage?: () => void | Promise<void>;
}

export interface SafeExportGcReport {
  releasedTextures: number;
  releasedExtraSurfaces: number;
  releasedImageBitmaps: number;
  releasedVisualizerStreams: number;
  clearedColorEntries: number;
  clearedFftBuffers: number;
  clearedWrapTextEntries: number;
  estimatedReclaimedVramMb: number;
  gcHookInvoked: boolean;
  elapsedMs: number;
  summary: string;
}

async function yieldForGpuReclamation(ticks: number): Promise<void> {
  const safeTicks = Math.max(0, Math.min(4, Math.floor(ticks)));
  for (let i = 0; i < safeTicks; i += 1) {
    await new Promise<void>((resolve) => {
      if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(() => setTimeout(resolve, 0));
      } else {
        setTimeout(resolve, 0);
      }
    });
  }
}

function estimateSurfaceBytes(surface: TrackableCanvasTexture | null | undefined): number {
  if (!surface) return 0;
  const w = Math.max(0, Number(surface.width) || 0);
  const h = Math.max(0, Number(surface.height) || 0);
  return w * h * 4;
}

/**
 * Safe Export Pre-Flight GPU Memory & Cache Purge Utility.
 *
 * Forces deterministic manual deallocation of:
 * 1. Live stage & caller-provided offscreen canvas surfaces (shrunk to 0x0 / 1x1),
 * 2. All visualizer offscreen effect/bloom/history/background/beat-pulse textures,
 * 3. Every texture & cache held inside `render-perf-cache` (texture registry,
 *    RGB/RGBA color caches, FFT Float32Array scratch pool, adaptive frame pacer),
 * 4. Optional ImageBitmap GPU textures & wrap-text caches,
 * followed by an optional V8 GC hook (`globalThis.gc?.()`) and brief async yield
 * so Chromium/Skia/D3D11 actually releases VRAM before starting GPU video export.
 */
export async function prepareSafeExportGpuMemory(
  options: SafeExportGcOptions = {}
): Promise<SafeExportGcReport> {
  const startedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();

  // 1. Notify live stage renderer to pause/release its worker buffers if provided
  if (options.onReleaseLiveStage) {
    try {
      await options.onReleaseLiveStage();
    } catch {
      // Never abort export pre-flight GC on stage release failure
    }
  }

  // 2. Release explicitly passed visualizer stream keys + all tracked streams
  let releasedVisualizerStreams = 0;
  const explicitKeys = options.streamKeys ?? [];
  for (const key of explicitKeys) {
    if (key) {
      releaseVisualizerEffectBuffers(key);
      releasedVisualizerStreams += 1;
    }
  }
  releasedVisualizerStreams += releaseAllVisualizerEffectBuffers();

  // 3. Release any extra caller-provided offscreen/preview canvases
  let releasedExtraSurfaces = 0;
  let extraBytes = 0;
  for (const surface of options.extraSurfaces ?? []) {
    if (!surface) continue;
    extraBytes += estimateSurfaceBytes(surface);
    unregisterOffscreenTexture(surface);
    try {
      const w = Math.max(0, Number(surface.width) || 0);
      const h = Math.max(0, Number(surface.height) || 0);
      if (typeof surface.getContext === 'function' && w > 0 && h > 0) {
        surface.getContext('2d')?.clearRect?.(0, 0, w, h);
      }
    } catch {
      // Ignore context errors
    }
    releaseCanvasSurface(surface);
    releasedExtraSurfaces += 1;
  }

  // 4. Close any provided ImageBitmaps immediately
  let releasedImageBitmaps = 0;
  for (const bmp of options.imageBitmaps ?? []) {
    if (bmp && typeof bmp.close === 'function') {
      try {
        bmp.close();
        releasedImageBitmaps += 1;
      } catch {
        // Ignore already-closed ImageBitmap
      }
    }
  }

  // 5. Purge all remaining textures & caches inside render-perf-cache + wrap text cache
  const cachePurge = flushAllRenderPerfCaches();
  const clearedWrapTextEntries = clearVisualizerWrapTextCache();

  // 6. Trigger explicit V8 GC if Chromium/Electron exposed --expose-gc
  let gcHookInvoked = false;
  try {
    const maybeGc = (globalThis as { gc?: () => void }).gc;
    if (typeof maybeGc === 'function') {
      maybeGc();
      gcHookInvoked = true;
    }
  } catch {
    gcHookInvoked = false;
  }

  // 7. Yield briefly so Chromium/Skia flushes pending GPU texture deallocations
  await yieldForGpuReclamation(options.yieldTicks ?? 2);

  const totalReleasedTextures = cachePurge.releasedTextures + releasedExtraSurfaces;
  const estimatedReclaimedVramMb = Number(
    (cachePurge.estimatedReclaimedVramMb + extraBytes / (1024 * 1024)).toFixed(2)
  );
  const clearedColorEntries = cachePurge.clearedRgb + cachePurge.clearedRgba;
  const elapsedMs = Math.max(
    0,
    Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - startedAt)
  );

  const vramLabel =
    estimatedReclaimedVramMb >= 0.1 ? ` (~${estimatedReclaimedVramMb.toFixed(1)} MB VRAM)` : '';
  const summary = `Safe Export GC purged ${totalReleasedTextures} offscreen texture${totalReleasedTextures === 1 ? '' : 's'}${vramLabel}, ${clearedColorEntries} color cache entries, and ${cachePurge.clearedFftBuffers} FFT scratch buffers in ${elapsedMs}ms.`;

  return {
    releasedTextures: totalReleasedTextures,
    releasedExtraSurfaces,
    releasedImageBitmaps,
    releasedVisualizerStreams,
    clearedColorEntries,
    clearedFftBuffers: cachePurge.clearedFftBuffers,
    clearedWrapTextEntries,
    estimatedReclaimedVramMb,
    gcHookInvoked,
    elapsedMs,
    summary,
  };
}

/** Alias for explicit Safe Export pre-flight manual GC calls. */
export const runSafeExportMemoryPurge = prepareSafeExportGpuMemory;
