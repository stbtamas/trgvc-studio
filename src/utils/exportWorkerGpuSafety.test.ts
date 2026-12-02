import test from 'node:test';
import assert from 'node:assert/strict';
import {
  flushAllRenderPerfCaches,
  flushLightweightRenderCaches,
  getOffscreenTextureRegistryStats,
  parseHexRgbCached,
  purgeRenderPerfCacheTextures,
  registerOffscreenTexture,
  sharedFftScratchPool,
} from './renderPerfCache';
import {
  applyScreenWideBeatPulseOverlay,
  releaseAllVisualizerEffectBuffers,
  renderVisualizerFrame,
} from './visualizerRenderer';
import { PALETTE_PRESETS } from '../constants/presets';
import {
  createResilientJpegSurfaceEncoder,
  type ExportCanvasSurface,
  type ExportSurfaceBuffer,
} from './gpuAcceleration';
import { DEFAULT_STUDIO_CONFIG } from './inspectorSections';
import { DEFAULT_CINEMA_FX } from './studioCinemaFx';
import type { AudioMetrics, PalettePreset, VisualizerConfig } from '../types';

/**
 * Strict Chromium-compatible OffscreenCanvas test double that throws the EXACT
 * DOMException observed in production whenever drawImage receives a 0x0 surface.
 */
class StrictOffscreenCanvas {
  width: number;
  height: number;
  private ctx2d: StrictOffscreen2DContext;

  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.ctx2d = new StrictOffscreen2DContext(this);
  }

  getContext(type: string) {
    if (type === '2d') return this.ctx2d;
    return null;
  }
}

class StrictOffscreen2DContext {
  canvas: StrictOffscreenCanvas;
  fillStyle: unknown = '#000000';
  strokeStyle: unknown = '#ffffff';
  globalAlpha = 1;
  globalCompositeOperation = 'source-over';
  imageSmoothingEnabled = true;
  filter = 'none';
  lineWidth = 1;
  lineCap = 'butt';
  lineJoin = 'miter';
  shadowBlur = 0;
  shadowColor = 'transparent';
  font = '16px sans-serif';
  textAlign = 'left';
  textBaseline = 'alphabetic';
  drawImageCalls = 0;

  constructor(canvas: StrictOffscreenCanvas) {
    this.canvas = canvas;
  }

  save() {}
  restore() {}
  beginPath() {}
  closePath() {}
  moveTo() {}
  lineTo() {}
  quadraticCurveTo() {}
  bezierCurveTo() {}
  arc() {}
  ellipse() {}
  rect() {}
  roundRect() {}
  clip() {}
  fill() {}
  stroke() {}
  fillRect() {}
  strokeRect() {}
  clearRect() {}
  translate() {}
  rotate() {}
  scale() {}
  setTransform() {}
  setLineDash() {}
  fillText() {}
  strokeText() {}
  measureText(text: string) {
    return { width: text.length * 8 };
  }
  createLinearGradient() {
    return { addColorStop() {} };
  }
  createRadialGradient() {
    return { addColorStop() {} };
  }
  drawImage(source: { width?: number; height?: number; naturalWidth?: number; naturalHeight?: number }) {
    if (!source) {
      throw new Error("Failed to execute 'drawImage' on 'OffscreenCanvasRenderingContext2D': source is null.");
    }
    const w =
      typeof source.naturalWidth === 'number'
        ? source.naturalWidth
        : typeof source.width === 'number'
          ? source.width
          : 1;
    const h =
      typeof source.naturalHeight === 'number'
        ? source.naturalHeight
        : typeof source.height === 'number'
          ? source.height
          : 1;
    if (w <= 0 || h <= 0) {
      throw new Error(
        "Failed to execute 'drawImage' on 'OffscreenCanvasRenderingContext2D': The image argument is an OffscreenCanvas element with a width or height of 0."
      );
    }
    this.drawImageCalls += 1;
  }
}

function createFullEffectsConfig(): VisualizerConfig {
  return {
    ...DEFAULT_STUDIO_CONFIG,
    outerGlowIntensity: 1.1,
    glowBloomEnabled: true,
    glowBloomIntensity: 0.85,
    motionBlurEnabled: true,
    motionBlur: 0.55,
    chromaticAberrationEnabled: true,
    beatPulseOverlayEnabled: true,
    backgroundImage: {
      ...DEFAULT_STUDIO_CONFIG.backgroundImage,
      opacity: 0.85,
      blurPx: 14,
      fit: 'cover',
    },
    cinemaFx: {
      ...DEFAULT_CINEMA_FX,
      mirrorMode: 'mirror-x',
    },
  };
}

const TEST_PALETTE: PalettePreset = PALETTE_PRESETS[0];

function createTestMetrics(frameIdx: number): AudioMetrics {
  const isBeat = frameIdx % 4 === 0;
  return {
    bass: 0.82,
    mid: 0.58,
    treble: 0.45,
    overall: 0.74,
    isBeat,
    beatPulse: isBeat ? 1 : 0.6,
    isKick: isBeat,
    kickPulse: isBeat ? 1 : 0.55,
    estimatedBpm: 128,
    beatPhase: (frameIdx % 4) / 4,
  };
}

test('flushLightweightRenderCaches clears JS caches without shrinking registered OffscreenCanvas textures', () => {
  flushAllRenderPerfCaches();
  const fakeSurface = new StrictOffscreenCanvas(3840, 2160);
  registerOffscreenTexture(fakeSurface, 'test-4k-scratch');
  parseHexRgbCached('#10b981');
  const buf = sharedFftScratchPool.acquire(128);
  sharedFftScratchPool.release(buf);

  const before = getOffscreenTextureRegistryStats();
  assert.equal(before.textureCount, 1);

  const cleared = flushLightweightRenderCaches();
  assert.ok(cleared.clearedRgb >= 1);
  assert.equal(cleared.releasedTextures, 0);
  assert.equal(fakeSurface.width, 3840, 'Lightweight flush must preserve active GPU texture width');
  assert.equal(fakeSurface.height, 2160, 'Lightweight flush must preserve active GPU texture height');
  assert.equal(getOffscreenTextureRegistryStats().textureCount, 1);

  // flushAllRenderPerfCaches({ purgeTextures: false }) also preserves textures
  const softAll = flushAllRenderPerfCaches({ purgeTextures: false });
  assert.equal(softAll.releasedTextures, 0);
  assert.equal(fakeSurface.width, 3840);

  // Full purge still releases textures on explicit teardown
  const full = flushAllRenderPerfCaches();
  assert.equal(full.releasedTextures, 1);
  assert.equal(fakeSurface.width, 0);
  assert.equal(fakeSurface.height, 0);
});

test('Mid-export cache maintenance and hostile 0x0 texture purges never crash renderVisualizerFrame drawImage', () => {
  const prevOffscreen = (globalThis as { OffscreenCanvas?: unknown }).OffscreenCanvas;
  (globalThis as { OffscreenCanvas?: unknown }).OffscreenCanvas = StrictOffscreenCanvas;

  try {
    releaseAllVisualizerEffectBuffers();
    flushAllRenderPerfCaches();

    const width = 1920;
    const height = 1080;
    const outputSurface = new StrictOffscreenCanvas(width, height);
    const outputCtx = outputSurface.getContext('2d')!;
    const bgSurface = new StrictOffscreenCanvas(1920, 1080);
    const peakCaps = new Float32Array(64);
    const freqData = new Uint8Array(512).fill(180);
    const timeData = new Uint8Array(512).fill(140);
    const config = createFullEffectsConfig();

    const renderOne = (frameIdx: number) => {
      const metrics = createTestMetrics(frameIdx);
      renderVisualizerFrame({
        ctx: outputCtx as unknown as OffscreenCanvasRenderingContext2D,
        width,
        height,
        currentTime: frameIdx / 60,
        duration: 180,
        isPlaying: true,
        frequencyData: freqData,
        timeDomainData: timeData,
        metrics,
        config,
        palette: TEST_PALETTE,
        peakCaps,
        sampleRate: 48000,
        backgroundImage: bgSurface as unknown as ImageBitmap,
        cues: [],
      });
      applyScreenWideBeatPulseOverlay(
        outputCtx as unknown as OffscreenCanvasRenderingContext2D,
        width,
        height,
        metrics,
        config,
        peakCaps
      );
    };

    // 1. Render initial frames to populate motion-blur history, outer glow, bloom,
    //    chromatic aberration, blurred background, and beat-pulse scratch textures.
    for (let f = 0; f < 6; f++) {
      renderOne(f);
    }
    const statsBeforeFlush = getOffscreenTextureRegistryStats();
    assert.ok(
      statsBeforeFlush.textureCount >= 5,
      `Expected >= 5 active GPU scratch textures, got ${statsBeforeFlush.textureCount}`
    );
    assert.ok(outputCtx.drawImageCalls > 0);

    // 2. Simulate exportRenderWorker mid-stream cache maintenance (chunk #8 / frame #144):
    //    lightweight flush must keep all scratch textures intact and never throw on next frames.
    flushLightweightRenderCaches();
    assert.equal(getOffscreenTextureRegistryStats().textureCount, statsBeforeFlush.textureCount);
    for (let f = 6; f < 12; f++) {
      assert.doesNotThrow(() => renderOne(f));
    }

    // 3. Hostile regression check: externally shrink EVERY registered scratch OffscreenCanvas
    //    to 0x0 (reproducing the exact condition from the user's 4K diagnostic log crash!).
    //    visualizerRenderer must auto-detect 0x0 surfaces, reallocate cleanly, and NEVER crash.
    const purged = purgeRenderPerfCacheTextures();
    assert.ok(purged.releasedTextures >= 5);
    for (let f = 12; f < 18; f++) {
      assert.doesNotThrow(
        () => renderOne(f),
        `Frame #${f} must recover cleanly after external 0x0 OffscreenCanvas purge`
      );
    }

    releaseAllVisualizerEffectBuffers();
    flushAllRenderPerfCaches();
  } finally {
    if (prevOffscreen === undefined) {
      delete (globalThis as { OffscreenCanvas?: unknown }).OffscreenCanvas;
    } else {
      (globalThis as { OffscreenCanvas?: unknown }).OffscreenCanvas = prevOffscreen;
    }
  }
});

function makeJpegBlob(tag: number[]): Blob {
  return new Blob([new Uint8Array(tag)], { type: 'image/jpeg' });
}

function makeFakeSurfaceBuffer(
  width: number,
  height: number,
  options?: { contextLost?: boolean }
): ExportSurfaceBuffer & { rawSurface: StrictOffscreenCanvas; rawCtx: StrictOffscreen2DContext & { isContextLost: () => boolean } } {
  const rawSurface = new StrictOffscreenCanvas(width, height);
  const rawCtx = rawSurface.getContext('2d')! as StrictOffscreen2DContext & {
    isContextLost: () => boolean;
  };
  let lost = Boolean(options?.contextLost);
  rawCtx.isContextLost = () => lost;
  return {
    surface: rawSurface as unknown as ExportCanvasSurface,
    ctx: rawCtx as unknown as ExportSurfaceBuffer['ctx'],
    rawSurface,
    rawCtx,
  };
}

test('createResilientJpegSurfaceEncoder: fast path encodes directly with zero overhead or fallback', async () => {
  const gpuSlot = makeFakeSurfaceBuffer(3840, 2160);
  let directCalls = 0;
  let readbackAllocated = 0;

  const encoder = createResilientJpegSurfaceEncoder({
    width: 3840,
    height: 2160,
    quality: 0.88,
    retryDelayMs: 0,
    encodeBlob: async (surface) => {
      assert.equal(surface, gpuSlot.surface);
      directCalls += 1;
      return makeJpegBlob([0xff, 0xd8, 0x01, 0xff, 0xd9]);
    },
    createReadbackSurface: (w, h) => {
      readbackAllocated += 1;
      return makeFakeSurfaceBuffer(w, h);
    },
  });

  try {
    const bytes = await encoder.encodeFrameBytes({
      surface: gpuSlot.surface,
      ctx: gpuSlot.ctx,
    });
    assert.deepEqual(Array.from(bytes), [0xff, 0xd8, 0x01, 0xff, 0xd9]);
    assert.equal(directCalls, 1);
    assert.equal(readbackAllocated, 0);
    assert.equal(encoder.getRecoveryCount(), 0);
    assert.equal(encoder.isUsingReadbackFallback(), false);
  } finally {
    encoder.dispose();
  }
});

test('createResilientJpegSurfaceEncoder: recovers from transient "Encoding of the source image has failed." on retry', async () => {
  const gpuSlot = makeFakeSurfaceBuffer(3840, 2160);
  let attempts = 0;

  const encoder = createResilientJpegSurfaceEncoder({
    width: 3840,
    height: 2160,
    quality: 0.88,
    retryDelayMs: 0,
    encodeBlob: async () => {
      attempts += 1;
      if (attempts === 1) {
        throw new Error('Encoding of the source image has failed.');
      }
      return makeJpegBlob([0xff, 0xd8, 0x02, 0xff, 0xd9]);
    },
    createReadbackSurface: (w, h) => makeFakeSurfaceBuffer(w, h),
  });

  try {
    const bytes = await encoder.encodeFrameBytes({
      surface: gpuSlot.surface,
      ctx: gpuSlot.ctx,
    });
    assert.deepEqual(Array.from(bytes), [0xff, 0xd8, 0x02, 0xff, 0xd9]);
    assert.equal(attempts, 2);
    assert.equal(encoder.getRecoveryCount(), 1);
    assert.equal(encoder.isUsingReadbackFallback(), false);
  } finally {
    encoder.dispose();
  }
});

test('createResilientJpegSurfaceEncoder: falls back to CPU readback canvas and engages sticky mode after 2 GPU failures', async () => {
  const gpuSlot = makeFakeSurfaceBuffer(3840, 2160);
  let readbackSlot: ReturnType<typeof makeFakeSurfaceBuffer> | null = null;
  let gpuEncodeAttempts = 0;
  let readbackEncodeAttempts = 0;

  const encoder = createResilientJpegSurfaceEncoder({
    width: 3840,
    height: 2160,
    quality: 0.88,
    retryDelayMs: 0,
    encodeBlob: async (surface) => {
      if (surface === gpuSlot.surface) {
        gpuEncodeAttempts += 1;
        throw new Error('Encoding of the source image has failed.');
      }
      readbackEncodeAttempts += 1;
      return makeJpegBlob([0xff, 0xd8, 0x03, readbackEncodeAttempts, 0xff, 0xd9]);
    },
    createReadbackSurface: (w, h) => {
      readbackSlot = makeFakeSurfaceBuffer(w, h);
      return readbackSlot;
    },
  });

  // Frame 1: GPU fails twice (initial + retry), falls back to CPU readback (consecutiveGpuFailures = 1)
  const frame1 = await encoder.encodeFrameBytes({
    surface: gpuSlot.surface,
    ctx: gpuSlot.ctx,
  });
  assert.equal(frame1[3], 1);
  assert.equal(gpuEncodeAttempts, 2);
  assert.equal(readbackEncodeAttempts, 1);
  assert.equal(encoder.isUsingReadbackFallback(), false);
  assert.equal(readbackSlot!.rawCtx.drawImageCalls, 1);

  // Frame 2: GPU fails twice again -> switches to sticky readback mode (consecutiveGpuFailures = 2)
  const frame2 = await encoder.encodeFrameBytes({
    surface: gpuSlot.surface,
    ctx: gpuSlot.ctx,
  });
  assert.equal(frame2[3], 2);
  assert.equal(gpuEncodeAttempts, 4);
  assert.equal(readbackEncodeAttempts, 2);
  assert.equal(encoder.isUsingReadbackFallback(), true);

  // Frame 3: Sticky mode skips failing GPU convertToBlob completely and goes straight to CPU readback
  const frame3 = await encoder.encodeFrameBytes({
    surface: gpuSlot.surface,
    ctx: gpuSlot.ctx,
  });
  assert.equal(frame3[3], 3);
  assert.equal(gpuEncodeAttempts, 4, 'Sticky readback mode must skip broken GPU convertToBlob');
  assert.equal(readbackEncodeAttempts, 3);
  assert.equal(readbackSlot!.rawCtx.drawImageCalls, 3);

  // dispose() shrinks the reusable readback surface to 0x0 to free memory
  encoder.dispose();
  assert.equal(readbackSlot!.rawSurface.width, 0);
  assert.equal(readbackSlot!.rawSurface.height, 0);
});

test('createResilientJpegSurfaceEncoder: recovers from lost GPU context via recoverAndRerender', async () => {
  const lostGpuSlot = makeFakeSurfaceBuffer(3840, 2160, { contextLost: true });
  const freshGpuSlot = makeFakeSurfaceBuffer(3840, 2160, { contextLost: false });
  let rerenderCalled = 0;

  const encoder = createResilientJpegSurfaceEncoder({
    width: 3840,
    height: 2160,
    quality: 0.88,
    retryDelayMs: 0,
    encodeBlob: async (surface) => {
      assert.notEqual(surface, lostGpuSlot.surface, 'Must never encode a lost GPU surface');
      return makeJpegBlob([0xff, 0xd8, 0x04, 0xff, 0xd9]);
    },
    createReadbackSurface: (w, h) => makeFakeSurfaceBuffer(w, h),
  });

  try {
    const bytes = await encoder.encodeFrameBytes({
      surface: lostGpuSlot.surface,
      ctx: lostGpuSlot.ctx,
      recoverAndRerender: () => {
        rerenderCalled += 1;
        return freshGpuSlot;
      },
    });
    assert.deepEqual(Array.from(bytes), [0xff, 0xd8, 0x04, 0xff, 0xd9]);
    assert.equal(rerenderCalled, 1);
    assert.equal(encoder.getRecoveryCount(), 1);
    assert.equal(encoder.isUsingReadbackFallback(), true);
  } finally {
    encoder.dispose();
  }
});

