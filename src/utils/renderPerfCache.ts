import type { StudioCommandItem } from './studioWorkflow';

// ============================================================================
// 1. LRU-BOUNDED HEX -> RGB / RGBA COLOR CACHE (Zero per-frame regex/GC churn)
// ============================================================================

export interface CachedRgb {
  r: number;
  g: number;
  b: number;
}

const MAX_RGB_CACHE_ENTRIES = 256;
const MAX_RGBA_CACHE_ENTRIES = 1024;

const rgbCache = new Map<string, CachedRgb>();
const rgbaCache = new Map<string, string>();

let rgbHits = 0;
let rgbMisses = 0;

export function parseHexRgbCached(hex: string): CachedRgb {
  const hit = rgbCache.get(hex);
  if (hit) {
    rgbHits += 1;
    return hit;
  }
  rgbMisses += 1;

  const clean = hex.charCodeAt(0) === 35 ? hex.slice(1) : hex;
  let r = 16;
  let g = 185;
  let b = 129;

  if (clean.length === 3) {
    const nr = parseInt(clean[0] + clean[0], 16);
    const ng = parseInt(clean[1] + clean[1], 16);
    const nb = parseInt(clean[2] + clean[2], 16);
    if (!Number.isNaN(nr) && !Number.isNaN(ng) && !Number.isNaN(nb)) {
      r = nr;
      g = ng;
      b = nb;
    }
  } else if (clean.length >= 6) {
    const nr = parseInt(clean.slice(0, 2), 16);
    const ng = parseInt(clean.slice(2, 4), 16);
    const nb = parseInt(clean.slice(4, 6), 16);
    if (!Number.isNaN(nr) && !Number.isNaN(ng) && !Number.isNaN(nb)) {
      r = nr;
      g = ng;
      b = nb;
    }
  }

  const entry: CachedRgb = { r, g, b };
  if (rgbCache.size >= MAX_RGB_CACHE_ENTRIES) {
    const oldestKey = rgbCache.keys().next().value;
    if (oldestKey !== undefined) rgbCache.delete(oldestKey);
  }
  rgbCache.set(hex, entry);
  return entry;
}

export function hexToRgbaCached(hex: string, alpha: number): string {
  // Quantize alpha to 255 steps (0.004 precision) so smooth envelopes hit cache heavily
  const clamped = alpha <= 0 ? 0 : alpha >= 1 ? 1 : alpha;
  const alphaByte = Math.round(clamped * 255);
  const key = `${hex}|${alphaByte}`;
  const cached = rgbaCache.get(key);
  if (cached !== undefined) return cached;

  const { r, g, b } = parseHexRgbCached(hex);
  const formattedAlpha = (alphaByte / 255).toFixed(3);
  const value = `rgba(${r}, ${g}, ${b}, ${formattedAlpha})`;

  if (rgbaCache.size >= MAX_RGBA_CACHE_ENTRIES) {
    const oldestKey = rgbaCache.keys().next().value;
    if (oldestKey !== undefined) rgbaCache.delete(oldestKey);
  }
  rgbaCache.set(key, value);
  return value;
}

export function clearColorParseCache(): void {
  rgbCache.clear();
  rgbaCache.clear();
  rgbHits = 0;
  rgbMisses = 0;
}

export function getColorParseCacheStats(): {
  rgbEntries: number;
  rgbaEntries: number;
  rgbHits: number;
  rgbMisses: number;
} {
  return {
    rgbEntries: rgbCache.size,
    rgbaEntries: rgbaCache.size,
    rgbHits,
    rgbMisses,
  };
}

// ============================================================================
// 2. TYPED-ARRAY FFT SCRATCH POOL (Eliminates 60fps Float32Array allocations)
// ============================================================================

export class FftScratchPool {
  private buckets = new Map<number, Float32Array[]>();
  private maxPerBucket: number;

  constructor(maxPerBucket = 8) {
    this.maxPerBucket = Math.max(1, maxPerBucket);
  }

  acquire(length: number): Float32Array {
    const safeLen = Math.max(1, Math.floor(length));
    const bucket = this.buckets.get(safeLen);
    if (bucket && bucket.length > 0) {
      const reused = bucket.pop()!;
      reused.fill(0);
      return reused;
    }
    return new Float32Array(safeLen);
  }

  release(buffer: Float32Array): void {
    const len = buffer.length;
    let bucket = this.buckets.get(len);
    if (!bucket) {
      bucket = [];
      this.buckets.set(len, bucket);
    }
    if (bucket.length < this.maxPerBucket) {
      bucket.push(buffer);
    }
  }

  clear(): void {
    this.buckets.clear();
  }

  stats(): { bucketCount: number; pooledBuffers: number } {
    let pooledBuffers = 0;
    this.buckets.forEach((arr) => {
      pooledBuffers += arr.length;
    });
    return { bucketCount: this.buckets.size, pooledBuffers };
  }
}

export const sharedFftScratchPool = new FftScratchPool(12);

// ============================================================================
// 3. ADAPTIVE FRAME PACER (Ring-buffer p95 frame time & dynamic quality scale)
// ============================================================================

export interface FramePacerStats {
  samples: number;
  avgFrameMs: number;
  p95FrameMs: number;
  estimatedFps: number;
  qualityScale: number;
}

export class AdaptiveFramePacer {
  private ring: Float32Array;
  private cursor = 0;
  private filled = 0;
  private targetMs: number;

  constructor(windowSize = 60, targetFps = 60) {
    this.ring = new Float32Array(Math.max(8, windowSize));
    this.targetMs = 1000 / Math.max(15, targetFps);
  }

  recordFrame(deltaMs: number): void {
    if (!Number.isFinite(deltaMs) || deltaMs <= 0 || deltaMs > 500) return;
    this.ring[this.cursor] = deltaMs;
    this.cursor = (this.cursor + 1) % this.ring.length;
    if (this.filled < this.ring.length) this.filled += 1;
  }

  getStats(): FramePacerStats {
    if (this.filled === 0) {
      return {
        samples: 0,
        avgFrameMs: Number(this.targetMs.toFixed(1)),
        p95FrameMs: Number(this.targetMs.toFixed(1)),
        estimatedFps: Math.round(1000 / this.targetMs),
        qualityScale: 1,
      };
    }
    const copy = new Float32Array(this.filled);
    let sum = 0;
    for (let i = 0; i < this.filled; i++) {
      copy[i] = this.ring[i];
      sum += this.ring[i];
    }
    copy.sort();
    const avg = sum / this.filled;
    const p95Idx = Math.min(this.filled - 1, Math.floor(this.filled * 0.95));
    const p95 = copy[p95Idx];
    const estimatedFps = Math.min(240, Math.round(1000 / Math.max(4, avg)));
    const qualityScale =
      p95 <= this.targetMs * 1.15
        ? 1
        : p95 <= this.targetMs * 1.5
        ? 0.85
        : p95 <= this.targetMs * 2.1
        ? 0.7
        : 0.55;

    return {
      samples: this.filled,
      avgFrameMs: Number(avg.toFixed(1)),
      p95FrameMs: Number(p95.toFixed(1)),
      estimatedFps,
      qualityScale,
    };
  }

  reset(): void {
    this.cursor = 0;
    this.filled = 0;
    this.ring.fill(0);
  }
}

// ============================================================================
// 4. COMMAND PALETTE RECENTS & PINNED FAVORITES PERSISTENCE
// ============================================================================

const RECENT_COMMANDS_KEY = 'trgvc.commandRecents.v1';
const PINNED_COMMANDS_KEY = 'trgvc.commandPinned.v1';
const MAX_RECENT_COMMANDS = 10;

export function loadRecentCommandIds(storage?: Storage): string[] {
  try {
    const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
    if (!store) return [];
    const raw = store.getItem(RECENT_COMMANDS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((id): id is string => typeof id === 'string').slice(0, MAX_RECENT_COMMANDS)
      : [];
  } catch {
    return [];
  }
}

export function recordRecentCommandId(
  commandId: string,
  current: readonly string[],
  storage?: Storage
): string[] {
  const next = [commandId, ...current.filter((id) => id !== commandId)].slice(0, MAX_RECENT_COMMANDS);
  try {
    const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
    store?.setItem(RECENT_COMMANDS_KEY, JSON.stringify(next));
  } catch {
    // ignore quota errors
  }
  return next;
}

export function loadPinnedCommandIds(storage?: Storage): string[] {
  try {
    const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
    if (!store) return [];
    const raw = store.getItem(PINNED_COMMANDS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((id): id is string => typeof id === 'string')
      : [];
  } catch {
    return [];
  }
}

export function togglePinnedCommandId(
  commandId: string,
  current: readonly string[],
  storage?: Storage
): string[] {
  const exists = current.includes(commandId);
  const next = exists ? current.filter((id) => id !== commandId) : [commandId, ...current];
  try {
    const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
    store?.setItem(PINNED_COMMANDS_KEY, JSON.stringify(next));
  } catch {
    // ignore quota errors
  }
  return next;
}

export function prioritizeCommandsByPinsAndRecents(
  commands: readonly StudioCommandItem[],
  pinnedIds: readonly string[],
  recentIds: readonly string[]
): StudioCommandItem[] {
  if (pinnedIds.length === 0 && recentIds.length === 0) return [...commands];
  const pinRank = new Map(pinnedIds.map((id, idx) => [id, idx]));
  const recentRank = new Map(recentIds.map((id, idx) => [id, idx]));

  return [...commands].sort((a, b) => {
    const aPin = pinRank.has(a.id) ? pinRank.get(a.id)! : Number.POSITIVE_INFINITY;
    const bPin = pinRank.has(b.id) ? pinRank.get(b.id)! : Number.POSITIVE_INFINITY;
    if (aPin !== bPin) return aPin - bPin;

    const aRec = recentRank.has(a.id) ? recentRank.get(a.id)! : Number.POSITIVE_INFINITY;
    const bRec = recentRank.has(b.id) ? recentRank.get(b.id)! : Number.POSITIVE_INFINITY;
    if (aRec !== bRec) return aRec - bRec;

    return 0;
  });
}

// ============================================================================
// 5. BATCHED LOCALSTORAGE WRITER (Prevents main-thread jank on slider drag)
// ============================================================================

export interface BatchedStorageWriter {
  schedule: (key: string, value: string) => void;
  flush: () => void;
  pendingCount: () => number;
  cancel: () => void;
}

export function createBatchedStorageWriter(
  delayMs = 240,
  writer?: (key: string, value: string) => void
): BatchedStorageWriter {
  const pending = new Map<string, string>();
  let timer: ReturnType<typeof setTimeout> | null = null;

  const commit = (key: string, value: string) => {
    if (writer) {
      writer(key, value);
      return;
    }
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(key, value);
      }
    } catch {
      // ignore storage quota errors
    }
  };

  const flush = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
    if (pending.size === 0) return;
    pending.forEach((value, key) => commit(key, value));
    pending.clear();
  };

  const schedule = (key: string, value: string) => {
    pending.set(key, value);
    if (timer !== null) clearTimeout(timer);
    timer = setTimeout(flush, delayMs);
  };

  const cancel = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
    pending.clear();
  };

  return {
    schedule,
    flush,
    pendingCount: () => pending.size,
    cancel,
  };
}

// ============================================================================
// 6. PRECOMPUTED TRIGONOMETRIC LUT (Zero-overhead sin/cos for radial shaders)
// ============================================================================

const TRIG_LUT_BITS = 12; // 4096 entries (~0.088 deg resolution)
const TRIG_LUT_SIZE = 1 << TRIG_LUT_BITS;
const TRIG_LUT_MASK = TRIG_LUT_SIZE - 1;
const TWO_PI = Math.PI * 2;
const RAD_TO_LUT = TRIG_LUT_SIZE / TWO_PI;

const sinLut = new Float32Array(TRIG_LUT_SIZE);
const cosLut = new Float32Array(TRIG_LUT_SIZE);

for (let i = 0; i < TRIG_LUT_SIZE; i++) {
  const angle = (i / TRIG_LUT_SIZE) * TWO_PI;
  sinLut[i] = Math.sin(angle);
  cosLut[i] = Math.cos(angle);
}

export function fastSin(radians: number): number {
  const idx = Math.round(radians * RAD_TO_LUT) & TRIG_LUT_MASK;
  return sinLut[idx];
}

export function fastCos(radians: number): number {
  const idx = Math.round(radians * RAD_TO_LUT) & TRIG_LUT_MASK;
  return cosLut[idx];
}

export function getTrigLutInfo(): { entries: number; memoryKb: number } {
  return {
    entries: TRIG_LUT_SIZE,
    memoryKb: Number(((sinLut.byteLength + cosLut.byteLength) / 1024).toFixed(1)),
  };
}

// ============================================================================
// 7. OFFSCREEN CANVAS TEXTURE REGISTRY (Manual GPU texture GC before export)
// ============================================================================

export interface TrackableCanvasTexture {
  width: number;
  height: number;
  getContext?: (contextId: '2d') => { clearRect?: (x: number, y: number, w: number, h: number) => void } | null;
}

interface RegisteredTextureEntry {
  surface: TrackableCanvasTexture;
  label: string;
}

const MAX_REGISTERED_TEXTURES = 256;
const offscreenTextureRegistry = new Map<TrackableCanvasTexture, RegisteredTextureEntry>();

export function registerOffscreenTexture(
  surface: TrackableCanvasTexture | null | undefined,
  label = 'offscreen-texture'
): void {
  if (!surface || typeof surface !== 'object') return;
  if (offscreenTextureRegistry.size >= MAX_REGISTERED_TEXTURES && !offscreenTextureRegistry.has(surface)) {
    const oldest = offscreenTextureRegistry.keys().next().value;
    if (oldest) offscreenTextureRegistry.delete(oldest);
  }
  offscreenTextureRegistry.set(surface, { surface, label });
}

export function unregisterOffscreenTexture(
  surface: TrackableCanvasTexture | null | undefined
): void {
  if (!surface) return;
  offscreenTextureRegistry.delete(surface);
}

export function getOffscreenTextureRegistryStats(): {
  textureCount: number;
  estimatedVramMb: number;
} {
  let totalBytes = 0;
  offscreenTextureRegistry.forEach(({ surface }) => {
    const w = Math.max(0, Number(surface.width) || 0);
    const h = Math.max(0, Number(surface.height) || 0);
    totalBytes += w * h * 4;
  });
  return {
    textureCount: offscreenTextureRegistry.size,
    estimatedVramMb: Number((totalBytes / (1024 * 1024)).toFixed(2)),
  };
}

/**
 * Forces immediate GPU backing-store deallocation on every offscreen canvas
 * texture registered in renderPerfCache by clearing its 2D context and
 * shrinking its backing dimensions to 0x0 (falling back to 1x1).
 */
export function purgeRenderPerfCacheTextures(): {
  releasedTextures: number;
  estimatedReclaimedVramMb: number;
} {
  let releasedTextures = 0;
  let totalBytes = 0;

  offscreenTextureRegistry.forEach(({ surface }) => {
    const w = Math.max(0, Number(surface.width) || 0);
    const h = Math.max(0, Number(surface.height) || 0);
    totalBytes += w * h * 4;
    try {
      if (typeof surface.getContext === 'function' && w > 0 && h > 0) {
        const ctx = surface.getContext('2d');
        ctx?.clearRect?.(0, 0, w, h);
      }
    } catch {
      // Ignore detached or cross-context surfaces
    }
    try {
      surface.width = 0;
      surface.height = 0;
    } catch {
      try {
        surface.width = 1;
        surface.height = 1;
      } catch {
        // Ignore read-only stub surfaces
      }
    }
    releasedTextures += 1;
  });

  offscreenTextureRegistry.clear();

  return {
    releasedTextures,
    estimatedReclaimedVramMb: Number((totalBytes / (1024 * 1024)).toFixed(2)),
  };
}

// ============================================================================
// 8. SHARED LIVE STAGE FRAME PACER & UNIFIED ENGINE SNAPSHOT / FLUSH
// ============================================================================

export const sharedStageFramePacer = new AdaptiveFramePacer(90, 60);

export interface StudioPerfSnapshot {
  colorRgbEntries: number;
  colorRgbaEntries: number;
  colorHitRatePct: number;
  fftPooledBuffers: number;
  fftBuckets: number;
  trigLutEntries: number;
  trigLutKb: number;
  frameSamples: number;
  avgFrameMs: number;
  p95FrameMs: number;
  estimatedFps: number;
  adaptiveQualityScale: number;
  registeredTextures: number;
  estimatedTextureVramMb: number;
}

export function getStudioPerfSnapshot(): StudioPerfSnapshot {
  const color = getColorParseCacheStats();
  const totalLookups = color.rgbHits + color.rgbMisses;
  const hitRate = totalLookups > 0 ? Math.round((color.rgbHits / totalLookups) * 100) : 100;
  const pool = sharedFftScratchPool.stats();
  const trig = getTrigLutInfo();
  const pacer = sharedStageFramePacer.getStats();
  const textures = getOffscreenTextureRegistryStats();

  return {
    colorRgbEntries: color.rgbEntries,
    colorRgbaEntries: color.rgbaEntries,
    colorHitRatePct: hitRate,
    fftPooledBuffers: pool.pooledBuffers,
    fftBuckets: pool.bucketCount,
    trigLutEntries: trig.entries,
    trigLutKb: trig.memoryKb,
    frameSamples: pacer.samples,
    avgFrameMs: pacer.avgFrameMs,
    p95FrameMs: pacer.p95FrameMs,
    estimatedFps: pacer.estimatedFps,
    adaptiveQualityScale: pacer.qualityScale,
    registeredTextures: textures.textureCount,
    estimatedTextureVramMb: textures.estimatedVramMb,
  };
}

/**
 * Clears lightweight JS caches (color parse cache, FFT scratch pool, frame pacer)
 * WITHOUT shrinking or destroying active GPU OffscreenCanvas scratch textures.
 * Safe to invoke periodically mid-render inside active export workers.
 */
export function flushLightweightRenderCaches(): {
  clearedRgb: number;
  clearedRgba: number;
  clearedFftBuffers: number;
  releasedTextures: number;
  estimatedReclaimedVramMb: number;
} {
  const color = getColorParseCacheStats();
  const pool = sharedFftScratchPool.stats();
  clearColorParseCache();
  sharedFftScratchPool.clear();
  sharedStageFramePacer.reset();
  return {
    clearedRgb: color.rgbEntries,
    clearedRgba: color.rgbaEntries,
    clearedFftBuffers: pool.pooledBuffers,
    releasedTextures: 0,
    estimatedReclaimedVramMb: 0,
  };
}

export function flushAllRenderPerfCaches(options?: { purgeTextures?: boolean }): {
  clearedRgb: number;
  clearedRgba: number;
  clearedFftBuffers: number;
  releasedTextures: number;
  estimatedReclaimedVramMb: number;
} {
  const color = getColorParseCacheStats();
  const pool = sharedFftScratchPool.stats();
  const shouldPurgeTextures = options?.purgeTextures !== false;
  const texturePurge = shouldPurgeTextures
    ? purgeRenderPerfCacheTextures()
    : { releasedTextures: 0, estimatedReclaimedVramMb: 0 };
  clearColorParseCache();
  sharedFftScratchPool.clear();
  sharedStageFramePacer.reset();
  return {
    clearedRgb: color.rgbEntries,
    clearedRgba: color.rgbaEntries,
    clearedFftBuffers: pool.pooledBuffers,
    releasedTextures: texturePurge.releasedTextures,
    estimatedReclaimedVramMb: texturePurge.estimatedReclaimedVramMb,
  };
}
