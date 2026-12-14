import type { AudioMetrics, LyricCue, PalettePreset, VisualizerConfig } from '../types';
import { formatFrequencyHz } from './audioEffects';
import { computeBackgroundDrawRect, computeBeatBackgroundAlpha } from './backgroundImage';
import { computeBeatFadeEnvelope } from './beatFade';
import {
  clampPulseIntensity,
  computeBeatPulseVisuals,
  computeStrobeFlashVisuals,
  type BeatPulseVisuals,
} from './beatPulseEffect';
import {
  computeBeatPulseOverlayPlan,
  drawBeatPulseOverlayPass,
  getBeatPulseOverlayScratchDims,
  type BeatPulseOverlayScratch,
} from './beatPulseOverlay';
import { formatTrackArtistLabel } from './demoAudio';
import { computeSpectrumFloor, hzToLogPosition } from './frequencyFloor';
import { getLyricRenderTransitions } from './lyrics';
import {
  normalizeVisualizerChanges,
  resolveActiveVisualizerTemplate,
} from './visualizerChanges';
import { normalizeVisualizerOffset } from './visualizerPosition';
import { resolveLyricAnchorCoords } from './lyricPosition';
import { computeLyricShadowParams, normalizeLyricTextAppearance } from './lyricTextAppearance';
import {
  buildClosedRadialSplinePoints,
  computeEmptyCenterApertureRadius,
  EMPTY_CENTER_TEMPLATES,
  sampleSmoothSpectrum,
  traceClosedSmoothLoop,
} from './visualizerSmoothing';
import {
  computeAlignedProxyDimensions,
  computeAlignedShadowBlur,
  computeChromaticAberrationPlan,
  computeDynamicOuterGlow,
  computeGlowBloomPlan,
  computeMotionBlurPlan,
  MOTION_BLUR_LIMITS,
  RENDER_PROXY_LIMITS,
  type ChromaticAberrationPlan,
  type DynamicOuterGlowParams,
  type GlowBloomPlan,
} from './visualizerEffects';
import {
  computeTransitionLayerStates,
  resolveAutoChangeTransition,
  type ActiveTemplateTransition,
  type TransitionLayerTransform,
} from './templateTransition';
import {
  buildBarsWaveformRects,
  buildCircularWaveformPoints,
  buildLineWaveformPoints,
  buildParticleStreamNodes,
  normalizeWaveformStyle,
  sampleWaveformAmplitudes,
} from './waveformStyle';
import type { VisualizerTemplateId, WaveformStyleId } from '../types';
import {
  buildCinemaColorGradeFilter,
  computeBeatCameraMotion,
  drawAmbientParticlesLayer,
  drawAnalogFilmGrainPass,
  drawCinemaLetterboxPass,
  drawCinemaVignettePass,
  drawMirrorSymmetryPass,
  drawStageWatermarkPass,
  drawStudioScanlinesPass,
  normalizeCinemaFx,
} from './studioCinemaFx';
import {
  hexToRgbaCached,
  registerOffscreenTexture,
  unregisterOffscreenTexture,
} from './renderPerfCache';
import {
  computeOpeningFlashAttenuation,
  computeVideoFadeOverlayAlpha,
  drawMusicProgressBarOverlay,
  drawVideoFadeOverlay,
} from './visualizerStagePolish';

const wrapTextCache = new Map<string, string[]>();
const MAX_WRAP_TEXT_CACHE = 256;
const measureTextWidthCache = new Map<string, number>();
const MAX_MEASURE_TEXT_WIDTH_CACHE = 1024;
const activeEffectStreamKeys = new Set<Float32Array>();
const MAX_TRACKED_STREAM_KEYS = 32;

function trackEffectStreamKey(streamKey: Float32Array | undefined): void {
  if (!streamKey) return;
  if (activeEffectStreamKeys.size >= MAX_TRACKED_STREAM_KEYS && !activeEffectStreamKeys.has(streamKey)) {
    const oldest = activeEffectStreamKeys.values().next().value;
    if (oldest) activeEffectStreamKeys.delete(oldest);
  }
  activeEffectStreamKeys.add(streamKey);
}

export type RenderCanvasSurface = HTMLCanvasElement | OffscreenCanvas;
export type Canvas2DContext = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

interface SurfaceSlot {
  surface: RenderCanvasSurface;
  ctx: Canvas2DContext;
}

interface VisualizerEffectBuffers {
  width: number;
  height: number;
  lastTemplate: string;
  lastTime: number;
  frameSurface: RenderCanvasSurface;
  frameCtx: Canvas2DContext;
  /** Ring buffer storing previously rendered visualizer frames (proxy-capped for 4K VRAM parity) */
  historySlots: SurfaceSlot[];
  historyWidth: number;
  historyHeight: number;
  historyHead: number;
  historyCount: number;
  /** Lazily allocated tint buffers for subtle RGB film chromatic aberration (capped <= 1920px) */
  chromaRedSlot?: SurfaceSlot;
  chromaCyanSlot?: SurfaceSlot;
  chromaWidth?: number;
  chromaHeight?: number;
  /** Lazily allocated downscaled buffers for fast FHD/2K/4K outer-glow Gaussian blur passes */
  outerGlowSlot?: { width: number; height: number; slot: SurfaceSlot; downsampleSlot: SurfaceSlot };
  /** Lazily allocated full-resolution scratch surfaces for template-to-template transitions */
  transitionOutSlot?: SurfaceSlot;
  transitionInSlot?: SurfaceSlot;
}

const effectBuffersByStream = new WeakMap<Float32Array, VisualizerEffectBuffers>();

interface BloomPostBuffers {
  width: number;
  height: number;
  downsampleSlot: SurfaceSlot;
  extractSlot: SurfaceSlot;
  blurSlot: SurfaceSlot;
}

const bloomBufferByStream = new WeakMap<Float32Array, BloomPostBuffers>();
const beatPulseOverlayByStream = new WeakMap<Float32Array, BeatPulseOverlayScratch>();

function isSurfaceUsable(
  surface: { width?: number; height?: number } | null | undefined,
  expectedWidth?: number,
  expectedHeight?: number
): boolean {
  if (!surface) return false;
  const w = Number(surface.width);
  const h = Number(surface.height);
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) {
    return false;
  }
  if (typeof expectedWidth === 'number' && w !== expectedWidth) return false;
  if (typeof expectedHeight === 'number' && h !== expectedHeight) return false;
  return true;
}

function isCanvasSourceDrawable(source: unknown): boolean {
  if (!source || typeof source !== 'object') return false;
  const dims = source as {
    width?: number;
    height?: number;
    naturalWidth?: number;
    naturalHeight?: number;
  };
  if (typeof dims.naturalWidth === 'number' && typeof dims.naturalHeight === 'number') {
    return dims.naturalWidth > 0 && dims.naturalHeight > 0;
  }
  if (typeof dims.width === 'number' && typeof dims.height === 'number') {
    return dims.width > 0 && dims.height > 0;
  }
  return true;
}

function getOrCreateBeatPulseOverlayScratch(
  streamKey: Float32Array | undefined,
  width: number,
  height: number
): BeatPulseOverlayScratch | null {
  const dims = getBeatPulseOverlayScratchDims(width, height);
  if (streamKey) {
    const existing = beatPulseOverlayByStream.get(streamKey);
    if (
      existing &&
      existing.width === dims.width &&
      existing.height === dims.height &&
      isSurfaceUsable(existing.redSlot.surface as RenderCanvasSurface, dims.width, dims.height) &&
      isSurfaceUsable(existing.cyanSlot.surface as RenderCanvasSurface, dims.width, dims.height)
    ) {
      return existing;
    }
  }
  const redSlot = createOffscreen2DSurface(dims.width, dims.height, true);
  const cyanSlot = createOffscreen2DSurface(dims.width, dims.height, true);
  if (!redSlot || !cyanSlot) return null;
  const created: BeatPulseOverlayScratch = {
    redSlot,
    cyanSlot,
    width: dims.width,
    height: dims.height,
  };
  if (streamKey) {
    beatPulseOverlayByStream.set(streamKey, created);
    trackEffectStreamKey(streamKey);
  }
  return created;
}

function getOrCreateBloomBuffers(
  streamKey: Float32Array,
  width: number,
  height: number
): BloomPostBuffers | null {
  const existing = bloomBufferByStream.get(streamKey);
  if (
    existing &&
    existing.width === width &&
    existing.height === height &&
    isSurfaceUsable(existing.downsampleSlot.surface, width, height) &&
    isSurfaceUsable(existing.extractSlot.surface, width, height) &&
    isSurfaceUsable(existing.blurSlot.surface, width, height)
  ) {
    return existing;
  }
  const downsampleSlot = createOffscreen2DSurface(width, height);
  const extractSlot = createOffscreen2DSurface(width, height);
  const blurSlot = createOffscreen2DSurface(width, height);
  if (!downsampleSlot || !extractSlot || !blurSlot) return null;
  const created: BloomPostBuffers = { width, height, downsampleSlot, extractSlot, blurSlot };
  bloomBufferByStream.set(streamKey, created);
  trackEffectStreamKey(streamKey);
  return created;
}

interface BlurredBackgroundCache {
  image: RenderBackgroundImage;
  width: number;
  height: number;
  fit: string;
  blurPx: number;
  cacheWidth: number;
  cacheHeight: number;
  slot: SurfaceSlot;
}

const blurredBgCacheByStream = new WeakMap<Float32Array, BlurredBackgroundCache>();

function getOrCreateBlurredBackground(
  streamKey: Float32Array,
  backgroundImage: RenderBackgroundImage,
  bgDims: { width: number; height: number },
  width: number,
  height: number,
  fit: 'cover' | 'contain',
  blurPx: number
): BlurredBackgroundCache | null {
  const existing = blurredBgCacheByStream.get(streamKey);
  if (
    existing &&
    existing.image === backgroundImage &&
    existing.width === width &&
    existing.height === height &&
    existing.fit === fit &&
    existing.blurPx === blurPx &&
    isSurfaceUsable(existing.slot.surface, existing.cacheWidth, existing.cacheHeight)
  ) {
    return existing;
  }

  const proxy = computeAlignedProxyDimensions(
    width,
    height,
    RENDER_PROXY_LIMITS.blurredBackgroundMaxEdge
  );
  const slot = createOffscreen2DSurface(proxy.width, proxy.height);
  if (!slot) return null;

  const drawRect = computeBackgroundDrawRect(
    bgDims.width,
    bgDims.height,
    proxy.width,
    proxy.height,
    fit
  );
  const proxyMinDim = Math.min(proxy.width, proxy.height);
  const scaledBlur = blurPx > 0 ? blurPx * (proxyMinDim / 720) : 0;
  const bleed = fit === 'cover' && scaledBlur > 0 ? scaledBlur * 2 : 0;

  slot.ctx.save();
  slot.ctx.globalCompositeOperation = 'source-over';
  slot.ctx.globalAlpha = 1;
  slot.ctx.clearRect(0, 0, proxy.width, proxy.height);
  slot.ctx.imageSmoothingEnabled = true;
  if (scaledBlur > 0) {
    slot.ctx.filter = `blur(${scaledBlur.toFixed(1)}px)`;
  }
  slot.ctx.drawImage(
    backgroundImage,
    drawRect.sx,
    drawRect.sy,
    drawRect.sw,
    drawRect.sh,
    drawRect.dx - bleed,
    drawRect.dy - bleed,
    drawRect.dw + bleed * 2,
    drawRect.dh + bleed * 2
  );
  slot.ctx.filter = 'none';
  slot.ctx.restore();

  const created: BlurredBackgroundCache = {
    image: backgroundImage,
    width,
    height,
    fit,
    blurPx,
    cacheWidth: proxy.width,
    cacheHeight: proxy.height,
    slot,
  };
  blurredBgCacheByStream.set(streamKey, created);
  trackEffectStreamKey(streamKey);
  return created;
}

function isDrawableCanvasSource(candidate: unknown): candidate is CanvasImageSource {
  if (!candidate || typeof candidate !== 'object') return false;
  if (typeof HTMLCanvasElement !== 'undefined' && candidate instanceof HTMLCanvasElement) {
    return candidate.width > 0 && candidate.height > 0;
  }
  if (typeof OffscreenCanvas !== 'undefined' && candidate instanceof OffscreenCanvas) {
    return candidate.width > 0 && candidate.height > 0;
  }
  return false;
}

function shrinkSurfaceForImmediateGpuRelease(surface: RenderCanvasSurface | undefined): void {
  if (!surface) return;
  unregisterOffscreenTexture(surface);
  try {
    surface.width = 0;
    surface.height = 0;
  } catch {
    try {
      surface.width = 1;
      surface.height = 1;
    } catch {
      // Ignore non-resizable test stubs
    }
  }
}

/**
 * Releases cached OffscreenCanvas scratch buffers (motion-blur history, outer glow,
 * chromatic aberration, glow bloom, and blurred background proxy) associated with a
 * render stream (`peakCaps`). Shrinking OffscreenCanvas surfaces to 0×0 prompts
 * Chromium/Skia to reclaim GPU VRAM immediately—vital before starting 4K exports.
 */
export function releaseVisualizerEffectBuffers(streamKey: Float32Array): void {
  activeEffectStreamKeys.delete(streamKey);
  const fx = effectBuffersByStream.get(streamKey);
  if (fx) {
    shrinkSurfaceForImmediateGpuRelease(fx.frameSurface);
    for (const slot of fx.historySlots) {
      shrinkSurfaceForImmediateGpuRelease(slot.surface);
    }
    fx.historySlots.length = 0;
    fx.historyCount = 0;
    fx.historyHead = 0;
    shrinkSurfaceForImmediateGpuRelease(fx.chromaRedSlot?.surface);
    shrinkSurfaceForImmediateGpuRelease(fx.chromaCyanSlot?.surface);
    shrinkSurfaceForImmediateGpuRelease(fx.outerGlowSlot?.slot.surface);
    shrinkSurfaceForImmediateGpuRelease(fx.outerGlowSlot?.downsampleSlot.surface);
    shrinkSurfaceForImmediateGpuRelease(fx.transitionOutSlot?.surface);
    shrinkSurfaceForImmediateGpuRelease(fx.transitionInSlot?.surface);
    effectBuffersByStream.delete(streamKey);
  }

  const bloom = bloomBufferByStream.get(streamKey);
  if (bloom) {
    shrinkSurfaceForImmediateGpuRelease(bloom.downsampleSlot.surface);
    shrinkSurfaceForImmediateGpuRelease(bloom.extractSlot.surface);
    shrinkSurfaceForImmediateGpuRelease(bloom.blurSlot.surface);
    bloomBufferByStream.delete(streamKey);
  }

  const cachedBg = blurredBgCacheByStream.get(streamKey);
  if (cachedBg) {
    shrinkSurfaceForImmediateGpuRelease(cachedBg.slot.surface);
    blurredBgCacheByStream.delete(streamKey);
  }

  const pulseScratch = beatPulseOverlayByStream.get(streamKey);
  if (pulseScratch) {
    shrinkSurfaceForImmediateGpuRelease(pulseScratch.redSlot.surface as RenderCanvasSurface);
    shrinkSurfaceForImmediateGpuRelease(pulseScratch.cyanSlot.surface as RenderCanvasSurface);
    beatPulseOverlayByStream.delete(streamKey);
  }
}

/**
 * Releases ALL tracked visualizer offscreen effect buffers across all active streams.
 */
export function releaseAllVisualizerEffectBuffers(): number {
  const keys = Array.from(activeEffectStreamKeys);
  for (const key of keys) {
    releaseVisualizerEffectBuffers(key);
  }
  activeEffectStreamKeys.clear();
  return keys.length;
}

/**
 * Clears the cached lyric text line-wrapping cache.
 */
export function clearVisualizerWrapTextCache(): number {
  const count = wrapTextCache.size + measureTextWidthCache.size;
  wrapTextCache.clear();
  measureTextWidthCache.clear();
  return count;
}

function createOffscreen2DSurface(
  width: number,
  height: number,
  alpha = true
): SurfaceSlot | null {
  const contextOptions: CanvasRenderingContext2DSettings = {
    alpha,
    willReadFrequently: false,
    colorSpace: 'srgb',
  };
  try {
    if (typeof OffscreenCanvas !== 'undefined') {
      const surface = new OffscreenCanvas(width, height);
      const ctx = surface.getContext('2d', contextOptions);
      if (ctx) {
        registerOffscreenTexture(surface, 'visualizer-offscreen');
        return { surface, ctx };
      }
    }
    if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
      const surface = document.createElement('canvas');
      surface.width = width;
      surface.height = height;
      const ctx = surface.getContext('2d', contextOptions);
      if (ctx) {
        registerOffscreenTexture(surface, 'visualizer-canvas');
        return { surface, ctx };
      }
    }
  } catch {
    return null;
  }
  return null;
}

function getOrCreateEffectBuffers(
  streamKey: Float32Array,
  width: number,
  height: number,
  templateId: string,
  currentTime: number
): VisualizerEffectBuffers | null {
  const existing = effectBuffersByStream.get(streamKey);
  if (
    existing &&
    existing.width === width &&
    existing.height === height &&
    isSurfaceUsable(existing.frameSurface, width, height)
  ) {
    // Clear stale previous frames when switching templates or scrubbing the timeline
    const timeJump = Math.abs(currentTime - existing.lastTime);
    if (existing.lastTemplate !== templateId || timeJump > 0.35) {
      existing.historyHead = 0;
      existing.historyCount = 0;
    }
    existing.lastTemplate = templateId;
    existing.lastTime = currentTime;
    return existing;
  }

  const frame = createOffscreen2DSurface(width, height);
  if (!frame) return null;

  const historyDims = computeAlignedProxyDimensions(
    width,
    height,
    RENDER_PROXY_LIMITS.motionBlurHistoryMaxEdge
  );

  const created: VisualizerEffectBuffers = {
    width,
    height,
    lastTemplate: templateId,
    lastTime: currentTime,
    frameSurface: frame.surface,
    frameCtx: frame.ctx,
    historySlots: [],
    historyWidth: historyDims.width,
    historyHeight: historyDims.height,
    historyHead: 0,
    historyCount: 0,
  };
  effectBuffersByStream.set(streamKey, created);
  trackEffectStreamKey(streamKey);
  return created;
}

function ensureHistoryCapacity(buffers: VisualizerEffectBuffers, desiredFrames: number): void {
  const target = Math.max(0, Math.min(MOTION_BLUR_LIMITS.maxTrailFrames, desiredFrames));
  // Verify existing ring slots were not externally shrunk to 0x0; replace any invalidated slot
  // and reset history counters so drawImage never touches an empty/zeroed OffscreenCanvas.
  let anySlotReplaced = false;
  for (let i = 0; i < buffers.historySlots.length; i++) {
    if (!isSurfaceUsable(buffers.historySlots[i]?.surface, buffers.historyWidth, buffers.historyHeight)) {
      const fresh = createOffscreen2DSurface(buffers.historyWidth, buffers.historyHeight);
      if (fresh) {
        buffers.historySlots[i] = fresh;
        anySlotReplaced = true;
      } else {
        buffers.historySlots.length = 0;
        buffers.historyHead = 0;
        buffers.historyCount = 0;
        return;
      }
    }
  }
  if (anySlotReplaced) {
    buffers.historyHead = 0;
    buffers.historyCount = 0;
  }
  while (buffers.historySlots.length < target) {
    const slot = createOffscreen2DSurface(buffers.historyWidth, buffers.historyHeight);
    if (!slot) break;
    buffers.historySlots.push(slot);
  }
}

/**
 * Draws an ordered list (oldest -> newest) of previous visualizer frame surfaces
 * onto the target canvas context at semi-transparent alpha levels.
 */
export function drawTrailingPreviousFrames(
  ctx: Canvas2DContext,
  previousFramesOldestToNewest: readonly CanvasImageSource[],
  frameAlphasOldestToNewest: readonly number[],
  layerOpacity: number,
  targetWidth?: number,
  targetHeight?: number
): number {
  const count = Math.min(previousFramesOldestToNewest.length, frameAlphasOldestToNewest.length);
  if (count <= 0 || layerOpacity <= 0.001) return 0;

  const scaleToTarget =
    typeof targetWidth === 'number' &&
    typeof targetHeight === 'number' &&
    targetWidth > 0 &&
    targetHeight > 0;

  ctx.save();
  if (scaleToTarget) {
    ctx.imageSmoothingEnabled = true;
  }
  let drawn = 0;
  for (let i = 0; i < count; i++) {
    const surface = previousFramesOldestToNewest[i];
    if (!isCanvasSourceDrawable(surface)) continue;
    const alpha = Math.max(0, Math.min(1, frameAlphasOldestToNewest[i] * layerOpacity));
    if (alpha <= 0.002) continue;
    ctx.globalAlpha = alpha;
    if (scaleToTarget) {
      ctx.drawImage(surface, 0, 0, targetWidth, targetHeight);
    } else {
      ctx.drawImage(surface, 0, 0);
    }
    drawn += 1;
  }
  ctx.restore();
  return drawn;
}

function ensureChromaticSlots(buffers: VisualizerEffectBuffers): {
  redSlot: SurfaceSlot;
  cyanSlot: SurfaceSlot;
  slotWidth: number;
  slotHeight: number;
} | null {
  const proxy = computeAlignedProxyDimensions(
    buffers.width,
    buffers.height,
    RENDER_PROXY_LIMITS.chromaticMaxEdge
  );
  if (
    !buffers.chromaRedSlot ||
    buffers.chromaWidth !== proxy.width ||
    buffers.chromaHeight !== proxy.height ||
    !isSurfaceUsable(buffers.chromaRedSlot.surface, proxy.width, proxy.height)
  ) {
    const slot = createOffscreen2DSurface(proxy.width, proxy.height);
    if (!slot) return null;
    buffers.chromaRedSlot = slot;
  }
  if (
    !buffers.chromaCyanSlot ||
    buffers.chromaWidth !== proxy.width ||
    buffers.chromaHeight !== proxy.height ||
    !isSurfaceUsable(buffers.chromaCyanSlot.surface, proxy.width, proxy.height)
  ) {
    const slot = createOffscreen2DSurface(proxy.width, proxy.height);
    if (!slot) return null;
    buffers.chromaCyanSlot = slot;
  }
  buffers.chromaWidth = proxy.width;
  buffers.chromaHeight = proxy.height;
  return {
    redSlot: buffers.chromaRedSlot,
    cyanSlot: buffers.chromaCyanSlot,
    slotWidth: proxy.width,
    slotHeight: proxy.height,
  };
}

function ensureOuterGlowSlot(
  buffers: VisualizerEffectBuffers,
  width: number,
  height: number
): { width: number; height: number; slot: SurfaceSlot; downsampleSlot: SurfaceSlot } | null {
  // Align outer glow Gaussian blur to a consistent <= 640px long-edge budget across FHD, 2K, and 4K
  // (16:9 and 9:16), downsampling with filter='none' FIRST so Skia blurs 0.23 MP instead of 8.3 MP.
  const proxy = computeAlignedProxyDimensions(
    width,
    height,
    RENDER_PROXY_LIMITS.outerGlowMaxEdge
  );
  if (!proxy.isDownscaled) return null;
  if (
    buffers.outerGlowSlot &&
    buffers.outerGlowSlot.width === proxy.width &&
    buffers.outerGlowSlot.height === proxy.height &&
    isSurfaceUsable(buffers.outerGlowSlot.slot.surface, proxy.width, proxy.height) &&
    isSurfaceUsable(buffers.outerGlowSlot.downsampleSlot.surface, proxy.width, proxy.height)
  ) {
    return buffers.outerGlowSlot;
  }
  const slot = createOffscreen2DSurface(proxy.width, proxy.height);
  const downsampleSlot = createOffscreen2DSurface(proxy.width, proxy.height);
  if (!slot || !downsampleSlot) return null;
  buffers.outerGlowSlot = { width: proxy.width, height: proxy.height, slot, downsampleSlot };
  return buffers.outerGlowSlot;
}

/**
 * Composites subtle cinema-style crimson-red and cyan-blue optical color fringes
 * slightly offset horizontally around the visualizer frame without affecting background or lyrics.
 */
export function drawChromaticAberrationPass(
  ctx: Canvas2DContext,
  frameSurface: CanvasImageSource,
  width: number,
  height: number,
  plan: ChromaticAberrationPlan,
  layerOpacity: number,
  redSlot: SurfaceSlot,
  cyanSlot: SurfaceSlot,
  slotWidth?: number,
  slotHeight?: number
): boolean {
  if (!plan.enabled || plan.offsetXPx <= 0.05 || layerOpacity <= 0.001) {
    return false;
  }
  if (
    !isCanvasSourceDrawable(frameSurface) ||
    !isCanvasSourceDrawable(redSlot.surface) ||
    !isCanvasSourceDrawable(cyanSlot.surface)
  ) {
    return false;
  }

  const alpha = Math.max(0, Math.min(1, plan.fringeAlpha * layerOpacity));
  if (alpha <= 0.002) return false;

  const sw =
    typeof slotWidth === 'number' && slotWidth > 0 ? slotWidth : width;
  const sh =
    typeof slotHeight === 'number' && slotHeight > 0 ? slotHeight : height;
  const isScaled = sw !== width || sh !== height;

  // Prepare crimson-red optical fringe channel
  redSlot.ctx.save();
  redSlot.ctx.globalCompositeOperation = 'source-over';
  redSlot.ctx.globalAlpha = 1;
  redSlot.ctx.clearRect(0, 0, sw, sh);
  if (isScaled) {
    redSlot.ctx.imageSmoothingEnabled = true;
    redSlot.ctx.drawImage(frameSurface, 0, 0, width, height, 0, 0, sw, sh);
  } else {
    redSlot.ctx.drawImage(frameSurface, 0, 0);
  }
  redSlot.ctx.globalCompositeOperation = 'source-in';
  redSlot.ctx.fillStyle = plan.redTint;
  redSlot.ctx.fillRect(0, 0, sw, sh);
  redSlot.ctx.restore();

  // Prepare cyan-blue optical fringe channel
  cyanSlot.ctx.save();
  cyanSlot.ctx.globalCompositeOperation = 'source-over';
  cyanSlot.ctx.globalAlpha = 1;
  cyanSlot.ctx.clearRect(0, 0, sw, sh);
  if (isScaled) {
    cyanSlot.ctx.imageSmoothingEnabled = true;
    cyanSlot.ctx.drawImage(frameSurface, 0, 0, width, height, 0, 0, sw, sh);
  } else {
    cyanSlot.ctx.drawImage(frameSurface, 0, 0);
  }
  cyanSlot.ctx.globalCompositeOperation = 'source-in';
  cyanSlot.ctx.fillStyle = plan.cyanTint;
  cyanSlot.ctx.fillRect(0, 0, sw, sh);
  cyanSlot.ctx.restore();

  // Composite red shifted left/up and cyan shifted right/down with screen blend for crisp film optics
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.globalAlpha = alpha;
  if (isScaled) {
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(
      redSlot.surface as CanvasImageSource,
      0,
      0,
      sw,
      sh,
      -plan.offsetXPx,
      -plan.offsetYPx,
      width,
      height
    );
    ctx.drawImage(
      cyanSlot.surface as CanvasImageSource,
      0,
      0,
      sw,
      sh,
      plan.offsetXPx,
      plan.offsetYPx,
      width,
      height
    );
  } else {
    ctx.drawImage(redSlot.surface as CanvasImageSource, -plan.offsetXPx, -plan.offsetYPx);
    ctx.drawImage(cyanSlot.surface as CanvasImageSource, plan.offsetXPx, plan.offsetYPx);
  }
  ctx.restore();

  return true;
}

/**
 * Post-processing Glow Bloom pass: extracts the brightest frame highlights onto a
 * downsampled offscreen buffer and runs both Gaussian blur passes inside the downsampled
 * `blurSlot` (<= 480px long edge) before hardware-upscaling onto `ctx` with `filter = 'none'`.
 * This keeps 4K 16:9 bloom cost identical to Full HD instead of running 200px full-4K blurs.
 */
export function drawGlowBloomPostPass(
  ctx: Canvas2DContext,
  sourceFrame: CanvasImageSource,
  width: number,
  height: number,
  plan: GlowBloomPlan,
  bloomSlot: SurfaceSlot,
  blurSlot?: SurfaceSlot,
  downsampleSlot?: SurfaceSlot
): boolean {
  if (!plan.enabled || (plan.coreAlpha <= 0.002 && plan.wideAlpha <= 0.002)) {
    return false;
  }
  if (
    !isCanvasSourceDrawable(sourceFrame) ||
    !isCanvasSourceDrawable(bloomSlot.surface) ||
    (blurSlot && !isCanvasSourceDrawable(blurSlot.surface)) ||
    (downsampleSlot && !isCanvasSourceDrawable(downsampleSlot.surface))
  ) {
    return false;
  }

  const bw = plan.bufferWidth;
  const bh = plan.bufferHeight;

  // 1. Bright-pass highlight extraction on downsampled offscreen buffer.
  // When downsampleSlot is provided, downsample 4K->480p with filter='none' FIRST so Skia runs
  // brightness/contrast/saturate over 0.13 MP instead of 8.3 MP (64x fewer filtered pixels!).
  if (downsampleSlot) {
    downsampleSlot.ctx.save();
    downsampleSlot.ctx.globalCompositeOperation = 'source-over';
    downsampleSlot.ctx.globalAlpha = 1;
    downsampleSlot.ctx.filter = 'none';
    downsampleSlot.ctx.clearRect(0, 0, bw, bh);
    downsampleSlot.ctx.imageSmoothingEnabled = true;
    downsampleSlot.ctx.drawImage(sourceFrame, 0, 0, width, height, 0, 0, bw, bh);
    downsampleSlot.ctx.restore();

    bloomSlot.ctx.save();
    bloomSlot.ctx.globalCompositeOperation = 'source-over';
    bloomSlot.ctx.globalAlpha = 1;
    bloomSlot.ctx.clearRect(0, 0, bw, bh);
    bloomSlot.ctx.imageSmoothingEnabled = true;
    bloomSlot.ctx.filter = plan.brightPassFilter;
    bloomSlot.ctx.drawImage(downsampleSlot.surface as CanvasImageSource, 0, 0, bw, bh);
    bloomSlot.ctx.filter = 'none';
    bloomSlot.ctx.restore();
  } else {
    bloomSlot.ctx.save();
    bloomSlot.ctx.globalCompositeOperation = 'source-over';
    bloomSlot.ctx.globalAlpha = 1;
    bloomSlot.ctx.clearRect(0, 0, bw, bh);
    bloomSlot.ctx.imageSmoothingEnabled = true;
    bloomSlot.ctx.filter = plan.brightPassFilter;
    bloomSlot.ctx.drawImage(sourceFrame, 0, 0, width, height, 0, 0, bw, bh);
    bloomSlot.ctx.filter = 'none';
    bloomSlot.ctx.restore();
  }

  // 2. Dual-stage additive blur compositing (tight high-intensity core + wide ethereal wash)
  if (blurSlot) {
    // Fast resolution-aligned path: run Gaussian blurs on the tiny <=480px scratch buffer,
    // then composite onto the full-resolution canvas with filter = 'none' (pure GPU bilinear blit).
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.globalCompositeOperation = 'lighter';
    ctx.filter = 'none';

    if (plan.coreAlpha > 0.002) {
      blurSlot.ctx.save();
      blurSlot.ctx.globalCompositeOperation = 'source-over';
      blurSlot.ctx.globalAlpha = 1;
      blurSlot.ctx.clearRect(0, 0, bw, bh);
      blurSlot.ctx.imageSmoothingEnabled = true;
      blurSlot.ctx.filter = `blur(${plan.coreBufferBlurPx.toFixed(1)}px)`;
      blurSlot.ctx.drawImage(bloomSlot.surface as CanvasImageSource, 0, 0, bw, bh);
      blurSlot.ctx.filter = 'none';
      blurSlot.ctx.restore();

      ctx.globalAlpha = plan.coreAlpha;
      ctx.drawImage(blurSlot.surface as CanvasImageSource, 0, 0, bw, bh, 0, 0, width, height);
    }

    if (plan.wideAlpha > 0.002) {
      blurSlot.ctx.save();
      blurSlot.ctx.globalCompositeOperation = 'source-over';
      blurSlot.ctx.globalAlpha = 1;
      blurSlot.ctx.clearRect(0, 0, bw, bh);
      blurSlot.ctx.imageSmoothingEnabled = true;
      blurSlot.ctx.filter = `blur(${plan.wideBufferBlurPx.toFixed(1)}px)`;
      blurSlot.ctx.drawImage(bloomSlot.surface as CanvasImageSource, 0, 0, bw, bh);
      blurSlot.ctx.filter = 'none';
      blurSlot.ctx.restore();

      ctx.globalAlpha = plan.wideAlpha;
      ctx.drawImage(blurSlot.surface as CanvasImageSource, 0, 0, bw, bh, 0, 0, width, height);
    }

    ctx.restore();
    return true;
  }

  // Legacy single-buffer fallback (used only when caller omits blurSlot)
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.globalCompositeOperation = 'lighter';

  if (plan.coreAlpha > 0.002) {
    ctx.globalAlpha = plan.coreAlpha;
    ctx.filter = `blur(${plan.coreBlurPx.toFixed(1)}px)`;
    ctx.drawImage(bloomSlot.surface as CanvasImageSource, 0, 0, bw, bh, 0, 0, width, height);
  }

  if (plan.wideAlpha > 0.002) {
    ctx.globalAlpha = plan.wideAlpha;
    ctx.filter = `blur(${plan.wideBlurPx.toFixed(1)}px)`;
    ctx.drawImage(bloomSlot.surface as CanvasImageSource, 0, 0, bw, bh, 0, 0, width, height);
  }

  ctx.filter = 'none';
  ctx.restore();

  return true;
}

function drawBreathingOuterCorona(
  ctx: Canvas2DContext,
  width: number,
  height: number,
  visCx: number,
  visCy: number,
  minDim: number,
  activeTemplate: VisualizerConfig['template'],
  outerGlow: DynamicOuterGlowParams,
  metrics: AudioMetrics,
  palette: PalettePreset,
  scaleFactor: number
): void {
  if (!outerGlow.enabled || outerGlow.haloAlpha <= 0.002) return;

  const isEmptyCenter = EMPTY_CENTER_TEMPLATES.has(activeTemplate);
  const scaledRadius = Math.max(
    minDim * 0.2,
    outerGlow.haloRadiusPx * Math.max(0.65, Math.min(1.65, scaleFactor))
  );

  ctx.save();
  ctx.globalCompositeOperation = 'screen';

  if (isEmptyCenter) {
    // Hollow ring-hugging breathing corona so the empty center stays crystal-clear
    const aperture =
      computeEmptyCenterApertureRadius(minDim, activeTemplate, metrics.beatPulse) *
      Math.max(0.5, scaleFactor);
    const innerClear = Math.max(2, aperture * 0.78);
    const outerReach = Math.max(innerClear + minDim * 0.14, scaledRadius * 1.12);
    const corona = ctx.createRadialGradient(visCx, visCy, innerClear, visCx, visCy, outerReach);
    const peakStop = Math.min(0.45, Math.max(0.14, (aperture * 0.36) / (outerReach - innerClear)));
    corona.addColorStop(0, 'rgba(0,0,0,0)');
    corona.addColorStop(peakStop * 0.55, hexToRgba(palette.primary, outerGlow.haloAlpha * 0.38));
    corona.addColorStop(peakStop, hexToRgba(palette.primary, outerGlow.haloAlpha * 0.92));
    corona.addColorStop(Math.min(0.82, peakStop + 0.32), hexToRgba(palette.secondary, outerGlow.haloAlpha * 0.42));
    corona.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = corona;
    ctx.fillRect(0, 0, width, height);
  } else {
    const corona = ctx.createRadialGradient(visCx, visCy, minDim * 0.03, visCx, visCy, scaledRadius);
    corona.addColorStop(0, hexToRgba(palette.primary, outerGlow.haloAlpha * 0.85));
    corona.addColorStop(0.42, hexToRgba(palette.secondary, outerGlow.haloAlpha * 0.48));
    corona.addColorStop(0.75, hexToRgba(palette.primary, outerGlow.haloAlpha * 0.16));
    corona.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = corona;
    ctx.fillRect(0, 0, width, height);
  }

  ctx.restore();
}

export type RenderBackgroundImage = HTMLImageElement | ImageBitmap;

export interface RenderFrameParams {
  ctx: Canvas2DContext;
  width: number;
  height: number;
  currentTime: number;
  duration: number;
  isPlaying: boolean;
  frequencyData: Uint8Array;
  timeDomainData: Uint8Array;
  metrics: AudioMetrics;
  config: VisualizerConfig;
  palette: PalettePreset;
  peakCaps: Float32Array;
  sampleRate?: number;
  backgroundImage?: RenderBackgroundImage | null;
  cues?: LyricCue[];
  activeTransition?: ActiveTemplateTransition | null;
}

function getBackgroundImageDimensions(
  image: RenderBackgroundImage | null | undefined
): { width: number; height: number } | null {
  if (!image) return null;
  if ('naturalWidth' in image) {
    if (!image.complete || image.naturalWidth <= 0 || image.naturalHeight <= 0) return null;
    return { width: image.naturalWidth, height: image.naturalHeight };
  }
  if (image.width > 0 && image.height > 0) {
    return { width: image.width, height: image.height };
  }
  return null;
}

function hexToRgba(hex: string, alpha: number): string {
  return hexToRgbaCached(hex, alpha);
}

function measureTextWidthCached(ctx: Canvas2DContext, text: string): number {
  const letterSpacing = (ctx as Canvas2DContext & { letterSpacing?: string }).letterSpacing ?? '0px';
  const cacheKey = `${ctx.font}|${letterSpacing}|${text}`;
  const cached = measureTextWidthCache.get(cacheKey);
  if (cached !== undefined) return cached;
  const width = ctx.measureText(text).width;
  if (measureTextWidthCache.size >= MAX_MEASURE_TEXT_WIDTH_CACHE) {
    const oldest = measureTextWidthCache.keys().next().value;
    if (oldest !== undefined) measureTextWidthCache.delete(oldest);
  }
  measureTextWidthCache.set(cacheKey, width);
  return width;
}

function wrapTextLines(
  ctx: Canvas2DContext,
  text: string,
  maxWidth: number
): string[] {
  const cacheKey = `${ctx.font}|${Math.round(maxWidth)}|${text}`;
  const cached = wrapTextCache.get(cacheKey);
  if (cached) return cached;

  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
    }
  }
  lines.push(current);

  if (wrapTextCache.size >= MAX_WRAP_TEXT_CACHE) {
    const oldest = wrapTextCache.keys().next().value;
    if (oldest !== undefined) wrapTextCache.delete(oldest);
  }
  wrapTextCache.set(cacheKey, lines);
  return lines;
}

export function renderVisualizerFrame(params: RenderFrameParams): void {
  const {
    ctx,
    width,
    height,
    currentTime,
    isPlaying,
    frequencyData,
    timeDomainData,
    metrics,
    config,
    palette,
    peakCaps,
    sampleRate = 48000,
    backgroundImage = null,
    cues = [],
    activeTransition = null,
  } = params;

  const minDim = Math.min(width, height);
  const offset = normalizeVisualizerOffset(config.visualizerOffset);
  const offsetPxX = offset.x * width;
  const offsetPxY = offset.y * height;
  const cx = width / 2;
  const cy = config.lyricPosition === 'top' ? height * 0.54 : height * 0.47;
  const visCx = cx + offsetPxX;
  const visCy = cy + offsetPxY;

  // 1. Background Canvas + Optional Uploaded Picture + Subtle Beat-Reactive Ambient Glow
  ctx.fillStyle = palette.background;
  ctx.fillRect(0, 0, width, height);

  const pulseIntensity = clampPulseIntensity(config.pulseIntensity);
  const bgDims = getBackgroundImageDimensions(backgroundImage);
  const hasLoadedImage = Boolean(bgDims);

  if (hasLoadedImage && backgroundImage && bgDims) {
    const { opacity, blurPx, fit } = config.backgroundImage;
    const drawRect = computeBackgroundDrawRect(
      bgDims.width,
      bgDims.height,
      width,
      height,
      fit
    );

    if (drawRect.dw > 0 && drawRect.dh > 0) {
      ctx.save();
      ctx.globalAlpha = computeBeatBackgroundAlpha(opacity, metrics, pulseIntensity);
      const cachedBlurred =
        blurPx > 0
          ? getOrCreateBlurredBackground(
              peakCaps,
              backgroundImage,
              bgDims,
              width,
              height,
              fit,
              blurPx
            )
          : null;
      if (cachedBlurred) {
        // Static blurred background cached once per export worker: zero per-frame 4K Gaussian blur!
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(
          cachedBlurred.slot.surface as CanvasImageSource,
          0,
          0,
          cachedBlurred.cacheWidth,
          cachedBlurred.cacheHeight,
          0,
          0,
          width,
          height
        );
      } else {
        const scaledBlur = blurPx > 0 ? blurPx * (minDim / 720) : 0;
        if (scaledBlur > 0) {
          ctx.filter = `blur(${scaledBlur.toFixed(1)}px)`;
        }
        // Expand cover draw slightly when blurred so edge pixels don't bleed inward
        const bleed = fit === 'cover' && scaledBlur > 0 ? scaledBlur * 2 : 0;
        ctx.drawImage(
          backgroundImage,
          drawRect.sx,
          drawRect.sy,
          drawRect.sw,
          drawRect.sh,
          drawRect.dx - bleed,
          drawRect.dy - bleed,
          drawRect.dw + bleed * 2,
          drawRect.dh + bleed * 2
        );
      }
      ctx.restore();

      // Measured contrast scrim so visualizer templates & lyrics stay legible over photos
      const scrim = ctx.createRadialGradient(cx, cy, minDim * 0.1, cx, cy, Math.max(width, height) * 0.72);
      scrim.addColorStop(0, hexToRgba(palette.background, 0.22));
      scrim.addColorStop(1, hexToRgba(palette.background, 0.58));
      ctx.fillStyle = scrim;
      ctx.fillRect(0, 0, width, height);
    }
  }
  // Opening flash attenuation guard (smoothly prevents frame-0 glow/flash bursts when enabled)
  const openingFlashFactor = computeOpeningFlashAttenuation(
    currentTime,
    isPlaying,
    config.cleanOpeningGuard !== false
  );
  const flashGuardedMetrics: AudioMetrics =
    openingFlashFactor >= 0.999
      ? metrics
      : {
          ...metrics,
          isBeat: false,
          isKick: false,
          beatPulse: metrics.beatPulse * openingFlashFactor,
          kickPulse: (metrics.kickPulse ?? metrics.beatPulse) * openingFlashFactor,
        };
  const ambientGlowEase = 0.35 + 0.65 * openingFlashFactor;

  const glowRadius =
    minDim * (0.48 + metrics.bass * 0.16 + flashGuardedMetrics.beatPulse * 0.08 * pulseIntensity);
  const bgGrad = ctx.createRadialGradient(visCx, visCy, minDim * 0.04, visCx, visCy, glowRadius);
  bgGrad.addColorStop(
    0,
    hexToRgba(
      palette.primary,
      ((hasLoadedImage ? 0.18 : 0.14) + flashGuardedMetrics.beatPulse * 0.14 * pulseIntensity) *
        ambientGlowEase
    )
  );
  bgGrad.addColorStop(0.55, hexToRgba(palette.surface, hasLoadedImage ? 0.1 : 0.25));
  bgGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // Subtle studio grid hairline for depth
  ctx.strokeStyle = hasLoadedImage ? 'rgba(255,255,255,0.02)' : 'rgba(255,255,255,0.03)';
  ctx.lineWidth = 1;
  const gridStep = Math.round(minDim / 10);
  ctx.beginPath();
  for (let x = gridStep; x < width; x += gridStep) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
  }
  for (let y = gridStep; y < height; y += gridStep) {
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
  }
  ctx.stroke();

  // Gentle idle animation fallback when paused so templates remain visually expressive
  const idleWave = isPlaying ? 0 : 0.18 + Math.sin(currentTime * 1.4 + performance.now() * 0.002) * 0.06;

  // Studio Cinema FX & Optics configuration
  const cinemaFx = normalizeCinemaFx(config.cinemaFx);

  // Beat pulse computed directly from AudioMetrics (isBeat / beatPulse) & Pulse Intensity
  const beatPulseVisuals = computeBeatPulseVisuals(flashGuardedMetrics, pulseIntensity);
  if (beatPulseVisuals.active) {
    drawBeatPulseBloom(ctx, width, height, visCx, visCy, minDim, beatPulseVisuals, palette);
  }

  const visChanges = normalizeVisualizerChanges(config.visualizerChanges);
  const beatFadeEnv = computeBeatFadeEnvelope({
    config: config.beatFade,
    metrics,
    cues,
    currentTime,
  });
  const effectiveVisOpacity = Number(
    (visChanges.opacity * beatFadeEnv.visualOpacityMultiplier).toFixed(4)
  );
  const effectiveBpm = config.bpmOverride ?? metrics.estimatedBpm;
  const activeTemplate = resolveActiveVisualizerTemplate(
    config.template,
    visChanges.autoChangeMode,
    currentTime,
    effectiveBpm,
    config.beatPhaseOffsetMs
  );

  // Ambient floating dust / starfield particles behind visualizer (respects open-center aperture)
  if (cinemaFx.ambientParticles > 0.01) {
    const clearRadius = EMPTY_CENTER_TEMPLATES.has(activeTemplate)
      ? computeEmptyCenterApertureRadius(minDim, activeTemplate, metrics.beatPulse) *
        Math.max(0.65, visChanges.scale)
      : 0;
    drawAmbientParticlesLayer(
      ctx,
      width,
      height,
      currentTime,
      metrics,
      palette,
      cinemaFx.ambientParticles,
      clearRadius > 0 ? { cx: visCx, cy: visCy, radius: clearRadius } : null
    );
  }

  const cameraMotion = computeBeatCameraMotion(cinemaFx, metrics, minDim, currentTime);
  const colorGradeFilter = buildCinemaColorGradeFilter(cinemaFx);

  // Resolve active transition: explicit live manual switch takes precedence,
  // otherwise deterministically compute Auto-Switch boundary transitions (works in 4K exports too).
  const autoTransition = resolveAutoChangeTransition({
    baseTemplate: config.template,
    autoChangeMode: visChanges.autoChangeMode,
    currentTimeSec: currentTime,
    bpm: effectiveBpm,
    beatPhaseOffsetMs: config.beatPhaseOffsetMs,
    transition: config.templateTransition,
  });
  const resolvedTransition =
    activeTransition &&
    activeTransition.type !== 'none' &&
    activeTransition.fromTemplate !== activeTransition.toTemplate &&
    activeTransition.progress > 0 &&
    activeTransition.progress < 1
      ? activeTransition
      : autoTransition;
  const transitionPlan = resolvedTransition
    ? computeTransitionLayerStates(
        resolvedTransition.type,
        resolvedTransition.progress,
        width,
        height,
        resolvedTransition.direction ?? 1
      )
    : null;
  const hasActiveTransition = Boolean(resolvedTransition && transitionPlan?.active);

  // Beat-reactive breathing outer glow & isolated visualizer motion blur plan
  const outerGlow = computeDynamicOuterGlow(
    config.outerGlowIntensity,
    metrics,
    minDim,
    currentTime
  );
  const motionBlurPlan = computeMotionBlurPlan(
    config.motionBlur,
    metrics,
    config.motionBlurEnabled !== false
  );
  const chromaticPlan = computeChromaticAberrationPlan(
    Boolean(config.chromaticAberrationEnabled),
    metrics,
    minDim
  );

  // Ambient breathing outer glow corona (respects empty-center aperture)
  if (outerGlow.enabled) {
    drawBreathingOuterCorona(
      ctx,
      width,
      height,
      visCx,
      visCy,
      minDim,
      activeTemplate,
      outerGlow,
      metrics,
      palette,
      visChanges.scale
    );
  }

  const waveformStyle = normalizeWaveformStyle(config.waveformStyle);
  const templateCacheKey = hasActiveTransition && resolvedTransition
    ? `${resolvedTransition.fromTemplate}->${resolvedTransition.toTemplate}:${waveformStyle}`
    : `${activeTemplate}:${waveformStyle}`;

  const drawTemplateToContext = (
    targetCtx: Canvas2DContext,
    templateId: VisualizerTemplateId
  ) => {
    targetCtx.save();
    targetCtx.translate(visCx + cameraMotion.offsetX, visCy + cameraMotion.offsetY);
    if (visChanges.rotationDeg !== 0) {
      targetCtx.rotate((visChanges.rotationDeg * Math.PI) / 180);
    }
    const combinedScale = visChanges.scale * cameraMotion.scale;
    if (Math.abs(combinedScale - 1) > 0.0005) {
      targetCtx.scale(combinedScale, combinedScale);
    }
    targetCtx.translate(-cx, -cy);

    // When an explicit Waveform Style is active, render the selected template softly as
    // atmospheric backing while the chosen Waveform Style renders audio amplitude front-and-center.
    const prevTemplateAlpha = targetCtx.globalAlpha;
    if (waveformStyle !== 'auto') {
      targetCtx.globalAlpha = prevTemplateAlpha * 0.24;
    }

    switch (templateId) {
      case 'radial-pulse':
        drawRadialPulse(targetCtx, cx, cy, minDim, currentTime, frequencyData, metrics, palette, idleWave);
        break;
      case 'spectrum-bars':
        drawSpectrumBars(targetCtx, width, height, minDim, frequencyData, metrics, palette, peakCaps, idleWave);
        break;
      case 'waveform-horizon':
        drawWaveformHorizon(targetCtx, width, height, cy, minDim, frequencyData, timeDomainData, metrics, palette, idleWave);
        break;
      case 'kinetic-vinyl':
        drawKineticVinyl(targetCtx, cx, cy, minDim, currentTime, frequencyData, metrics, config, palette, idleWave);
        break;
      case 'neon-wave':
        drawNeonWave(targetCtx, width, height, cy, minDim, currentTime, frequencyData, metrics, palette, idleWave);
        break;
      case 'orbit-particles':
        drawOrbitParticles(targetCtx, cx, cy, minDim, currentTime, frequencyData, metrics, palette, idleWave);
        break;
      case 'mirror-matrix':
        drawMirrorMatrix(targetCtx, width, height, cy, minDim, frequencyData, metrics, palette, idleWave);
        break;
      case 'tunnel-rings':
        drawDepthTunnel(targetCtx, cx, cy, minDim, currentTime, frequencyData, metrics, palette, idleWave);
        break;
      case 'filter-floor':
        drawFilterFloor(
          targetCtx,
          width,
          height,
          minDim,
          currentTime,
          frequencyData,
          sampleRate,
          metrics,
          config,
          palette,
          peakCaps,
          idleWave
        );
        break;
      case 'silk-aurora':
        drawSilkAurora(targetCtx, width, height, cy, minDim, currentTime, frequencyData, metrics, palette, idleWave);
        break;
      case 'halo-eclipse':
        drawHaloEclipse(targetCtx, cx, cy, minDim, currentTime, frequencyData, metrics, palette, idleWave);
        break;
      case 'harmonic-bars':
        drawHarmonicBars(targetCtx, width, height, cy, minDim, currentTime, frequencyData, metrics, palette, peakCaps, idleWave);
        break;
      case 'prism-crest':
        drawPrismCrest(targetCtx, width, height, minDim, currentTime, frequencyData, metrics, palette, idleWave);
        break;
      case 'starfield-ring':
        drawStarfieldRing(targetCtx, cx, cy, minDim, currentTime, frequencyData, metrics, palette, idleWave);
        break;
      case 'cyber-grid':
        drawCyberGrid(targetCtx, width, height, cy, minDim, currentTime, frequencyData, metrics, palette, idleWave);
        break;
      case 'dna-helix':
        drawDnaHelix(targetCtx, width, height, cy, minDim, currentTime, frequencyData, metrics, palette, idleWave);
        break;
      case 'liquid-orb':
        drawLiquidOrb(targetCtx, cx, cy, minDim, currentTime, frequencyData, metrics, palette, idleWave);
        break;
      case 'poly-mandala':
        drawPolyMandala(targetCtx, cx, cy, minDim, currentTime, frequencyData, metrics, palette, idleWave);
        break;
      case 'mirror-horizon':
        drawMirrorHorizon(targetCtx, width, height, cy, minDim, currentTime, frequencyData, metrics, palette, peakCaps, idleWave);
        break;
      case 'liquid-halo':
        drawLiquidHalo(targetCtx, cx, cy, minDim, currentTime, frequencyData, metrics, palette, idleWave);
        break;
      case 'studio-vu-bars':
        drawStudioVuBars(targetCtx, width, height, cy, minDim, currentTime, frequencyData, metrics, palette, peakCaps, idleWave);
        break;
    }

    if (waveformStyle !== 'auto') {
      targetCtx.globalAlpha = prevTemplateAlpha;
      drawWaveformStyleLayer(
        targetCtx,
        waveformStyle,
        width,
        height,
        cx,
        cy,
        minDim,
        currentTime,
        frequencyData,
        timeDomainData,
        metrics,
        palette,
        idleWave
      );
    }

    targetCtx.restore();
  };

  const compositeLayerTransform = (
    targetCtx: Canvas2DContext,
    source: CanvasImageSource,
    layer: TransitionLayerTransform,
    baseAlpha: number
  ) => {
    const finalAlpha = Math.max(0, Math.min(1, baseAlpha * layer.alpha));
    if (finalAlpha <= 0.002 || !isCanvasSourceDrawable(source)) return;
    targetCtx.save();
    targetCtx.globalAlpha = finalAlpha;
    targetCtx.translate(visCx + layer.translateX, visCy + layer.translateY);
    if (Math.abs(layer.scale - 1) > 0.0005) {
      targetCtx.scale(layer.scale, layer.scale);
    }
    targetCtx.translate(-visCx, -visCy);
    targetCtx.drawImage(source, 0, 0, width, height);
    targetCtx.restore();
  };

  const drawTransformedTemplateDirect = (
    targetCtx: Canvas2DContext,
    templateId: VisualizerTemplateId,
    layer: TransitionLayerTransform,
    baseAlpha: number
  ) => {
    const finalAlpha = Math.max(0, Math.min(1, baseAlpha * layer.alpha));
    if (finalAlpha <= 0.002) return;
    targetCtx.save();
    targetCtx.globalAlpha = finalAlpha;
    targetCtx.translate(visCx + layer.translateX, visCy + layer.translateY);
    if (Math.abs(layer.scale - 1) > 0.0005) {
      targetCtx.scale(layer.scale, layer.scale);
    }
    targetCtx.translate(-visCx, -visCy);
    drawTemplateToContext(targetCtx, templateId);
    targetCtx.restore();
  };

  // 2. Render Audio Visualizer Template with Isolated Motion Blur Trails, Outer Glow, Mirror & Film Chromatic Aberration
  const useOffscreenFx =
    (outerGlow.enabled ||
      motionBlurPlan.enabled ||
      chromaticPlan.enabled ||
      hasActiveTransition ||
      cinemaFx.mirrorMode !== 'off') &&
    typeof ctx.drawImage === 'function';
  const buffers = useOffscreenFx
    ? getOrCreateEffectBuffers(peakCaps, width, height, templateCacheKey, currentTime)
    : null;

  if (buffers) {
    const { frameSurface, frameCtx } = buffers;
    frameCtx.clearRect(0, 0, width, height);

    if (hasActiveTransition && resolvedTransition && transitionPlan) {
      // Lazily allocate dual scratch buffers for crisp offscreen fade/zoom/slide compositing
      if (
        !buffers.transitionOutSlot ||
        buffers.transitionOutSlot.surface.width !== width ||
        buffers.transitionOutSlot.surface.height !== height
      ) {
        buffers.transitionOutSlot = createOffscreen2DSurface(width, height) ?? undefined;
      }
      if (
        !buffers.transitionInSlot ||
        buffers.transitionInSlot.surface.width !== width ||
        buffers.transitionInSlot.surface.height !== height
      ) {
        buffers.transitionInSlot = createOffscreen2DSurface(width, height) ?? undefined;
      }

      if (buffers.transitionOutSlot && buffers.transitionInSlot) {
        if (transitionPlan.outgoing.alpha > 0.002) {
          buffers.transitionOutSlot.ctx.clearRect(0, 0, width, height);
          drawTemplateToContext(buffers.transitionOutSlot.ctx, resolvedTransition.fromTemplate);
          compositeLayerTransform(
            frameCtx,
            buffers.transitionOutSlot.surface as CanvasImageSource,
            transitionPlan.outgoing,
            1
          );
        }
        if (transitionPlan.incoming.alpha > 0.002) {
          buffers.transitionInSlot.ctx.clearRect(0, 0, width, height);
          drawTemplateToContext(buffers.transitionInSlot.ctx, resolvedTransition.toTemplate);
          compositeLayerTransform(
            frameCtx,
            buffers.transitionInSlot.surface as CanvasImageSource,
            transitionPlan.incoming,
            1
          );
        }
      } else {
        drawTransformedTemplateDirect(frameCtx, resolvedTransition.fromTemplate, transitionPlan.outgoing, 1);
        drawTransformedTemplateDirect(frameCtx, resolvedTransition.toTemplate, transitionPlan.incoming, 1);
      }
    } else {
      // Release dual transition scratch surfaces immediately after the transition settles
      // so steady-state 1080p/4K frames keep zero extra offscreen VRAM overhead.
      if (buffers.transitionOutSlot) {
        buffers.transitionOutSlot.surface.width = 1;
        buffers.transitionOutSlot.surface.height = 1;
        buffers.transitionOutSlot = undefined;
      }
      if (buffers.transitionInSlot) {
        buffers.transitionInSlot.surface.width = 1;
        buffers.transitionInSlot.surface.height = 1;
        buffers.transitionInSlot = undefined;
      }
      drawTemplateToContext(frameCtx, activeTemplate);
    }

    ctx.save();
    ctx.globalAlpha = effectiveVisOpacity;

    // Motion Blur trailing frame effect: draw semi-transparent previous frames on the canvas
    // (paused during template-to-template transitions to avoid smearing outgoing shapes into incoming ones)
    if (motionBlurPlan.enabled && motionBlurPlan.frameCount > 0 && !hasActiveTransition) {
      ensureHistoryCapacity(buffers, motionBlurPlan.frameCount);
      const slotCap = buffers.historySlots.length;
      const availablePrev = Math.min(buffers.historyCount, motionBlurPlan.frameCount, slotCap);

      if (availablePrev > 0) {
        // Collect previous frames ordered oldest -> newest so newer trails layer smoothly above older ones
        const orderedSurfaces: CanvasImageSource[] = [];
        for (let offsetIdx = availablePrev; offsetIdx >= 1; offsetIdx--) {
          const slotIdx = (buffers.historyHead - offsetIdx + slotCap) % slotCap;
          orderedSurfaces.push(buffers.historySlots[slotIdx].surface as CanvasImageSource);
        }
        const alignedAlphas = motionBlurPlan.frameAlphas.slice(
          motionBlurPlan.frameAlphas.length - availablePrev
        );
        const isProxyHistory = buffers.historyWidth !== width || buffers.historyHeight !== height;
        drawTrailingPreviousFrames(
          ctx,
          orderedSurfaces,
          alignedAlphas,
          effectiveVisOpacity,
          isProxyHistory ? width : undefined,
          isProxyHistory ? height : undefined
        );
      }

      // Record the current visualizer frame into the next ring-buffer slot for subsequent frames
      if (slotCap > 0) {
        const writeSlot = buffers.historySlots[buffers.historyHead % slotCap];
        writeSlot.ctx.clearRect(0, 0, buffers.historyWidth, buffers.historyHeight);
        if (buffers.historyWidth !== width || buffers.historyHeight !== height) {
          writeSlot.ctx.imageSmoothingEnabled = true;
          writeSlot.ctx.drawImage(
            frameSurface as CanvasImageSource,
            0,
            0,
            width,
            height,
            0,
            0,
            buffers.historyWidth,
            buffers.historyHeight
          );
        } else {
          writeSlot.ctx.drawImage(frameSurface as CanvasImageSource, 0, 0);
        }
        buffers.historyHead = (buffers.historyHead + 1) % slotCap;
        buffers.historyCount = Math.min(slotCap, buffers.historyCount + 1);
      }
    } else {
      // Clear stored history when motion blur is toggled off or during a template transition
      buffers.historyHead = 0;
      buffers.historyCount = 0;
    }

    // Dynamic beat-reactive breathing outer glow bloom pass
    if (outerGlow.enabled) {
      const glowProxy = ensureOuterGlowSlot(buffers, width, height);
      if (glowProxy) {
        const gScale = glowProxy.width / width;
        const dCtx = glowProxy.downsampleSlot.ctx;
        const gCtx = glowProxy.slot.ctx;

        // Downsample full-resolution frameSurface ONCE with filter='none' so Skia runs Gaussian
        // blurs exclusively on the tiny <=640px proxy instead of filtering all 8.3M 4K pixels twice.
        dCtx.save();
        dCtx.globalCompositeOperation = 'source-over';
        dCtx.globalAlpha = 1;
        dCtx.filter = 'none';
        dCtx.clearRect(0, 0, glowProxy.width, glowProxy.height);
        dCtx.imageSmoothingEnabled = true;
        dCtx.drawImage(
          frameSurface as CanvasImageSource,
          0,
          0,
          width,
          height,
          0,
          0,
          glowProxy.width,
          glowProxy.height
        );
        dCtx.restore();

        gCtx.save();
        gCtx.globalCompositeOperation = 'source-over';
        gCtx.globalAlpha = 1;
        gCtx.clearRect(0, 0, glowProxy.width, glowProxy.height);
        gCtx.filter = `blur(${Math.max(1, outerGlow.bloomBlurPx * gScale).toFixed(1)}px)`;
        gCtx.drawImage(
          glowProxy.downsampleSlot.surface as CanvasImageSource,
          0,
          0,
          glowProxy.width,
          glowProxy.height
        );
        gCtx.filter = 'none';
        gCtx.restore();

        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = effectiveVisOpacity * outerGlow.bloomAlpha;
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(
          glowProxy.slot.surface as CanvasImageSource,
          0,
          0,
          glowProxy.width,
          glowProxy.height,
          0,
          0,
          width,
          height
        );
        ctx.restore();

        if (outerGlow.effectiveIntensity > 0.85) {
          const wideBlurPx = Math.min(44 * (minDim / 720), outerGlow.shadowBlurPx * 0.85);
          gCtx.save();
          gCtx.globalCompositeOperation = 'source-over';
          gCtx.globalAlpha = 1;
          gCtx.clearRect(0, 0, glowProxy.width, glowProxy.height);
          gCtx.filter = `blur(${Math.max(1.5, wideBlurPx * gScale).toFixed(1)}px)`;
          gCtx.drawImage(
            glowProxy.downsampleSlot.surface as CanvasImageSource,
            0,
            0,
            glowProxy.width,
            glowProxy.height
          );
          gCtx.filter = 'none';
          gCtx.restore();

          ctx.save();
          ctx.globalCompositeOperation = 'screen';
          ctx.globalAlpha = effectiveVisOpacity * Math.min(0.45, outerGlow.bloomAlpha * 0.55);
          ctx.imageSmoothingEnabled = true;
          ctx.drawImage(
            glowProxy.slot.surface as CanvasImageSource,
            0,
            0,
            glowProxy.width,
            glowProxy.height,
            0,
            0,
            width,
            height
          );
          ctx.restore();
        }
      } else {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = effectiveVisOpacity * outerGlow.bloomAlpha;
        ctx.filter = `blur(${outerGlow.bloomBlurPx.toFixed(1)}px)`;
        ctx.drawImage(frameSurface as CanvasImageSource, 0, 0);
        ctx.restore();

        // Secondary wide atmospheric halo at strong beat surges
        if (outerGlow.effectiveIntensity > 0.85) {
          ctx.save();
          ctx.globalCompositeOperation = 'screen';
          ctx.globalAlpha = effectiveVisOpacity * Math.min(0.45, outerGlow.bloomAlpha * 0.55);
          ctx.filter = `blur(${Math.min(44 * (minDim / 720), outerGlow.shadowBlurPx * 0.85).toFixed(1)}px)`;
          ctx.drawImage(frameSurface as CanvasImageSource, 0, 0);
          ctx.restore();
        }
      }
    }

    // Crisp live foreground visualizer pass (with optional color grading & kaleidoscope mirror symmetry)
    if (colorGradeFilter) {
      ctx.save();
      ctx.filter = colorGradeFilter;
    }
    if (cinemaFx.mirrorMode !== 'off') {
      drawMirrorSymmetryPass(
        ctx,
        frameSurface as CanvasImageSource,
        width,
        height,
        cinemaFx.mirrorMode,
        1
      );
    } else {
      ctx.drawImage(frameSurface as CanvasImageSource, 0, 0);
    }
    if (colorGradeFilter) {
      ctx.filter = 'none';
      ctx.restore();
    }

    // Optional film-aesthetic RGB Chromatic Aberration color-fringe pass
    if (chromaticPlan.enabled) {
      const chromaSlots = ensureChromaticSlots(buffers);
      if (chromaSlots) {
        drawChromaticAberrationPass(
          ctx,
          frameSurface as CanvasImageSource,
          width,
          height,
          chromaticPlan,
          effectiveVisOpacity,
          chromaSlots.redSlot,
          chromaSlots.cyanSlot,
          chromaSlots.slotWidth,
          chromaSlots.slotHeight
        );
      }
    }

    ctx.restore();
  } else {
    // Fallback for minimal headless test contexts without OffscreenCanvas
    ctx.save();
    ctx.globalAlpha = effectiveVisOpacity;
    if (colorGradeFilter) {
      ctx.filter = colorGradeFilter;
    }
    if (outerGlow.enabled) {
      ctx.shadowColor = hexToRgba(palette.primary, Math.min(0.95, 0.45 + outerGlow.beatStrength * 0.45));
      ctx.shadowBlur = outerGlow.shadowBlurPx;
    }
    if (hasActiveTransition && resolvedTransition && transitionPlan) {
      drawTransformedTemplateDirect(
        ctx,
        resolvedTransition.fromTemplate,
        transitionPlan.outgoing,
        effectiveVisOpacity
      );
      drawTransformedTemplateDirect(
        ctx,
        resolvedTransition.toTemplate,
        transitionPlan.incoming,
        effectiveVisOpacity
      );
    } else {
      drawTemplateToContext(ctx, activeTemplate);
    }
    ctx.filter = 'none';
    ctx.shadowBlur = 0;
    ctx.shadowColor = 'transparent';
    ctx.restore();
  }

  if (beatPulseVisuals.active) {
    drawBeatPulseOverlay(ctx, width, height, visCx, visCy, minDim, beatPulseVisuals, palette);
  }

  // 2b. Glow Bloom Post-Processing Pass (soft high-intensity additive blur on brightest highlights)
  const effectiveBloomIntensity = (config.glowBloomIntensity ?? 0.6) * (0.18 + 0.82 * openingFlashFactor);
  const glowBloomPlan = computeGlowBloomPlan(
    effectiveBloomIntensity,
    flashGuardedMetrics,
    width,
    height,
    config.glowBloomEnabled !== false
  );
  if (
    glowBloomPlan.enabled &&
    typeof ctx.drawImage === 'function' &&
    isDrawableCanvasSource(ctx.canvas)
  ) {
    const bloomBuffers = getOrCreateBloomBuffers(
      peakCaps,
      glowBloomPlan.bufferWidth,
      glowBloomPlan.bufferHeight
    );
    if (bloomBuffers) {
      drawGlowBloomPostPass(
        ctx,
        ctx.canvas,
        width,
        height,
        glowBloomPlan,
        bloomBuffers.extractSlot,
        bloomBuffers.blurSlot,
        bloomBuffers.downsampleSlot
      );
    }
  }

  // 3. Track Title & Artist Label (2-row layout: Song Title + Artist without BPM)
  const cleanArtistLabel = formatTrackArtistLabel(config.artistName);
  if (config.showTrackMeta && (config.trackTitle || cleanArtistLabel)) {
    const pad = Math.round(minDim * 0.05);
    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    const titleSize = Math.max(14, Math.round(minDim * 0.026));
    const artistSize = Math.max(11, Math.round(minDim * 0.018));

    if (hasLoadedImage) {
      ctx.shadowColor = hexToRgba(palette.background, 0.85);
      ctx.shadowBlur = Math.round(minDim * 0.014);
    }

    ctx.font = `600 ${titleSize}px "Bricolage Grotesque", sans-serif`;
    ctx.fillStyle = hexToRgba(palette.text, 0.95);
    ctx.fillText(config.trackTitle || 'Untitled Track', pad, pad);

    if (cleanArtistLabel) {
      ctx.font = `400 ${artistSize}px "DM Sans", sans-serif`;
      ctx.fillStyle = hexToRgba(palette.text, hasLoadedImage ? 0.74 : 0.58);
      ctx.fillText(cleanArtistLabel, pad, pad + titleSize + Math.round(minDim * 0.01));
    }
    ctx.restore();
  }

  // 3a. Optional Built-in Music Progress Bar Overlay
  if (config.progressBar && config.progressBar.style !== 'off') {
    drawMusicProgressBarOverlay(
      ctx,
      width,
      height,
      currentTime,
      params.duration,
      config.progressBar,
      palette
    );
  }

  // 3b. Studio Cinema FX Post-Processing (Vignette, Scanlines, 35mm Grain, Letterbox & Stage Watermark)
  drawCinemaVignettePass(ctx, width, height, cinemaFx.vignette);
  drawStudioScanlinesPass(ctx, width, height, cinemaFx.scanlines);
  drawAnalogFilmGrainPass(ctx, width, height, currentTime, cinemaFx.filmGrain);
  drawCinemaLetterboxPass(ctx, width, height, cinemaFx.letterbox);
  drawStageWatermarkPass(ctx, width, height, minDim, cinemaFx, palette);

  // 3c. Optional Beat-Synced Full-Opacity Strobe Flash
  const strobeVisuals = computeStrobeFlashVisuals(
    flashGuardedMetrics,
    Boolean(config.strobeEnabled),
    config.strobeIntensity
  );
  if (strobeVisuals.active) {
    ctx.save();
    ctx.fillStyle = `rgba(255, 255, 255, ${strobeVisuals.alpha})`;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  // 4. Synced Lyric Overlay (passed via params inside renderLyricsOverlay)
}

export function renderLyricsOverlay(
  ctx: Canvas2DContext,
  width: number,
  height: number,
  currentTime: number,
  cues: LyricCue[],
  metrics: AudioMetrics,
  config: VisualizerConfig,
  palette: PalettePreset
): void {
  if (!config.showLyrics || cues.length === 0) return;

  const transitions = getLyricRenderTransitions(cues, currentTime).filter(
    (item) => item.opacity > 0.01
  );
  if (transitions.length === 0) return;

  const minDim = Math.min(width, height);
  const visChanges = normalizeVisualizerChanges(config.visualizerChanges);
  const effectiveTemplate = resolveActiveVisualizerTemplate(
    config.template,
    visChanges.autoChangeMode,
    currentTime,
    config.bpmOverride ?? metrics.estimatedBpm,
    config.beatPhaseOffsetMs
  );
  const { anchorX, anchorY, maxWidth } = resolveLyricAnchorCoords(
    config,
    effectiveTemplate,
    width,
    height
  );

  ctx.save();
  const prevAlpha = typeof ctx.globalAlpha === 'number' ? ctx.globalAlpha : 1;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const textAppearance = normalizeLyricTextAppearance(config.textAppearance);
  const fontWeight = textAppearance.fontWeight;
  const shadowIntensity = textAppearance.shadowIntensity;

  const baseSize =
    config.lyricStyle === 'bold-impact'
      ? Math.max(22, Math.round(minDim * 0.056))
      : Math.max(18, Math.round(minDim * 0.044));

  const lineHeight = baseSize * 1.28;
  const slideDistancePx = Math.max(8, Math.round(baseSize * 0.42));
  const scale = minDim / 720;

  const canvasWithLetterSpacing = ctx as Canvas2DContext & { letterSpacing?: string };
  canvasWithLetterSpacing.letterSpacing = `${(textAppearance.letterSpacingPx * scale).toFixed(2)}px`;

  ctx.font = `${fontWeight} ${baseSize}px "Bricolage Grotesque", sans-serif`;
  const wrappedItems = transitions.map((item) => ({
    item,
    lines: wrapTextLines(ctx, item.cue.text, maxWidth),
  }));
  const maxLinesCount = Math.max(1, ...wrappedItems.map((w) => w.lines.length));
  const scrimTotalH = maxLinesCount * lineHeight;
  const beatFadeEnv = computeBeatFadeEnvelope({
    config: config.beatFade,
    metrics,
    cues,
    currentTime,
  });
  const maxOpacity = Math.max(...transitions.map((item) => item.opacity)) * beatFadeEnv.lyricOpacityMultiplier;

  // Unified contrast scrim scaled by active transition opacity to prevent double-darkening during cross-fades
  ctx.globalAlpha = prevAlpha * maxOpacity;
  const scrimGrad = ctx.createRadialGradient(
    anchorX,
    anchorY,
    10,
    anchorX,
    anchorY,
    maxWidth * 0.68
  );
  scrimGrad.addColorStop(0, hexToRgba(palette.background, 0.78));
  scrimGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = scrimGrad;
  ctx.fillRect(
    Math.max(0, anchorX - maxWidth * 0.75),
    Math.max(0, anchorY - scrimTotalH - 24),
    Math.min(width, maxWidth * 1.5),
    scrimTotalH * 2 + 48
  );

  for (const { item, lines } of wrappedItems) {
    const itemAnchorY = anchorY + item.slideOffsetNorm * slideDistancePx;
    const totalH = lines.length * lineHeight;
    const startY = itemAnchorY - totalH / 2 + lineHeight / 2;

    ctx.globalAlpha = prevAlpha * item.opacity * beatFadeEnv.lyricOpacityMultiplier;

    if (config.lyricStyle === 'karaoke-glow') {
      ctx.font = `${fontWeight} ${baseSize}px "Bricolage Grotesque", sans-serif`;
      const litShadow = computeLyricShadowParams(8, 0.35, shadowIntensity, scale);
      const baseShadow = computeLyricShadowParams(6, 0.85, shadowIntensity, scale);
      const words = item.cue.text.split(/\s+/).filter(Boolean);
      const totalChars = Math.max(1, words.join(' ').length);
      let consumedChars = 0;

      lines.forEach((line, lineIdx) => {
        const y = startY + lineIdx * lineHeight;
        const lineWords = line.split(/\s+/).filter(Boolean);
        const spaceW = measureTextWidthCached(ctx, ' ');
        const lineWidth = measureTextWidthCached(ctx, line);
        let cursorX = anchorX - lineWidth / 2;

        ctx.textAlign = 'left';
        lineWords.forEach((word, wIdx) => {
          const wordMidChar = consumedChars + word.length * 0.5;
          const threshold = wordMidChar / totalChars;
          const isLit = item.progress >= threshold;

          if (isLit) {
            ctx.fillStyle = palette.primary;
            ctx.shadowColor =
              litShadow.blur > 0 ? hexToRgba(palette.primary, litShadow.alpha) : 'rgba(0,0,0,0)';
            ctx.shadowBlur = litShadow.blur;
          } else {
            ctx.fillStyle = hexToRgba(palette.text, 0.94);
            ctx.shadowColor =
              baseShadow.blur > 0
                ? hexToRgba(palette.background, baseShadow.alpha)
                : 'rgba(0,0,0,0)';
            ctx.shadowBlur = baseShadow.blur;
          }
          ctx.fillText(word, cursorX, y);
          const wordW = measureTextWidthCached(ctx, word);
          cursorX += wordW + (wIdx < lineWords.length - 1 ? spaceW : 0);
          consumedChars += word.length + 1;
        });
      });
      ctx.shadowBlur = 0;
      ctx.textAlign = 'center';
    } else if (config.lyricStyle === 'bold-impact') {
      ctx.font = `${fontWeight} ${baseSize}px "Bricolage Grotesque", sans-serif`;
      const impactShadow = computeLyricShadowParams(6, 0.78, shadowIntensity, scale);
      lines.forEach((line, idx) => {
        const y = startY + idx * lineHeight;
        ctx.fillStyle = palette.text;
        ctx.strokeStyle = hexToRgba(palette.background, 0.9);
        ctx.lineWidth = Math.max(4, Math.round(baseSize * 0.14));
        ctx.lineJoin = 'round';
        ctx.shadowColor =
          impactShadow.blur > 0
            ? hexToRgba(palette.background, impactShadow.alpha)
            : 'rgba(0,0,0,0)';
        ctx.shadowBlur = impactShadow.blur;
        ctx.strokeText(line, anchorX, y);
        ctx.shadowBlur = 0;
        ctx.fillText(line, anchorX, y);
      });
    } else if (config.lyricStyle === 'typewriter-mono') {
      const monoSize = Math.round(baseSize * 0.84);
      ctx.font = `${fontWeight} ${monoSize}px "JetBrains Mono", monospace`;
      const fullText = item.cue.text;
      const revealCount = Math.max(
        1,
        Math.ceil(fullText.length * Math.min(1, item.progress * 1.18))
      );
      const visibleText = fullText.slice(0, revealCount);
      const showCursor = item.progress < 0.96 && item.phase !== 'exiting';
      const monoLines = wrapTextLines(ctx, visibleText + (showCursor ? '_' : ''), maxWidth);
      const monoLineH = monoSize * 1.32;
      const monoStartY = itemAnchorY - (monoLines.length * monoLineH) / 2 + monoLineH / 2;

      const monoShadow = computeLyricShadowParams(6, 0.85, shadowIntensity, scale);
      ctx.shadowColor =
        monoShadow.blur > 0 ? hexToRgba(palette.background, monoShadow.alpha) : 'rgba(0,0,0,0)';
      ctx.shadowBlur = monoShadow.blur;
      monoLines.forEach((line, idx) => {
        const y = monoStartY + idx * monoLineH;
        ctx.fillStyle = palette.text;
        ctx.fillText(line, anchorX, y);
      });
      ctx.shadowBlur = 0;
    } else if (config.lyricStyle === 'box-highlight') {
      ctx.font = `${fontWeight} ${baseSize}px "Bricolage Grotesque", sans-serif`;
      const padX = 18 * scale;
      const padY = 8 * scale;
      const boxRadius = 8 * scale;
      const boxShadow = computeLyricShadowParams(8, 0.45, shadowIntensity, scale);
      lines.forEach((line, idx) => {
        const y = startY + idx * lineHeight;
        const textW = measureTextWidthCached(ctx, line);
        const boxW = textW + padX * 2;
        const boxH = baseSize + padY * 1.6;
        ctx.shadowColor =
          boxShadow.blur > 0 ? hexToRgba(palette.primary, boxShadow.alpha) : 'rgba(0,0,0,0)';
        ctx.shadowBlur = boxShadow.blur;
        ctx.fillStyle = palette.primary;
        ctx.beginPath();
        ctx.roundRect(anchorX - boxW / 2, y - boxH / 2, boxW, boxH, boxRadius);
        ctx.fill();

        ctx.shadowBlur = 0;
        ctx.fillStyle = palette.background;
        ctx.fillText(line, anchorX, y);
      });
    } else if (config.lyricStyle === 'neon-outline') {
      ctx.font = `${fontWeight} ${baseSize}px "Bricolage Grotesque", sans-serif`;
      const neonShadow = computeLyricShadowParams(8, 0.65, shadowIntensity, scale);
      lines.forEach((line, idx) => {
        const y = startY + idx * lineHeight;
        ctx.shadowColor =
          neonShadow.blur > 0 ? hexToRgba(palette.primary, neonShadow.alpha) : 'rgba(0,0,0,0)';
        ctx.shadowBlur = neonShadow.blur;
        ctx.strokeStyle = palette.primary;
        ctx.lineWidth = Math.max(2, Math.round(baseSize * 0.06));
        ctx.lineJoin = 'round';
        ctx.strokeText(line, anchorX, y);

        ctx.shadowBlur = 0;
        ctx.fillStyle = hexToRgba(palette.text, 0.94);
        ctx.fillText(line, anchorX, y);
      });
    } else {
      // editorial-fade: steady high-legibility caption without pulsing
      ctx.font = `${fontWeight} ${baseSize}px "Bricolage Grotesque", sans-serif`;
      const editorialShadow = computeLyricShadowParams(6, 0.85, shadowIntensity, scale);
      ctx.shadowColor =
        editorialShadow.blur > 0
          ? hexToRgba(palette.background, editorialShadow.alpha)
          : 'rgba(0,0,0,0)';
      ctx.shadowBlur = editorialShadow.blur;
      lines.forEach((line, idx) => {
        const y = startY + idx * lineHeight;
        ctx.fillStyle = hexToRgba(palette.text, 0.96);
        ctx.fillText(line, anchorX, y);
      });
      ctx.shadowBlur = 0;
    }
  }

  canvasWithLetterSpacing.letterSpacing = '0px';
  ctx.globalAlpha = prevAlpha;
  ctx.restore();
}

export interface RenderOffscreenSceneParams extends Omit<RenderFrameParams, 'ctx'> {
  surface: RenderCanvasSurface;
  ctx?: Canvas2DContext | null;
  cues?: LyricCue[];
}

/**
 * OffscreenCanvas-first composite entrypoint: ensures the target surface matches
 * `(width, height)`, acquires a GPU-hinted 2D context (`desynchronized: true`,
 * `willReadFrequently: false`), and executes both `renderVisualizerFrame` and
 * `renderLyricsOverlay` on the offscreen surface.
 */
export function renderVisualizerSceneToOffscreen(
  params: RenderOffscreenSceneParams
): Canvas2DContext | null {
  const { surface, width, height, cues = [], ...frameRest } = params;
  const targetWidth = Math.max(1, Math.round(width));
  const targetHeight = Math.max(1, Math.round(height));

  if (surface.width !== targetWidth || surface.height !== targetHeight) {
    surface.width = targetWidth;
    surface.height = targetHeight;
  }

  const ctx =
    params.ctx ??
    (surface.getContext('2d', {
      alpha: false,
      willReadFrequently: false,
      colorSpace: 'srgb',
    }) as Canvas2DContext | null);

  if (!ctx) return null;

  renderVisualizerFrame({
    ...frameRest,
    ctx,
    width: targetWidth,
    height: targetHeight,
    cues,
  });

  if (cues.length > 0) {
    renderLyricsOverlay(
      ctx,
      targetWidth,
      targetHeight,
      frameRest.currentTime,
      cues,
      frameRest.metrics,
      frameRest.config,
      frameRest.palette
    );
  }

  applyScreenWideBeatPulseOverlay(
    ctx,
    targetWidth,
    targetHeight,
    frameRest.metrics,
    frameRest.config,
    frameRest.peakCaps
  );

  applyPostLyricsVideoFade(
    ctx,
    targetWidth,
    targetHeight,
    frameRest.currentTime,
    frameRest.duration,
    frameRest.isPlaying,
    frameRest.config
  );

  return ctx;
}

/**
 * Applies smooth cinema black Intro Fade-In / Outro Fade-Out across the complete
 * composited frame (including visualizer, progress bar, and lyrics).
 */
export function applyPostLyricsVideoFade(
  ctx: Canvas2DContext,
  width: number,
  height: number,
  currentTime: number,
  duration: number,
  isPlaying: boolean,
  config: VisualizerConfig
): void {
  const alpha = computeVideoFadeOverlayAlpha(
    currentTime,
    duration,
    config.introFadeSec ?? 0,
    config.outroFadeSec ?? 0,
    isPlaying
  );
  if (alpha > 0.002) {
    drawVideoFadeOverlay(ctx, width, height, alpha);
  }
}

/**
 * Applies the optional kick-synchronized screen-wide chromatic aberration
 * Beat Pulse Overlay across the complete composed frame (background, visualizer,
 * bloom, and lyrics) using pooled OffscreenCanvas scratch buffers.
 */
export function applyScreenWideBeatPulseOverlay(
  ctx: Canvas2DContext,
  width: number,
  height: number,
  metrics: AudioMetrics,
  config: VisualizerConfig,
  peakCaps?: Float32Array
): boolean {
  const plan = computeBeatPulseOverlayPlan(
    Boolean(config.beatPulseOverlayEnabled),
    metrics,
    Math.min(width, height)
  );
  if (!plan.active) return false;

  const sourceCanvas = isDrawableCanvasSource(ctx.canvas)
    ? (ctx.canvas as CanvasImageSource)
    : null;
  const scratch = sourceCanvas
    ? getOrCreateBeatPulseOverlayScratch(peakCaps, width, height)
    : null;

  return drawBeatPulseOverlayPass(ctx, sourceCanvas, width, height, plan, scratch);
}

function drawRadialPulse(
  ctx: Canvas2DContext,
  cx: number,
  cy: number,
  minDim: number,
  currentTime: number,
  frequencyData: Uint8Array,
  metrics: AudioMetrics,
  palette: PalettePreset,
  idleWave: number
): void {
  const scale = minDim / 720;
  const apertureRadius = computeEmptyCenterApertureRadius(minDim, 'radial-pulse', metrics.beatPulse);
  const baseRadius = apertureRadius + metrics.bass * minDim * 0.022;
  const bars = 96;
  const phase = currentTime * 1.15 + (idleWave > 0 ? performance.now() * 0.0012 : 0);

  const smoothVals = sampleSmoothSpectrum(frequencyData, bars, {
    usableFraction: 0.62,
    smoothingPasses: 2,
    circular: true,
    idleWave,
    phase,
    curveGamma: 0.84,
    beatBoost: metrics.beatPulse * 0.24,
  });

  ctx.save();

  // 1. Expanding open-center beat shockwave rings (strictly outside aperture)
  if (metrics.beatPulse > 0.03) {
    const waveR = baseRadius * (1.14 + (1 - metrics.beatPulse) * 0.52);
    ctx.beginPath();
    ctx.arc(cx, cy, waveR, 0, Math.PI * 2);
    ctx.strokeStyle = hexToRgba(palette.primary, metrics.beatPulse * 0.42);
    ctx.lineWidth = 2.2 * scale;
    ctx.stroke();

    const echoR = baseRadius * (1.06 + (1 - metrics.beatPulse) * 0.28);
    ctx.beginPath();
    ctx.arc(cx, cy, echoR, 0, Math.PI * 2);
    ctx.strokeStyle = hexToRgba(palette.secondary, metrics.beatPulse * 0.26);
    ctx.lineWidth = 1.2 * scale;
    ctx.stroke();
  }

  // 2. Smooth translucent outer aura crown (evenodd path keeps the center 100% empty/transparent)
  const auraPoints = buildClosedRadialSplinePoints(
    cx,
    cy,
    baseRadius + 3 * scale,
    smoothVals,
    minDim * (0.175 + metrics.beatPulse * 0.035),
    0
  );
  ctx.beginPath();
  traceClosedSmoothLoop(ctx, auraPoints);
  ctx.arc(cx, cy, baseRadius, 0, Math.PI * 2, true);
  const auraGrad = ctx.createRadialGradient(
    cx,
    cy,
    baseRadius,
    cx,
    cy,
    baseRadius + minDim * 0.23
  );
  auraGrad.addColorStop(0, hexToRgba(palette.primary, 0.26 + metrics.beatPulse * 0.14));
  auraGrad.addColorStop(0.55, hexToRgba(palette.secondary, 0.14));
  auraGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = auraGrad;
  ctx.fill('evenodd');

  // 3. Crisp hollow aperture perimeter ring (no center fill — middle stays completely open)
  ctx.beginPath();
  ctx.arc(cx, cy, baseRadius, 0, Math.PI * 2);
  ctx.strokeStyle = hexToRgba(palette.primary, 0.45 + metrics.beatPulse * 0.35);
  ctx.lineWidth = 1.6 * scale;
  ctx.stroke();

  // 4. Silky spatially-smoothed radial frequency rays
  const maxRayLen = minDim * (0.18 + metrics.beatPulse * 0.04);
  const rayWidth = Math.max(1.8, minDim * 0.0046);
  ctx.lineCap = 'round';
  ctx.lineWidth = rayWidth;

  for (let i = 0; i < bars; i++) {
    const angle = (i / bars) * Math.PI * 2 - Math.PI / 2;
    const val = smoothVals[i];
    const rayLen = minDim * 0.014 + val * maxRayLen;

    const rStart = baseRadius + 4 * scale;
    const rEnd = rStart + rayLen;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);

    const x1 = cx + cos * rStart;
    const y1 = cy + sin * rStart;
    const x2 = cx + cos * rEnd;
    const y2 = cy + sin * rEnd;

    const rayGrad = ctx.createLinearGradient(x1, y1, x2, y2);
    rayGrad.addColorStop(0, hexToRgba(palette.primary, 0.88));
    rayGrad.addColorStop(1, hexToRgba(palette.secondary, 0.96));

    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.strokeStyle = rayGrad;
    ctx.stroke();
  }

  // 5. Floating luminous outer spline tracing the smooth envelope tips
  const tipPoints = buildClosedRadialSplinePoints(
    cx,
    cy,
    baseRadius + 8 * scale + minDim * 0.014,
    smoothVals,
    maxRayLen,
    0
  );
  ctx.shadowColor = hexToRgba(palette.secondary, 0.65);
  ctx.shadowBlur = computeAlignedShadowBlur(10, minDim);
  ctx.beginPath();
  traceClosedSmoothLoop(ctx, tipPoints);
  ctx.strokeStyle = hexToRgba(palette.text, 0.55 + metrics.beatPulse * 0.3);
  ctx.lineWidth = Math.max(1.2, 1.5 * scale);
  ctx.stroke();

  ctx.restore();
}

function drawSpectrumBars(
  ctx: Canvas2DContext,
  width: number,
  height: number,
  minDim: number,
  frequencyData: Uint8Array,
  metrics: AudioMetrics,
  palette: PalettePreset,
  peakCaps: Float32Array,
  idleWave: number
): void {
  const barCount = 52;
  const areaWidth = width * 0.8;
  const startX = (width - areaWidth) / 2;
  const baselineY = height * 0.64;
  const maxBarH = height * 0.42;
  const step = areaWidth / barCount;
  const barW = Math.max(3, step * 0.62);
  const smoothVals = sampleSmoothSpectrum(frequencyData, barCount, {
    usableFraction: 0.62,
    smoothingPasses: 1,
    idleWave,
    phase: performance.now() * 0.0015,
    curveGamma: 0.88,
    beatBoost: metrics.beatPulse * 0.18,
  });

  // Center baseline rule
  ctx.strokeStyle = hexToRgba(palette.text, 0.14);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(startX, baselineY + 2);
  ctx.lineTo(startX + areaWidth, baselineY + 2);
  ctx.stroke();

  for (let i = 0; i < barCount; i++) {
    const val = smoothVals[i];
    const barH = Math.max(4, val * maxBarH);

    // Update peak cap hold
    if (i < peakCaps.length) {
      if (barH >= peakCaps[i]) {
        peakCaps[i] = barH;
      } else {
        peakCaps[i] = Math.max(barH, peakCaps[i] - maxBarH * 0.015);
      }
    }

    const x = startX + i * step + (step - barW) / 2;
    const y = baselineY - barH;

    const barGrad = ctx.createLinearGradient(x, baselineY, x, y);
    barGrad.addColorStop(0, hexToRgba(palette.primary, 0.95));
    barGrad.addColorStop(1, palette.secondary);

    ctx.fillStyle = barGrad;
    ctx.beginPath();
    ctx.roundRect(x, y, barW, barH, [3, 3, 1, 1]);
    ctx.fill();

    // Reflection bar beneath baseline
    ctx.fillStyle = hexToRgba(palette.primary, 0.16);
    ctx.fillRect(x, baselineY + 5, barW, barH * 0.22);

    const scale = minDim / 720;
    // Floating peak cap
    if (i < peakCaps.length && peakCaps[i] > 6) {
      const capY = baselineY - peakCaps[i] - 4 * scale;
      ctx.fillStyle = hexToRgba(palette.text, 0.78);
      ctx.fillRect(x, capY, barW, Math.max(2, 2 * scale));
    }
  }

  // Beat pulse horizon accent
  if (metrics.beatPulse > 0.05) {
    ctx.fillStyle = hexToRgba(palette.primary, metrics.beatPulse * 0.5);
    ctx.fillRect(startX, baselineY + 1, areaWidth, Math.max(2, 2 * (minDim / 720)));
  }
}

function drawWaveformHorizon(
  ctx: Canvas2DContext,
  width: number,
  height: number,
  cy: number,
  minDim: number,
  frequencyData: Uint8Array,
  timeDomainData: Uint8Array,
  metrics: AudioMetrics,
  palette: PalettePreset,
  idleWave: number
): void {
  const layers = [
    { ampScale: 1.0, freqShift: 1, color: palette.primary, lineWidth: 3, alpha: 0.95 },
    { ampScale: 0.7, freqShift: 2, color: palette.secondary, lineWidth: 2, alpha: 0.65 },
    { ampScale: 0.45, freqShift: 3, color: palette.text, lineWidth: 1.25, alpha: 0.35 },
  ];

  const marginX = width * 0.07;
  const spanW = width - marginX * 2;
  const maxAmp = height * (0.16 + metrics.bass * 0.12 + metrics.beatPulse * 0.05);

  layers.forEach((layer, layerIdx) => {
    const samples = 88;
    const pts: Array<{ x: number; y: number }> = [];
    for (let i = 0; i <= samples; i++) {
      const t = i / samples;
      const x = marginX + t * spanW;
      // Window envelope so ends taper cleanly to zero
      const window = Math.sin(t * Math.PI);

      let sampleVal = 0;
      if (timeDomainData.length > 0 && idleWave === 0) {
        const tdIdx = Math.min(
          timeDomainData.length - 1,
          Math.floor(((t * layer.freqShift) % 1) * timeDomainData.length)
        );
        // 3-tap local smoothing on time-domain sample for silky oscilloscope ribbons
        const tdPrev = timeDomainData[Math.max(0, tdIdx - 1)] ?? 128;
        const tdCurr = timeDomainData[tdIdx] ?? 128;
        const tdNext = timeDomainData[Math.min(timeDomainData.length - 1, tdIdx + 1)] ?? 128;
        sampleVal = ((tdPrev + tdCurr * 2 + tdNext) / 4 - 128) / 128;
      } else {
        const fIdx = Math.floor(t * Math.min(frequencyData.length, 64));
        const fBoost = frequencyData[fIdx] ? frequencyData[fIdx] / 255 : 0;
        sampleVal =
          Math.sin(t * Math.PI * (4 + layerIdx * 2) + performance.now() * 0.004 * (layerIdx + 1)) *
          (idleWave + fBoost * 0.6);
      }

      pts.push({ x, y: cy + sampleVal * maxAmp * layer.ampScale * window });
    }

    ctx.beginPath();
    traceSmoothBezierCurve(ctx, pts, true);

    const scale = minDim / 720;
    ctx.strokeStyle = hexToRgba(layer.color, layer.alpha);
    ctx.lineWidth = layer.lineWidth * scale;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();
  });

  // Subtle rhythm dots along horizon on strong beats
  if (metrics.beatPulse > 0.15) {
    const dotCount = 9;
    for (let i = 0; i < dotCount; i++) {
      const dx = marginX + ((i + 0.5) / dotCount) * spanW;
      const r = (2 + metrics.beatPulse * 4) * (minDim / 720);
      ctx.beginPath();
      ctx.arc(dx, cy, Math.max(1.5, r), 0, Math.PI * 2);
      ctx.fillStyle = hexToRgba(palette.secondary, metrics.beatPulse * 0.7);
      ctx.fill();
    }
  }
}

function drawKineticVinyl(
  ctx: Canvas2DContext,
  cx: number,
  cy: number,
  minDim: number,
  currentTime: number,
  frequencyData: Uint8Array,
  metrics: AudioMetrics,
  config: VisualizerConfig,
  palette: PalettePreset,
  idleWave: number
): void {
  const discRadius = minDim * (0.21 + metrics.beatPulse * 0.015);

  // Outer frequency crown teeth
  const teeth = 64;
  const usableBins = Math.max(1, Math.floor(frequencyData.length * 0.55));
  for (let i = 0; i < teeth; i++) {
    const angle = (i / teeth) * Math.PI * 2 + currentTime * 0.35;
    const binIdx = Math.floor((i / teeth) * usableBins);
    const rawVal = frequencyData[binIdx] ? frequencyData[binIdx] / 255 : 0;
    const val = Math.max(rawVal, idleWave * 0.65);
    const toothLen = minDim * 0.012 + val * minDim * 0.11;

    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * (discRadius + 6), cy + Math.sin(angle) * (discRadius + 6));
    ctx.lineTo(
      cx + Math.cos(angle) * (discRadius + 6 + toothLen),
      cy + Math.sin(angle) * (discRadius + 6 + toothLen)
    );
    ctx.strokeStyle = hexToRgba(i % 4 === 0 ? palette.primary : palette.secondary, 0.85);
    ctx.lineWidth = Math.max(2, minDim * 0.005);
    ctx.lineCap = 'round';
    ctx.stroke();
  }

  // Rotating vinyl record
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(currentTime * 1.4);

  const scale = minDim / 720;
  // Outer vinyl body
  ctx.beginPath();
  ctx.arc(0, 0, discRadius, 0, Math.PI * 2);
  ctx.fillStyle = '#0D0F14';
  ctx.fill();
  ctx.strokeStyle = hexToRgba(palette.text, 0.18);
  ctx.lineWidth = 2 * scale;
  ctx.stroke();

  // Concentric grooves
  for (let rFactor = 0.5; rFactor <= 0.9; rFactor += 0.1) {
    ctx.beginPath();
    ctx.arc(0, 0, discRadius * rFactor, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = Math.max(1, scale);
    ctx.stroke();
  }

  // Center label
  ctx.beginPath();
  ctx.arc(0, 0, discRadius * 0.36, 0, Math.PI * 2);
  ctx.fillStyle = palette.primary;
  ctx.fill();

  // Label index line so rotation is clearly visible
  ctx.beginPath();
  ctx.moveTo(0, -discRadius * 0.14);
  ctx.lineTo(0, -discRadius * 0.32);
  ctx.strokeStyle = palette.background;
  ctx.lineWidth = 3 * scale;
  ctx.stroke();

  // Spindle hole
  ctx.beginPath();
  ctx.arc(0, 0, discRadius * 0.07, 0, Math.PI * 2);
  ctx.fillStyle = palette.background;
  ctx.fill();

  ctx.restore();
  void config;
}

function traceSmoothBezierCurve(
  ctx: Canvas2DContext,
  points: Array<{ x: number; y: number }>,
  moveToFirst: boolean
): void {
  if (points.length < 2) return;
  if (moveToFirst) {
    ctx.moveTo(points[0].x, points[0].y);
  } else {
    ctx.lineTo(points[0].x, points[0].y);
  }

  for (let i = 1; i < points.length - 1; i++) {
    const midX = (points[i].x + points[i + 1].x) / 2;
    const midY = (points[i].y + points[i + 1].y) / 2;
    ctx.quadraticCurveTo(points[i].x, points[i].y, midX, midY);
  }

  const last = points[points.length - 1];
  ctx.lineTo(last.x, last.y);
}

/**
 * Neon Wave template: uses quadratic Bezier midpoint spline paths (`quadraticCurveTo`)
 * to draw a closed, mirrored frequency-envelope ribbon with glowing harmonic contour waves.
 */
function drawNeonWave(
  ctx: Canvas2DContext,
  width: number,
  height: number,
  cy: number,
  minDim: number,
  currentTime: number,
  frequencyData: Uint8Array,
  metrics: AudioMetrics,
  palette: PalettePreset,
  idleWave: number
): void {
  const marginX = width * 0.06;
  const spanW = width - marginX * 2;
  const nodeCount = 34;
  const usableBins = Math.max(1, Math.floor(frequencyData.length * 0.55));
  const maxAmplitude = height * (0.21 + metrics.bass * 0.08 + metrics.beatPulse * 0.05);
  const phase = currentTime * 2.2 + (idleWave > 0 ? performance.now() * 0.0025 : 0);

  const upperPoints: Array<{ x: number; y: number }> = [];
  const lowerPoints: Array<{ x: number; y: number }> = [];

  for (let i = 0; i <= nodeCount; i++) {
    const t = i / nodeCount;
    const x = marginX + t * spanW;
    // Taper amplitude smoothly to zero at both horizontal edges
    const edgeTaper = Math.pow(Math.sin(t * Math.PI), 0.75);

    // Symmetric spectrum fold: bass anchors center, mids/highs radiate outward
    const symT = Math.abs(t * 2 - 1);
    const binIdx = Math.floor(symT * usableBins);
    const rawEnergy = frequencyData[binIdx] ? frequencyData[binIdx] / 255 : 0;
    const waveMod = 0.65 + 0.35 * Math.sin(t * Math.PI * 5 - phase);
    const energy = Math.max(
      rawEnergy * (1 + metrics.beatPulse * 0.25),
      idleWave * (0.55 + 0.45 * Math.sin(t * Math.PI * 4 + phase))
    );

    const offset = (minDim * 0.012 + energy * maxAmplitude * waveMod) * edgeTaper;
    upperPoints.push({ x, y: cy - offset });
    lowerPoints.push({ x, y: cy + offset });
  }

  ctx.save();

  // 1. Filled closed Bezier ribbon between mirrored upper & lower spline envelopes
  ctx.beginPath();
  traceSmoothBezierCurve(ctx, upperPoints, true);
  traceSmoothBezierCurve(ctx, [...lowerPoints].reverse(), false);
  ctx.closePath();

  const ribbonGrad = ctx.createLinearGradient(0, cy - maxAmplitude, 0, cy + maxAmplitude);
  ribbonGrad.addColorStop(0, hexToRgba(palette.primary, 0.42 + metrics.beatPulse * 0.18));
  ribbonGrad.addColorStop(0.5, hexToRgba(palette.secondary, 0.14));
  ribbonGrad.addColorStop(1, hexToRgba(palette.primary, 0.42 + metrics.beatPulse * 0.18));
  ctx.fillStyle = ribbonGrad;
  ctx.fill();

  const scale = minDim / 720;
  // 2. Luminous primary Bezier contour outlines
  ctx.shadowColor = hexToRgba(palette.primary, 0.75);
  ctx.shadowBlur = computeAlignedShadowBlur(14 + metrics.beatPulse * 12, minDim);
  ctx.strokeStyle = palette.primary;
  ctx.lineWidth = Math.max(2, minDim * 0.0045);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  ctx.beginPath();
  traceSmoothBezierCurve(ctx, upperPoints, true);
  ctx.stroke();

  ctx.beginPath();
  traceSmoothBezierCurve(ctx, lowerPoints, true);
  ctx.stroke();

  // 3. Secondary phase-shifted Bezier harmonic echo ribbons
  const echoUpper = upperPoints.map((pt, idx) => {
    const t = idx / nodeCount;
    const edgeTaper = Math.sin(t * Math.PI);
    const ripple = Math.sin(t * Math.PI * 6 + phase * 1.4) * minDim * 0.025 * (0.4 + metrics.mid);
    return { x: pt.x, y: cy - (cy - pt.y) * 0.58 + ripple * edgeTaper };
  });
  const echoLower = lowerPoints.map((pt, idx) => {
    const t = idx / nodeCount;
    const edgeTaper = Math.sin(t * Math.PI);
    const ripple = Math.sin(t * Math.PI * 6 + phase * 1.4) * minDim * 0.025 * (0.4 + metrics.mid);
    return { x: pt.x, y: cy + (pt.y - cy) * 0.58 - ripple * edgeTaper };
  });

  ctx.shadowColor = hexToRgba(palette.secondary, 0.6);
  ctx.shadowBlur = computeAlignedShadowBlur(8, minDim);
  ctx.strokeStyle = hexToRgba(palette.secondary, 0.85);
  ctx.lineWidth = Math.max(1.5, minDim * 0.0028);

  ctx.beginPath();
  traceSmoothBezierCurve(ctx, echoUpper, true);
  ctx.stroke();

  ctx.beginPath();
  traceSmoothBezierCurve(ctx, echoLower, true);
  ctx.stroke();

  // 4. Crisp center spine hairline
  ctx.shadowBlur = 0;
  ctx.beginPath();
  ctx.moveTo(marginX, cy);
  ctx.lineTo(marginX + spanW, cy);
  ctx.strokeStyle = hexToRgba(palette.text, 0.2 + metrics.beatPulse * 0.35);
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.restore();
}

/**
 * Orbit Particles template: open-center orbital constellation with silky curved
 * perimeter arcs, flowing orbital motion trails, and zero center clutter.
 */
function drawOrbitParticles(
  ctx: Canvas2DContext,
  cx: number,
  cy: number,
  minDim: number,
  currentTime: number,
  frequencyData: Uint8Array,
  metrics: AudioMetrics,
  palette: PalettePreset,
  idleWave: number
): void {
  const scale = minDim / 720;
  const innerAperture = computeEmptyCenterApertureRadius(minDim, 'orbit-particles', metrics.beatPulse);
  const ringConfigs = [
    {
      count: 24,
      baseR: innerAperture,
      speed: 0.36,
      radialAmp: minDim * 0.055,
      color: palette.primary,
      trailArc: 0.14,
    },
    {
      count: 34,
      baseR: innerAperture + minDim * 0.095,
      speed: -0.22,
      radialAmp: minDim * 0.075,
      color: palette.secondary,
      trailArc: -0.11,
    },
    {
      count: 42,
      baseR: innerAperture + minDim * 0.18,
      speed: 0.14,
      radialAmp: minDim * 0.055,
      color: palette.text,
      trailArc: 0.07,
    },
  ];
  const phase = currentTime + (idleWave > 0 ? performance.now() * 0.00065 : 0);

  ctx.save();

  ringConfigs.forEach((ring, ringIdx) => {
    const smoothVals = sampleSmoothSpectrum(frequencyData, ring.count, {
      usableFraction: 0.58,
      smoothingPasses: 2,
      circular: true,
      idleWave,
      phase: phase * (1.2 + ringIdx * 0.35),
      curveGamma: 0.86,
      beatBoost: metrics.beatPulse * 0.22,
    });

    // Delicate hollow guide orbit track
    ctx.beginPath();
    ctx.arc(cx, cy, ring.baseR, 0, Math.PI * 2);
    ctx.strokeStyle = hexToRgba(ring.color, ringIdx === 2 ? 0.07 : 0.12);
    ctx.lineWidth = Math.max(0.8, 1 * scale);
    ctx.stroke();

    const coords: Array<{ x: number; y: number; angle: number; r: number; energy: number }> = [];

    for (let i = 0; i < ring.count; i++) {
      const energy = smoothVals[i];
      const angle = (i / ring.count) * Math.PI * 2 + phase * ring.speed;
      const r = ring.baseR + energy * (ring.radialAmp + metrics.bass * minDim * 0.025);
      coords.push({
        x: cx + Math.cos(angle) * r,
        y: cy + Math.sin(angle) * r,
        angle,
        r,
        energy,
      });
    }

    // Smooth closed curved harmonic filament along the ring perimeter (never crosses the empty center)
    if (ringIdx < 2) {
      ctx.beginPath();
      traceClosedSmoothLoop(ctx, coords);
      ctx.strokeStyle = hexToRgba(ring.color, 0.24 + metrics.mid * 0.26);
      ctx.lineWidth = Math.max(1, (1.5 - ringIdx * 0.25) * scale);
      ctx.stroke();
    }

    // Silky curved orbital motion trails + luminous layered particle cores
    coords.forEach((pt, i) => {
      // Curved motion tail along the orbital path
      const tailSpan = ring.trailArc * (0.65 + pt.energy * 0.9);
      const startA = pt.angle - tailSpan;
      ctx.beginPath();
      ctx.arc(cx, cy, pt.r, startA, pt.angle, tailSpan < 0);
      ctx.strokeStyle = hexToRgba(ring.color, (ringIdx === 2 ? 0.2 : 0.32) + pt.energy * 0.35);
      ctx.lineWidth = Math.max(1, (1.4 + pt.energy * 1.8) * scale);
      ctx.lineCap = 'round';
      ctx.stroke();

      const radius =
        (ringIdx === 2 ? 1.4 + pt.energy * 2.8 : 2.2 + pt.energy * 4.8 + metrics.beatPulse * 1.8) *
        scale;

      // Soft outer halo on energetic nodes
      if (ringIdx < 2 && (pt.energy > 0.22 || i % 2 === 0)) {
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, radius * 2.1, 0, Math.PI * 2);
        ctx.fillStyle = hexToRgba(ring.color, 0.14 + pt.energy * 0.16);
        ctx.fill();
      }

      // Crisp particle core
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, radius, 0, Math.PI * 2);
      ctx.fillStyle = hexToRgba(ring.color, ringIdx === 2 ? 0.55 + pt.energy * 0.35 : 0.92);
      ctx.fill();

      // Tiny specular highlight dot on inner primary nodes
      if (ringIdx === 0) {
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, Math.max(0.8, radius * 0.42), 0, Math.PI * 2);
        ctx.fillStyle = hexToRgba(palette.text, 0.85);
        ctx.fill();
      }
    });
  });

  ctx.restore();
}

/**
 * Mirror Matrix template: symmetric top/bottom segmented LED studio meter grid.
 */
function drawMirrorMatrix(
  ctx: Canvas2DContext,
  width: number,
  height: number,
  cy: number,
  minDim: number,
  frequencyData: Uint8Array,
  metrics: AudioMetrics,
  palette: PalettePreset,
  idleWave: number
): void {
  const scale = minDim / 720;
  const cols = 36;
  const rowsPerHalf = 9;
  const areaW = width * 0.82;
  const startX = (width - areaW) / 2;
  const colStep = areaW / cols;
  const cellW = Math.max(4, colStep * 0.68);
  const cellH = Math.max(4, minDim * 0.017);
  const gapY = Math.max(2, 4 * scale);
  const usableBins = Math.max(1, Math.floor(frequencyData.length * 0.58));

  ctx.save();

  // Center spine
  ctx.fillStyle = hexToRgba(palette.text, 0.22 + metrics.beatPulse * 0.35);
  ctx.fillRect(startX, cy - 1 * scale, areaW, 2 * scale);

  for (let c = 0; c < cols; c++) {
    // Symmetric low-in-center stereo layout
    const sym = Math.abs((c / (cols - 1)) * 2 - 1);
    const binIdx = Math.floor(sym * usableBins);
    const raw = frequencyData[binIdx] ? frequencyData[binIdx] / 255 : 0;
    const val = Math.min(
      1,
      Math.max(
        raw * (1 + metrics.beatPulse * 0.22),
        idleWave * (0.45 + 0.55 * Math.cos(sym * Math.PI * 1.5))
      )
    );
    const activeRows = Math.max(1, Math.round(val * rowsPerHalf));
    const x = startX + c * colStep + (colStep - cellW) / 2;

    for (let r = 0; r < rowsPerHalf; r++) {
      const lit = r < activeRows;
      const isPeak = r === activeRows - 1;
      const dy = (r + 0.6) * (cellH + gapY);

      ctx.fillStyle = lit
        ? isPeak
          ? palette.secondary
          : hexToRgba(palette.primary, 0.88 - (r / rowsPerHalf) * 0.2)
        : hexToRgba(palette.surface, 0.45);

      // Upper half
      ctx.beginPath();
      ctx.roundRect(x, cy - dy - cellH, cellW, cellH, 2 * scale);
      ctx.fill();

      // Lower mirrored half
      ctx.beginPath();
      ctx.roundRect(x, cy + dy, cellW, cellH, 2 * scale);
      ctx.fill();
    }
  }

  ctx.restore();
}

/**
 * Depth Tunnel template: concentric smooth beveled perspective rings expanding
 * smoothly outward from a clean, unobstructed empty central portal.
 */
function drawDepthTunnel(
  ctx: Canvas2DContext,
  cx: number,
  cy: number,
  minDim: number,
  currentTime: number,
  frequencyData: Uint8Array,
  metrics: AudioMetrics,
  palette: PalettePreset,
  idleWave: number
): void {
  const scale = minDim / 720;
  const portalRadius = computeEmptyCenterApertureRadius(minDim, 'tunnel-rings', metrics.beatPulse);
  const outerMaxRadius = minDim * (0.56 + metrics.beatPulse * 0.045);
  const ringCount = 12;
  const sides = 8;
  const speed = 0.42 + metrics.bass * 0.28;
  const phase = currentTime + (idleWave > 0 ? performance.now() * 0.0005 : 0);
  const travel = (phase * speed) % 1;

  const smoothBands = sampleSmoothSpectrum(frequencyData, ringCount, {
    usableFraction: 0.48,
    smoothingPasses: 2,
    idleWave,
    phase: phase * 1.6,
    curveGamma: 0.85,
  });

  ctx.save();

  // 1. Subtle perspective guide rails strictly outside the empty center portal
  const railRot = phase * 0.16;
  ctx.strokeStyle = hexToRgba(palette.text, 0.06 + metrics.beatPulse * 0.05);
  ctx.lineWidth = Math.max(0.8, 1 * scale);
  ctx.beginPath();
  for (let s = 0; s < sides; s++) {
    const a = (s / sides) * Math.PI * 2 + railRot;
    ctx.moveTo(cx + Math.cos(a) * portalRadius, cy + Math.sin(a) * portalRadius);
    ctx.lineTo(cx + Math.cos(a) * outerMaxRadius, cy + Math.sin(a) * outerMaxRadius);
  }
  ctx.stroke();

  // 2. Clean hollow portal rim (keeps the middle 100% open)
  ctx.beginPath();
  ctx.arc(cx, cy, portalRadius, 0, Math.PI * 2);
  ctx.strokeStyle = hexToRgba(palette.primary, 0.34 + metrics.beatPulse * 0.28);
  ctx.lineWidth = 1.4 * scale;
  ctx.stroke();

  // 3. Smoothly beveled rotating perspective rings emerging from the portal lip outward
  for (let i = 0; i < ringCount; i++) {
    const depth = (i / ringCount + travel) % 1;
    const easeDepth = Math.pow(depth, 1.8);
    const bandEnergy = smoothBands[Math.min(ringCount - 1, Math.floor(depth * ringCount))];
    const radius =
      portalRadius +
      easeDepth * (outerMaxRadius - portalRadius) * (1 + bandEnergy * 0.09);

    const rot = railRot + depth * 0.55;
    // Fade gently at portal emergence (depth ~ 0) and outer screen exit (depth ~ 1)
    const alpha = Math.pow(Math.sin(depth * Math.PI), 0.75) * (0.42 + metrics.overall * 0.45 + bandEnergy * 0.2);

    const vertices: Array<{ x: number; y: number }> = [];
    for (let s = 0; s < sides; s++) {
      const a = (s / sides) * Math.PI * 2 + rot;
      vertices.push({
        x: cx + Math.cos(a) * radius,
        y: cy + Math.sin(a) * radius,
      });
    }

    // Smooth rounded-corner polygon via quadratic Bezier corner blending
    const cornerBlend = 0.24;
    ctx.beginPath();
    for (let s = 0; s < sides; s++) {
      const prev = vertices[(s - 1 + sides) % sides];
      const curr = vertices[s];
      const next = vertices[(s + 1) % sides];

      const inX = curr.x + (prev.x - curr.x) * cornerBlend;
      const inY = curr.y + (prev.y - curr.y) * cornerBlend;
      const outX = curr.x + (next.x - curr.x) * cornerBlend;
      const outY = curr.y + (next.y - curr.y) * cornerBlend;

      if (s === 0) ctx.moveTo(inX, inY);
      else ctx.lineTo(inX, inY);
      ctx.quadraticCurveTo(curr.x, curr.y, outX, outY);
    }
    ctx.closePath();

    const strokeColor = i % 2 === 0 ? palette.primary : palette.secondary;
    ctx.shadowColor = hexToRgba(strokeColor, alpha * 0.55);
    ctx.shadowBlur = computeAlignedShadowBlur(4 + depth * 10, minDim);
    ctx.strokeStyle = hexToRgba(strokeColor, Math.min(0.95, alpha));
    ctx.lineWidth = (1.1 + easeDepth * 2.8 + metrics.beatPulse * 1.1) * scale;
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * Filter Floor template: bottom-docked logarithmic frequency spectrum bar chart
 * shaped live by the Audio Effects High-Pass and Low-Pass filter cutoff nodes.
 */
function drawFilterFloor(
  ctx: Canvas2DContext,
  width: number,
  height: number,
  minDim: number,
  currentTime: number,
  frequencyData: Uint8Array,
  sampleRate: number,
  metrics: AudioMetrics,
  config: VisualizerConfig,
  palette: PalettePreset,
  peakCaps: Float32Array,
  idleWave: number
): void {
  const scale = minDim / 720;
  const barCount = 64;
  const marginX = width * 0.055;
  const spanW = width - marginX * 2;
  const baselineY = height * 0.9;
  const maxBarH = height * 0.28;
  const step = spanW / barCount;
  const barW = Math.max(3 * scale, step * 0.64);
  const phase = currentTime * 2 + (idleWave > 0 ? performance.now() * 0.002 : 0);

  const layout = computeSpectrumFloor({
    barCount,
    frequencyData,
    sampleRate,
    audioEffects: config.audioEffects,
    beatPulse: metrics.beatPulse,
    idleWave,
    phase,
  });

  const hpX = marginX + layout.highPassNorm * spanW;
  const lpX = marginX + layout.lowPassNorm * spanW;
  const passW = Math.max(2, lpX - hpX);

  ctx.save();

  // 1. Subtle active passband zone backdrop spanning HPF..LPF
  const zoneGrad = ctx.createLinearGradient(0, baselineY - maxBarH, 0, baselineY);
  zoneGrad.addColorStop(0, hexToRgba(palette.primary, 0.01));
  zoneGrad.addColorStop(1, hexToRgba(palette.primary, 0.14 + metrics.beatPulse * 0.06));
  ctx.fillStyle = zoneGrad;
  ctx.fillRect(hpX, baselineY - maxBarH, passW, maxBarH);

  // 2. Bottom baseline rule
  ctx.strokeStyle = hexToRgba(palette.text, 0.18);
  ctx.lineWidth = Math.max(1, 1.5 * scale);
  ctx.beginPath();
  ctx.moveTo(marginX, baselineY + 2 * scale);
  ctx.lineTo(marginX + spanW, baselineY + 2 * scale);
  ctx.stroke();

  // 3. Render 64 logarithmic frequency bars reacting to HPF/LPF attenuation
  layout.bars.forEach((bar, i) => {
    const barH = Math.max(4 * scale, bar.amplitude * maxBarH);
    const x = marginX + i * step + (step - barW) / 2;
    const y = baselineY - barH;

    if (i < peakCaps.length) {
      if (barH >= peakCaps[i]) {
        peakCaps[i] = barH;
      } else {
        peakCaps[i] = Math.max(barH, peakCaps[i] - maxBarH * 0.016);
      }
    }

    if (bar.inPassband) {
      const barGrad = ctx.createLinearGradient(x, baselineY, x, y);
      barGrad.addColorStop(0, hexToRgba(palette.primary, 0.94));
      barGrad.addColorStop(1, palette.secondary);
      ctx.fillStyle = barGrad;
    } else {
      ctx.fillStyle = hexToRgba(palette.text, 0.14 + bar.filterGain * 0.25);
    }

    ctx.beginPath();
    ctx.roundRect(x, y, barW, barH, [3 * scale, 3 * scale, 1 * scale, 1 * scale]);
    ctx.fill();

    // Floating peak cap inside active passband
    if (bar.inPassband && i < peakCaps.length && peakCaps[i] > 8 * scale) {
      const capY = baselineY - peakCaps[i] - 4 * scale;
      ctx.fillStyle = hexToRgba(palette.text, 0.85);
      ctx.fillRect(x, capY, barW, Math.max(2, 2.2 * scale));
    }
  });

  // 4. High-Pass & Low-Pass cutoff vertical guide markers + Hz labels
  const labelFontSize = Math.max(11, Math.round(11.5 * scale));
  ctx.font = `500 ${labelFontSize}px "JetBrains Mono", monospace`;
  ctx.textBaseline = 'bottom';

  const drawCutoffMarker = (xPos: number, label: string, color: string, alignRight: boolean) => {
    ctx.save();
    ctx.setLineDash([4 * scale, 4 * scale]);
    ctx.strokeStyle = hexToRgba(color, 0.78);
    ctx.lineWidth = Math.max(1.5, 1.5 * scale);
    ctx.beginPath();
    ctx.moveTo(xPos, baselineY - maxBarH - 8 * scale);
    ctx.lineTo(xPos, baselineY + 2 * scale);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = hexToRgba(color, 0.95);
    ctx.textAlign = alignRight ? 'right' : 'left';
    const textOffset = alignRight ? -6 * scale : 6 * scale;
    ctx.fillText(label, xPos + textOffset, baselineY - maxBarH - 10 * scale);
    ctx.restore();
  };

  const narrowPassband = lpX - hpX < 210 * scale;
  drawCutoffMarker(
    hpX,
    `HPF ${formatFrequencyHz(config.audioEffects.highPassHz)}`,
    palette.primary,
    narrowPassband ? hpX > marginX + spanW * 0.18 : hpX > marginX + spanW * 0.82
  );
  drawCutoffMarker(
    lpX,
    `LPF ${formatFrequencyHz(config.audioEffects.lowPassHz)}`,
    palette.secondary,
    narrowPassband ? lpX > marginX + spanW * 0.82 : lpX > marginX + spanW * 0.25
  );

  // 5. Frequency scale reference ticks along the floor
  const ticks = [
    { hz: 50, label: '50Hz' },
    { hz: 200, label: '200Hz' },
    { hz: 1000, label: '1kHz' },
    { hz: 5000, label: '5kHz' },
    { hz: 16000, label: '16kHz' },
  ];
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  const tickFontSize = Math.max(10, Math.round(10 * scale));
  ctx.font = `400 ${tickFontSize}px "JetBrains Mono", monospace`;
  ctx.fillStyle = hexToRgba(palette.text, 0.42);

  ticks.forEach((tick) => {
    const tx = marginX + hzToLogPosition(tick.hz) * spanW;
    ctx.fillText(tick.label, tx, baselineY + 8 * scale);
  });

  ctx.restore();
}

/**
 * Silk Aurora template: multi-layered fluid northern-lights Bezier ribbons with
 * Gaussian-smoothed spectrum modulation, soft vertical alpha fades, and drifting motes.
 */
function drawSilkAurora(
  ctx: Canvas2DContext,
  width: number,
  height: number,
  cy: number,
  minDim: number,
  currentTime: number,
  frequencyData: Uint8Array,
  metrics: AudioMetrics,
  palette: PalettePreset,
  idleWave: number
): void {
  const scale = minDim / 720;
  const nodeCount = 44;
  const marginX = width * 0.02;
  const spanW = width - marginX * 2;
  const phase = currentTime * 1.15 + (idleWave > 0 ? performance.now() * 0.0014 : 0);

  const smoothVals = sampleSmoothSpectrum(frequencyData, nodeCount + 1, {
    usableFraction: 0.56,
    smoothingPasses: 3,
    symmetric: true,
    idleWave,
    phase,
    curveGamma: 0.85,
    beatBoost: metrics.beatPulse * 0.22,
  });

  const ribbonLayers = [
    {
      offsetY: -minDim * 0.045,
      ampScale: 1.05,
      ribbonThickness: minDim * 0.16,
      waveFreq: 2.4,
      phaseShift: 0,
      colorTop: palette.primary,
      colorBot: palette.secondary,
      alpha: 0.34,
      strokeAlpha: 0.92,
      lineW: 2.4,
    },
    {
      offsetY: 0,
      ampScale: 0.85,
      ribbonThickness: minDim * 0.13,
      waveFreq: 3.1,
      phaseShift: 1.7,
      colorTop: palette.secondary,
      colorBot: palette.primary,
      alpha: 0.26,
      strokeAlpha: 0.78,
      lineW: 1.9,
    },
    {
      offsetY: minDim * 0.055,
      ampScale: 0.68,
      ribbonThickness: minDim * 0.11,
      waveFreq: 1.9,
      phaseShift: 3.3,
      colorTop: palette.text,
      colorBot: palette.primary,
      alpha: 0.16,
      strokeAlpha: 0.52,
      lineW: 1.35,
    },
  ];

  const maxAmp = height * (0.165 + metrics.bass * 0.065 + metrics.beatPulse * 0.04);

  ctx.save();

  ribbonLayers.forEach((layer) => {
    const topPts: Array<{ x: number; y: number }> = [];
    const botPts: Array<{ x: number; y: number }> = [];

    for (let i = 0; i <= nodeCount; i++) {
      const t = i / nodeCount;
      const x = marginX + t * spanW;
      const edgeTaper = Math.pow(Math.sin(t * Math.PI), 0.7);
      const val = smoothVals[i];

      const harmonic =
        Math.sin(t * Math.PI * layer.waveFreq + phase + layer.phaseShift) * 0.55 +
        Math.cos(t * Math.PI * (layer.waveFreq * 1.65) - phase * 0.8 + layer.phaseShift) * 0.45;

      const lift = (val * maxAmp * layer.ampScale + harmonic * minDim * 0.048) * edgeTaper;
      const thickness = layer.ribbonThickness * (0.35 + val * 0.85) * edgeTaper;

      const yTop = cy + layer.offsetY - lift;
      topPts.push({ x, y: yTop });
      botPts.push({ x, y: yTop + thickness });
    }

    // Translucent flowing silk body
    ctx.beginPath();
    traceSmoothBezierCurve(ctx, topPts, true);
    traceSmoothBezierCurve(ctx, [...botPts].reverse(), false);
    ctx.closePath();

    const grad = ctx.createLinearGradient(0, cy - maxAmp, 0, cy + maxAmp + layer.ribbonThickness);
    grad.addColorStop(0, hexToRgba(layer.colorTop, layer.alpha + metrics.beatPulse * 0.12));
    grad.addColorStop(0.55, hexToRgba(layer.colorBot, layer.alpha * 0.45));
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fill();

    // Luminous top silk crest
    ctx.shadowColor = hexToRgba(layer.colorTop, 0.65);
    ctx.shadowBlur = computeAlignedShadowBlur(10 + metrics.beatPulse * 8, minDim);
    ctx.beginPath();
    traceSmoothBezierCurve(ctx, topPts, true);
    ctx.strokeStyle = hexToRgba(layer.colorTop, layer.strokeAlpha);
    ctx.lineWidth = layer.lineW * scale;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.shadowBlur = 0;
  });

  // Gentle rising harmonic starlight motes
  const moteCount = 18;
  for (let i = 0; i < moteCount; i++) {
    const seed = (i * 0.61803398875) % 1;
    const x = width * (0.08 + seed * 0.84) + Math.sin(phase * 0.7 + i) * 16 * scale;
    const rise = ((phase * 0.12 + i * 0.19) % 1);
    const y = cy + minDim * 0.18 - rise * minDim * 0.42;
    const alpha = Math.sin(rise * Math.PI) * (0.28 + metrics.treble * 0.45 + metrics.beatPulse * 0.25);
    const r = (1.2 + (i % 3) * 0.7 + metrics.beatPulse * 1.1) * scale;

    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = hexToRgba(i % 2 === 0 ? palette.primary : palette.text, alpha);
    ctx.fill();
  }

  ctx.restore();
}

/**
 * Halo Eclipse template: completely empty-center liquid corona ring with dual
 * counter-flowing C1-continuous radial Bezier waves and beat-reactive ripples.
 */
function drawHaloEclipse(
  ctx: Canvas2DContext,
  cx: number,
  cy: number,
  minDim: number,
  currentTime: number,
  frequencyData: Uint8Array,
  metrics: AudioMetrics,
  palette: PalettePreset,
  idleWave: number
): void {
  const scale = minDim / 720;
  const apertureRadius = computeEmptyCenterApertureRadius(minDim, 'halo-eclipse', metrics.beatPulse);
  const baseRadius = apertureRadius + metrics.bass * minDim * 0.018;
  const ptsCount = 72;
  const phase = currentTime * 1.05 + (idleWave > 0 ? performance.now() * 0.0011 : 0);

  const primaryVals = sampleSmoothSpectrum(frequencyData, ptsCount, {
    usableFraction: 0.54,
    smoothingPasses: 3,
    circular: true,
    idleWave,
    phase,
    curveGamma: 0.82,
    beatBoost: metrics.beatPulse * 0.25,
  });

  const secondaryVals = sampleSmoothSpectrum(frequencyData, ptsCount, {
    usableFraction: 0.7,
    smoothingPasses: 3,
    circular: true,
    idleWave,
    phase: -phase * 1.25,
    curveGamma: 0.9,
    beatBoost: metrics.beatPulse * 0.18,
  });

  ctx.save();

  // 1. Expanding eclipse ripples (strictly outside aperture)
  if (metrics.beatPulse > 0.03) {
    const r1 = baseRadius * (1.22 + (1 - metrics.beatPulse) * 0.48);
    ctx.beginPath();
    ctx.arc(cx, cy, r1, 0, Math.PI * 2);
    ctx.strokeStyle = hexToRgba(palette.primary, metrics.beatPulse * 0.38);
    ctx.lineWidth = 1.8 * scale;
    ctx.stroke();
  }

  // 2. Secondary counter-rotating translucent corona wave (evenodd keeps middle 100% empty)
  const secPts = buildClosedRadialSplinePoints(
    cx,
    cy,
    baseRadius + 2 * scale,
    secondaryVals,
    minDim * (0.145 + metrics.mid * 0.04),
    -phase * 0.22
  );
  ctx.beginPath();
  traceClosedSmoothLoop(ctx, secPts);
  ctx.arc(cx, cy, baseRadius, 0, Math.PI * 2, true);
  const secGrad = ctx.createRadialGradient(
    cx,
    cy,
    baseRadius,
    cx,
    cy,
    baseRadius + minDim * 0.19
  );
  secGrad.addColorStop(0, hexToRgba(palette.secondary, 0.34 + metrics.beatPulse * 0.14));
  secGrad.addColorStop(0.65, hexToRgba(palette.secondary, 0.12));
  secGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = secGrad;
  ctx.fill('evenodd');

  ctx.beginPath();
  traceClosedSmoothLoop(ctx, secPts);
  ctx.strokeStyle = hexToRgba(palette.secondary, 0.78);
  ctx.lineWidth = 1.8 * scale;
  ctx.stroke();

  // 3. Primary luminous liquid corona wave (evenodd keeps middle 100% empty)
  const priPts = buildClosedRadialSplinePoints(
    cx,
    cy,
    baseRadius + 2 * scale,
    primaryVals,
    minDim * (0.175 + metrics.bass * 0.055 + metrics.beatPulse * 0.03),
    phase * 0.18
  );
  ctx.beginPath();
  traceClosedSmoothLoop(ctx, priPts);
  ctx.arc(cx, cy, baseRadius, 0, Math.PI * 2, true);
  const priGrad = ctx.createRadialGradient(
    cx,
    cy,
    baseRadius,
    cx,
    cy,
    baseRadius + minDim * 0.24
  );
  priGrad.addColorStop(0, hexToRgba(palette.primary, 0.42 + metrics.beatPulse * 0.16));
  priGrad.addColorStop(0.6, hexToRgba(palette.primary, 0.14));
  priGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = priGrad;
  ctx.fill('evenodd');

  ctx.shadowColor = hexToRgba(palette.primary, 0.72);
  ctx.shadowBlur = computeAlignedShadowBlur(12 + metrics.beatPulse * 10, minDim);
  ctx.beginPath();
  traceClosedSmoothLoop(ctx, priPts);
  ctx.strokeStyle = palette.primary;
  ctx.lineWidth = 2.4 * scale;
  ctx.stroke();
  ctx.shadowBlur = 0;

  // 4. Precision outer aperture ring + subtle radial compass ticks (never entering center)
  ctx.beginPath();
  ctx.arc(cx, cy, baseRadius, 0, Math.PI * 2);
  ctx.strokeStyle = hexToRgba(palette.text, 0.5 + metrics.beatPulse * 0.32);
  ctx.lineWidth = 1.6 * scale;
  ctx.stroke();

  const tickCount = 48;
  ctx.beginPath();
  for (let i = 0; i < tickCount; i++) {
    const a = (i / tickCount) * Math.PI * 2 + phase * 0.08;
    const isMajor = i % 4 === 0;
    const r0 = baseRadius + 3 * scale;
    const r1 = r0 + (isMajor ? 7.5 : 4) * scale;
    ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
  }
  ctx.strokeStyle = hexToRgba(palette.text, 0.22 + metrics.treble * 0.2);
  ctx.lineWidth = Math.max(1, 1.1 * scale);
  ctx.stroke();

  ctx.restore();
}

/**
 * Harmonic Spectrum template: broadcast-grade mirrored capsule spectrum with
 * Gaussian spatial smoothing, luminous horizon glow, and floating peak beads.
 */
function drawHarmonicBars(
  ctx: Canvas2DContext,
  width: number,
  height: number,
  cy: number,
  minDim: number,
  currentTime: number,
  frequencyData: Uint8Array,
  metrics: AudioMetrics,
  palette: PalettePreset,
  peakCaps: Float32Array,
  idleWave: number
): void {
  const scale = minDim / 720;
  const barCount = 60;
  const areaWidth = width * 0.84;
  const startX = (width - areaWidth) / 2;
  const maxHalfH = height * (0.22 + metrics.beatPulse * 0.035);
  const step = areaWidth / barCount;
  const barW = Math.max(3 * scale, step * 0.56);
  const radius = barW / 2;
  const phase = currentTime * 1.45 + (idleWave > 0 ? performance.now() * 0.0018 : 0);

  const smoothVals = sampleSmoothSpectrum(frequencyData, barCount, {
    usableFraction: 0.6,
    smoothingPasses: 2,
    symmetric: true,
    idleWave,
    phase,
    curveGamma: 0.84,
    beatBoost: metrics.beatPulse * 0.22,
  });

  ctx.save();

  // 1. Soft glowing horizontal mist ribbon behind mirrored spectrum
  const hazeGrad = ctx.createLinearGradient(0, cy - maxHalfH * 0.9, 0, cy + maxHalfH * 0.9);
  hazeGrad.addColorStop(0, 'rgba(0,0,0,0)');
  hazeGrad.addColorStop(0.5, hexToRgba(palette.primary, 0.11 + metrics.beatPulse * 0.09));
  hazeGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = hazeGrad;
  ctx.fillRect(startX, cy - maxHalfH * 0.9, areaWidth, maxHalfH * 1.8);

  // 2. Mirrored smooth capsule bars + floating peak beads
  for (let i = 0; i < barCount; i++) {
    const t = barCount > 1 ? i / (barCount - 1) : 0.5;
    const edgeEnvelope = 0.22 + 0.78 * Math.pow(Math.sin(t * Math.PI), 0.45);
    const halfH = Math.max(4 * scale, smoothVals[i] * maxHalfH * edgeEnvelope);

    if (i < peakCaps.length) {
      if (halfH >= peakCaps[i]) {
        peakCaps[i] = halfH;
      } else {
        peakCaps[i] = Math.max(halfH, peakCaps[i] - maxHalfH * 0.014);
      }
    }

    const x = startX + i * step + (step - barW) / 2;
    const totalH = halfH * 2;
    const topY = cy - halfH;

    const barGrad = ctx.createLinearGradient(x, topY, x, cy + halfH);
    barGrad.addColorStop(0, palette.secondary);
    barGrad.addColorStop(0.5, hexToRgba(palette.primary, 0.95));
    barGrad.addColorStop(1, palette.secondary);

    ctx.fillStyle = barGrad;
    ctx.beginPath();
    ctx.roundRect(x, topY, barW, totalH, radius);
    ctx.fill();

    // Subtle specular floating peak beads above & below
    if (i < peakCaps.length && peakCaps[i] > 10 * scale) {
      const beadR = Math.max(1.3, barW * 0.32);
      const beadX = x + barW / 2;
      const beadOffset = peakCaps[i] + 7 * scale;

      ctx.fillStyle = hexToRgba(palette.text, 0.76);
      ctx.beginPath();
      ctx.arc(beadX, cy - beadOffset, beadR, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = hexToRgba(palette.text, 0.42);
      ctx.beginPath();
      ctx.arc(beadX, cy + beadOffset, beadR * 0.85, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 3. Razor-clean luminous center axis spine
  const spineGrad = ctx.createLinearGradient(startX, cy, startX + areaWidth, cy);
  spineGrad.addColorStop(0, 'rgba(255,255,255,0)');
  spineGrad.addColorStop(0.2, hexToRgba(palette.text, 0.35 + metrics.beatPulse * 0.35));
  spineGrad.addColorStop(0.8, hexToRgba(palette.text, 0.35 + metrics.beatPulse * 0.35));
  spineGrad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = spineGrad;
  ctx.fillRect(startX, cy - 0.8 * scale, areaWidth, 1.6 * scale);

  ctx.restore();
}

/**
 * Prism Crest template: layered crystalline audio mountain horizons with glossy
 * ridge highlights and a glassy mirror reflection below the waterline.
 */
function drawPrismCrest(
  ctx: Canvas2DContext,
  width: number,
  height: number,
  minDim: number,
  currentTime: number,
  frequencyData: Uint8Array,
  metrics: AudioMetrics,
  palette: PalettePreset,
  idleWave: number
): void {
  const scale = minDim / 720;
  const horizonY = height * 0.61;
  const marginX = width * 0.05;
  const spanW = width - marginX * 2;
  const nodes = 48;
  const phase = currentTime * 1.1 + (idleWave > 0 ? performance.now() * 0.0013 : 0);

  const layers = [
    {
      usableFraction: 0.42,
      maxH: height * (0.28 + metrics.bass * 0.06 + metrics.beatPulse * 0.03),
      color: palette.secondary,
      fillAlpha: 0.32,
      strokeAlpha: 0.72,
      phaseShift: 0.9,
      symmetric: true,
    },
    {
      usableFraction: 0.58,
      maxH: height * (0.23 + metrics.mid * 0.05 + metrics.beatPulse * 0.025),
      color: palette.primary,
      fillAlpha: 0.44,
      strokeAlpha: 0.95,
      phaseShift: 0,
      symmetric: true,
    },
    {
      usableFraction: 0.74,
      maxH: height * (0.145 + metrics.treble * 0.045),
      color: palette.text,
      fillAlpha: 0.2,
      strokeAlpha: 0.68,
      phaseShift: 2.1,
      symmetric: true,
    },
  ];

  ctx.save();

  layers.forEach((layer, idx) => {
    const smoothVals = sampleSmoothSpectrum(frequencyData, nodes + 1, {
      usableFraction: layer.usableFraction,
      smoothingPasses: 3,
      symmetric: layer.symmetric,
      idleWave,
      phase: phase + layer.phaseShift,
      curveGamma: 0.85,
      beatBoost: metrics.beatPulse * 0.2,
    });

    const crestPts: Array<{ x: number; y: number }> = [];
    const reflPts: Array<{ x: number; y: number }> = [];

    for (let i = 0; i <= nodes; i++) {
      const t = i / nodes;
      const x = marginX + t * spanW;
      const taper = Math.pow(Math.sin(t * Math.PI), 0.72);
      const lift = (minDim * 0.008 + smoothVals[i] * layer.maxH) * taper;
      crestPts.push({ x, y: horizonY - lift });
      reflPts.push({ x, y: horizonY + lift * 0.42 });
    }

    // Upper crystalline mountain silhouette
    ctx.beginPath();
    ctx.moveTo(marginX, horizonY);
    traceSmoothBezierCurve(ctx, crestPts, false);
    ctx.lineTo(marginX + spanW, horizonY);
    ctx.closePath();

    const upGrad = ctx.createLinearGradient(0, horizonY - layer.maxH, 0, horizonY);
    upGrad.addColorStop(0, hexToRgba(layer.color, layer.fillAlpha + metrics.beatPulse * 0.1));
    upGrad.addColorStop(0.75, hexToRgba(layer.color, layer.fillAlpha * 0.28));
    upGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = upGrad;
    ctx.fill();

    // Specular ridge crest stroke
    if (idx === 1) {
      ctx.shadowColor = hexToRgba(layer.color, 0.65);
      ctx.shadowBlur = computeAlignedShadowBlur(10 + metrics.beatPulse * 8, minDim);
    }
    ctx.beginPath();
    traceSmoothBezierCurve(ctx, crestPts, true);
    ctx.strokeStyle = hexToRgba(layer.color, layer.strokeAlpha);
    ctx.lineWidth = (idx === 1 ? 2.4 : 1.5) * scale;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Soft glassy mirror reflection beneath the horizon waterline
    ctx.beginPath();
    ctx.moveTo(marginX, horizonY);
    traceSmoothBezierCurve(ctx, reflPts, false);
    ctx.lineTo(marginX + spanW, horizonY);
    ctx.closePath();

    const refGrad = ctx.createLinearGradient(0, horizonY, 0, horizonY + layer.maxH * 0.45);
    refGrad.addColorStop(0, hexToRgba(layer.color, layer.fillAlpha * 0.42));
    refGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = refGrad;
    ctx.fill();
  });

  // Crisp glowing waterline rule
  const waterGrad = ctx.createLinearGradient(marginX, horizonY, marginX + spanW, horizonY);
  waterGrad.addColorStop(0, 'rgba(255,255,255,0)');
  waterGrad.addColorStop(0.18, hexToRgba(palette.primary, 0.55 + metrics.beatPulse * 0.35));
  waterGrad.addColorStop(0.5, hexToRgba(palette.text, 0.75));
  waterGrad.addColorStop(0.82, hexToRgba(palette.secondary, 0.55 + metrics.beatPulse * 0.35));
  waterGrad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = waterGrad;
  ctx.fillRect(marginX, horizonY - 1 * scale, spanW, 2 * scale);

  ctx.restore();
}

/**
 * Celestial Ring template: open-center floating studio ring with sweeping comet
 * arcs, smooth harmonic outer petals, and outward-drifting starlight (middle stays empty).
 */
function drawStarfieldRing(
  ctx: Canvas2DContext,
  cx: number,
  cy: number,
  minDim: number,
  currentTime: number,
  frequencyData: Uint8Array,
  metrics: AudioMetrics,
  palette: PalettePreset,
  idleWave: number
): void {
  const scale = minDim / 720;
  const apertureRadius = computeEmptyCenterApertureRadius(minDim, 'starfield-ring', metrics.beatPulse);
  const baseRadius = apertureRadius + metrics.bass * minDim * 0.015;
  const phase = currentTime + (idleWave > 0 ? performance.now() * 0.0008 : 0);

  const smoothVals = sampleSmoothSpectrum(frequencyData, 64, {
    usableFraction: 0.6,
    smoothingPasses: 3,
    circular: true,
    idleWave,
    phase: phase * 1.1,
    curveGamma: 0.85,
    beatBoost: metrics.beatPulse * 0.24,
  });

  ctx.save();

  // 1. Outward-drifting starlight bokeh particles (strictly outside apertureRadius)
  const starCount = 44;
  for (let i = 0; i < starCount; i++) {
    const seedAngle = ((i * 2.399963229728653) + phase * (0.04 + (i % 5) * 0.012)) % (Math.PI * 2);
    const life = (phase * (0.16 + (i % 4) * 0.045) + i * 0.137) % 1;
    const dist = baseRadius * 1.06 + Math.pow(life, 1.3) * minDim * (0.28 + metrics.bass * 0.05);
    const alpha = Math.sin(life * Math.PI) * (0.25 + metrics.overall * 0.45 + metrics.beatPulse * 0.25);
    const starR = (1.1 + (1 - life) * 2.2 + metrics.beatPulse * 0.8) * scale;

    const sx = cx + Math.cos(seedAngle) * dist;
    const sy = cy + Math.sin(seedAngle) * dist;

    ctx.beginPath();
    ctx.arc(sx, sy, starR, 0, Math.PI * 2);
    ctx.fillStyle = hexToRgba(i % 3 === 0 ? palette.primary : i % 3 === 1 ? palette.secondary : palette.text, alpha);
    ctx.fill();
  }

  // 2. Smooth harmonic petal ring outside aperture (stroke only — center stays 100% open)
  const petalPts = buildClosedRadialSplinePoints(
    cx,
    cy,
    baseRadius + 6 * scale,
    smoothVals,
    minDim * (0.13 + metrics.beatPulse * 0.03),
    phase * 0.14
  );
  ctx.beginPath();
  traceClosedSmoothLoop(ctx, petalPts);
  ctx.strokeStyle = hexToRgba(palette.secondary, 0.5 + metrics.mid * 0.35);
  ctx.lineWidth = 1.6 * scale;
  ctx.stroke();

  // 3. Base precision aperture ring
  ctx.beginPath();
  ctx.arc(cx, cy, baseRadius, 0, Math.PI * 2);
  ctx.strokeStyle = hexToRgba(palette.text, 0.24 + metrics.beatPulse * 0.2);
  ctx.lineWidth = 1.2 * scale;
  ctx.stroke();

  // 4. Sweeping luminous orbital comet arcs hugging the empty ring perimeter
  const cometArcs = [
    { radiusOffset: 0, speed: 0.72, span: 1.05, color: palette.primary, width: 3.4, offsetAngle: 0 },
    { radiusOffset: 0, speed: 0.72, span: 0.85, color: palette.secondary, width: 2.8, offsetAngle: Math.PI },
    { radiusOffset: 10 * scale, speed: -0.48, span: 0.9, color: palette.secondary, width: 2.2, offsetAngle: 1.1 },
    { radiusOffset: 10 * scale, speed: -0.48, span: 0.7, color: palette.primary, width: 2.0, offsetAngle: 4.2 },
    { radiusOffset: 20 * scale, speed: 0.3, span: 0.65, color: palette.text, width: 1.4, offsetAngle: 2.4 },
  ];

  ctx.lineCap = 'round';
  cometArcs.forEach((arc) => {
    const headAngle = phase * arc.speed + arc.offsetAngle;
    const r = baseRadius + arc.radiusOffset + metrics.beatPulse * 4 * scale;
    const dir = arc.speed >= 0 ? 1 : -1;
    const segments = 14;

    for (let s = 0; s < segments; s++) {
      const f0 = s / segments;
      const f1 = (s + 1) / segments;
      const a0 = headAngle - dir * f0 * arc.span;
      const a1 = headAngle - dir * f1 * arc.span;
      const segAlpha = Math.pow(1 - f0, 1.7) * (0.72 + metrics.beatPulse * 0.25);

      ctx.beginPath();
      ctx.arc(cx, cy, r, a0, a1, dir > 0);
      ctx.strokeStyle = hexToRgba(arc.color, segAlpha);
      ctx.lineWidth = Math.max(0.8, arc.width * (1 - f0 * 0.65) * scale);
      ctx.stroke();
    }

    // Bright comet head sparkle
    const hx = cx + Math.cos(headAngle) * r;
    const hy = cy + Math.sin(headAngle) * r;
    ctx.beginPath();
    ctx.arc(hx, hy, (arc.width * 0.75 + metrics.beatPulse * 1.4) * scale, 0, Math.PI * 2);
    ctx.fillStyle = palette.text;
    ctx.fill();
  });

  ctx.restore();
}

function drawBeatPulseBloom(
  ctx: Canvas2DContext,
  width: number,
  height: number,
  cx: number,
  cy: number,
  minDim: number,
  pulse: BeatPulseVisuals,
  palette: PalettePreset
): void {
  if (pulse.flashAlpha <= 0.005) return;

  ctx.save();
  const flashGrad = ctx.createRadialGradient(
    cx,
    cy,
    minDim * 0.03,
    cx,
    cy,
    Math.max(width, height) * 0.62
  );
  flashGrad.addColorStop(0, hexToRgba(palette.primary, pulse.flashAlpha));
  flashGrad.addColorStop(0.45, hexToRgba(palette.secondary, pulse.flashAlpha * 0.35));
  flashGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = flashGrad;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();
}

function drawBeatPulseOverlay(
  ctx: Canvas2DContext,
  width: number,
  height: number,
  cx: number,
  cy: number,
  minDim: number,
  pulse: BeatPulseVisuals,
  palette: PalettePreset
): void {
  const scale = minDim / 720;

  ctx.save();

  // 1. Expanding radial BPM shockwave ring
  if (pulse.ringAlpha > 0.01) {
    const primaryRadius = minDim * pulse.ringRadiusFactor;
    ctx.beginPath();
    ctx.arc(cx, cy, primaryRadius, 0, Math.PI * 2);
    ctx.strokeStyle = hexToRgba(palette.primary, pulse.ringAlpha);
    ctx.lineWidth = Math.max(1.5, (2.2 + pulse.intensity * 2.4) * scale);
    ctx.stroke();

    // Secondary harmonic echo ring trailing just inside the shockwave
    if (pulse.ringProgress > 0.12) {
      const echoRadius = minDim * Math.max(0.11, pulse.ringRadiusFactor - 0.075);
      ctx.beginPath();
      ctx.arc(cx, cy, echoRadius, 0, Math.PI * 2);
      ctx.strokeStyle = hexToRgba(palette.secondary, pulse.ringAlpha * 0.48);
      ctx.lineWidth = Math.max(1, 1.5 * scale);
      ctx.stroke();
    }
  }

  // 2. Crisp perimeter frame pulse aligned to exact beat detection
  if (pulse.borderAlpha > 0.01) {
    const borderWidth = Math.max(2, 2.5 * pulse.borderWidthScale * scale);
    const inset = borderWidth / 2;
    ctx.strokeStyle = hexToRgba(palette.primary, pulse.borderAlpha);
    ctx.lineWidth = borderWidth;
    ctx.strokeRect(inset, inset, width - borderWidth, height - borderWidth);
  }

  ctx.restore();
}

function drawSmoothOpenCurve(
  ctx: Canvas2DContext,
  points: ReadonlyArray<{ x: number; y: number }>
): void {
  if (points.length < 2) return;
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length - 1; i++) {
    const midX = (points[i].x + points[i + 1].x) * 0.5;
    const midY = (points[i].y + points[i + 1].y) * 0.5;
    ctx.quadraticCurveTo(points[i].x, points[i].y, midX, midY);
  }
  const last = points[points.length - 1];
  ctx.lineTo(last.x, last.y);
}

/**
 * Renders the user-selected Waveform Style (Line, Bars, Circular, or Particle Stream)
 * directly from live audio amplitude (`timeDomainData` + `frequencyData` + `metrics`).
 */
export function drawWaveformStyleLayer(
  ctx: Canvas2DContext,
  style: Exclude<WaveformStyleId, 'auto'>,
  width: number,
  height: number,
  cx: number,
  cy: number,
  minDim: number,
  currentTime: number,
  frequencyData: Uint8Array,
  timeDomainData: Uint8Array,
  metrics: AudioMetrics,
  palette: PalettePreset,
  idleWave: number
): void {
  const scale = minDim / 720;
  const beatBoost = 1 + metrics.beatPulse * 0.24;

  ctx.save();

  if (style === 'line') {
    const samples = sampleWaveformAmplitudes(timeDomainData, frequencyData, 96, idleWave, currentTime);
    const maxAmp = height * 0.22 * beatBoost;
    const mainPts = buildLineWaveformPoints(samples, width, cy, maxAmp);
    const echoPts = buildLineWaveformPoints(
      samples.map((s) => ({ ...s, signed: -s.signed * 0.64 })),
      width,
      cy,
      maxAmp
    );

    // Subtle horizontal reference axis
    ctx.beginPath();
    ctx.moveTo(width * 0.07, cy);
    ctx.lineTo(width * 0.93, cy);
    ctx.strokeStyle = hexToRgba(palette.text, 0.12);
    ctx.lineWidth = Math.max(1, scale);
    ctx.stroke();

    const grad = ctx.createLinearGradient(width * 0.07, cy, width * 0.93, cy);
    grad.addColorStop(0, palette.secondary);
    grad.addColorStop(0.5, palette.primary);
    grad.addColorStop(1, palette.secondary);

    // Secondary mirrored harmonic ribbon
    drawSmoothOpenCurve(ctx, echoPts);
    ctx.strokeStyle = hexToRgba(palette.secondary, 0.45);
    ctx.lineWidth = Math.max(1.5, 2.4 * scale);
    ctx.lineCap = 'round';
    ctx.stroke();

    // Soft outer luminous stroke
    ctx.shadowColor = hexToRgba(palette.primary, 0.72);
    ctx.shadowBlur = computeAlignedShadowBlur(16, minDim);
    drawSmoothOpenCurve(ctx, mainPts);
    ctx.strokeStyle = grad;
    ctx.lineWidth = Math.max(2.5, 4.4 * scale);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke();

    // Crisp bright inner filament
    ctx.shadowBlur = 0;
    drawSmoothOpenCurve(ctx, mainPts);
    ctx.strokeStyle = hexToRgba(palette.text, 0.85);
    ctx.lineWidth = Math.max(1, 1.5 * scale);
    ctx.stroke();
  } else if (style === 'bars') {
    const samples = sampleWaveformAmplitudes(timeDomainData, frequencyData, 56, idleWave, currentTime);
    const maxHalfH = height * 0.24 * beatBoost;
    const rects = buildBarsWaveformRects(samples, width, cy, maxHalfH);

    for (let i = 0; i < rects.length; i++) {
      const r = rects[i];
      const barGrad = ctx.createLinearGradient(r.x, r.y, r.x, r.y + r.height);
      barGrad.addColorStop(0, palette.primary);
      barGrad.addColorStop(0.5, palette.secondary);
      barGrad.addColorStop(1, palette.primary);

      ctx.fillStyle = barGrad;
      ctx.shadowColor = hexToRgba(palette.primary, 0.35 + r.intensity * 0.45);
      ctx.shadowBlur = computeAlignedShadowBlur(6 + r.intensity * 10, minDim);
      ctx.beginPath();
      const radius = Math.min(r.width * 0.5, 6 * scale);
      if (typeof ctx.roundRect === 'function') {
        ctx.roundRect(r.x, r.y, r.width, r.height, radius);
      } else {
        ctx.rect(r.x, r.y, r.width, r.height);
      }
      ctx.fill();

      // Crisp floating peak bead above each bar
      ctx.shadowBlur = 0;
      ctx.fillStyle = hexToRgba(palette.text, 0.72 + r.intensity * 0.28);
      const capH = Math.max(2, 2.8 * scale);
      ctx.fillRect(r.x, r.capY - capH, r.width, capH);
    }
  } else if (style === 'circular') {
    const samples = sampleWaveformAmplitudes(timeDomainData, frequencyData, 72, idleWave, currentTime);
    const apertureRadius = computeEmptyCenterApertureRadius(minDim, 'radial-pulse', metrics.beatPulse);
    const maxDisp = minDim * 0.145 * beatBoost;
    const outerPts = buildCircularWaveformPoints(samples, cx, cy, apertureRadius, maxDisp, currentTime);
    const secondaryPts = buildCircularWaveformPoints(
      samples.map((s) => ({ ...s, magnitude: s.magnitude * 0.58 })),
      cx,
      cy,
      apertureRadius * 1.02,
      maxDisp * 0.8,
      -currentTime * 0.75
    );

    // Clean open-center boundary ring
    ctx.beginPath();
    ctx.arc(cx, cy, apertureRadius * 0.96, 0, Math.PI * 2);
    ctx.strokeStyle = hexToRgba(palette.primary, 0.36 + metrics.beatPulse * 0.25);
    ctx.lineWidth = Math.max(1.2, 1.8 * scale);
    ctx.stroke();

    // Outward radial amplitude rays anchored strictly outside the open aperture
    ctx.lineCap = 'round';
    for (let i = 0; i < outerPts.length; i += 2) {
      const p = outerPts[i];
      const innerX = cx + Math.cos(p.angle) * apertureRadius;
      const innerY = cy + Math.sin(p.angle) * apertureRadius;
      ctx.beginPath();
      ctx.moveTo(innerX, innerY);
      ctx.lineTo(p.x, p.y);
      ctx.strokeStyle = hexToRgba(
        i % 4 === 0 ? palette.primary : palette.secondary,
        0.34 + p.amplitude * 0.52
      );
      ctx.lineWidth = Math.max(1.4, (1.8 + p.amplitude * 2.2) * scale);
      ctx.stroke();
    }

    // Secondary counter-flowing spline loop
    traceClosedSmoothLoop(ctx, secondaryPts);
    ctx.strokeStyle = hexToRgba(palette.secondary, 0.55);
    ctx.lineWidth = Math.max(1.4, 2.2 * scale);
    ctx.stroke();

    // Primary luminous outer circular waveform spline
    ctx.shadowColor = hexToRgba(palette.primary, 0.78);
    ctx.shadowBlur = computeAlignedShadowBlur(16, minDim);
    traceClosedSmoothLoop(ctx, outerPts);
    ctx.strokeStyle = palette.primary;
    ctx.lineWidth = Math.max(2.2, 3.6 * scale);
    ctx.stroke();

    ctx.shadowBlur = 0;
    traceClosedSmoothLoop(ctx, outerPts);
    ctx.strokeStyle = hexToRgba(palette.text, 0.82);
    ctx.lineWidth = Math.max(1, 1.3 * scale);
    ctx.stroke();
  } else if (style === 'particles') {
    const samples = sampleWaveformAmplitudes(timeDomainData, frequencyData, 64, idleWave, currentTime);
    const maxAmp = height * 0.23 * beatBoost;
    const carrierPts = buildLineWaveformPoints(samples, width, cy, maxAmp * 0.78);
    const nodes = buildParticleStreamNodes(
      samples,
      width,
      cy,
      maxAmp,
      currentTime,
      metrics.beatPulse,
      3
    );

    // Subtle luminous carrier ribbon guiding the particle flow
    drawSmoothOpenCurve(ctx, carrierPts);
    ctx.strokeStyle = hexToRgba(palette.primary, 0.24 + metrics.beatPulse * 0.14);
    ctx.lineWidth = Math.max(1.2, 1.8 * scale);
    ctx.stroke();

    ctx.lineCap = 'round';
    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i];
      const color = node.useSecondary ? palette.secondary : palette.primary;

      // Trailing flow streak behind each particle
      const streakGrad = ctx.createLinearGradient(
        node.x - node.streakLength * scale,
        node.y,
        node.x,
        node.y
      );
      streakGrad.addColorStop(0, 'rgba(0,0,0,0)');
      streakGrad.addColorStop(1, hexToRgba(color, node.alpha * 0.72));
      ctx.beginPath();
      ctx.moveTo(node.x - node.streakLength * scale, node.y);
      ctx.lineTo(node.x, node.y);
      ctx.strokeStyle = streakGrad;
      ctx.lineWidth = Math.max(1, node.radius * 0.85 * scale);
      ctx.stroke();

      // Glowing particle core
      ctx.beginPath();
      ctx.arc(node.x, node.y, node.radius * scale, 0, Math.PI * 2);
      ctx.fillStyle = hexToRgba(color, node.alpha);
      ctx.fill();

      // Specular bright highlight on peak-energy particles
      if (node.radius > 3.2) {
        ctx.beginPath();
        ctx.arc(node.x, node.y, node.radius * 0.42 * scale, 0, Math.PI * 2);
        ctx.fillStyle = hexToRgba(palette.text, Math.min(0.95, node.alpha * 1.1));
        ctx.fill();
      }
    }
  }

  ctx.restore();
}

// ============================================================================
// TRGVC Studio v2.0 New Studio Visualizer Templates
// ============================================================================

/**
 * 15. Retro Horizon Grid (cyber-grid)
 * Synthwave perspective plane with beat-driven traveling grid lines, sliced solar orb,
 * and glowing FFT mountain ridges along the horizon.
 */
function drawCyberGrid(
  ctx: Canvas2DContext,
  width: number,
  height: number,
  cy: number,
  minDim: number,
  currentTime: number,
  frequencyData: Uint8Array,
  metrics: AudioMetrics,
  palette: PalettePreset,
  idleWave: number
): void {
  const scale = minDim / 720;
  const horizonY = cy + height * 0.04;
  const sunRadius = minDim * (0.145 + metrics.beatPulse * 0.022 + metrics.bass * 0.018);
  const sunCy = horizonY - sunRadius * 0.52;
  const cx = width * 0.5;

  ctx.save();

  // Sliced Retro Horizon Sun
  const sunGrad = ctx.createLinearGradient(cx, sunCy - sunRadius, cx, horizonY);
  sunGrad.addColorStop(0, palette.secondary);
  sunGrad.addColorStop(0.55, palette.primary);
  sunGrad.addColorStop(1, hexToRgba(palette.primary, 0.25));

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, sunCy, sunRadius, 0, Math.PI * 2);
  if (typeof ctx.clip === 'function') {
    ctx.clip();
  }
  ctx.fillStyle = sunGrad;
  ctx.fillRect(cx - sunRadius, sunCy - sunRadius, sunRadius * 2, sunRadius * 2);

  // Horizontal retro sun cutouts
  ctx.fillStyle = palette.background;
  for (let s = 0; s < 6; s++) {
    const sliceY = sunCy + sunRadius * (0.08 + s * 0.145);
    const sliceH = Math.max(1.5, (1.6 + s * 1.35) * scale);
    ctx.fillRect(cx - sunRadius - 2, sliceY, sunRadius * 2 + 4, sliceH);
  }
  ctx.restore();

  // FFT Mountain Ridge Silhouette on the Horizon
  const ridgeBins = sampleSmoothSpectrum(frequencyData, 48, {
    symmetric: true,
    smoothingPasses: 2,
    idleWave,
    phase: currentTime * 1.4,
    beatBoost: metrics.beatPulse * 0.28,
  });

  ctx.beginPath();
  ctx.moveTo(0, horizonY);
  for (let i = 0; i < ridgeBins.length; i++) {
    const x = (i / (ridgeBins.length - 1)) * width;
    const edgeFade = Math.sin((i / (ridgeBins.length - 1)) * Math.PI);
    const peakH = ridgeBins[i] * minDim * 0.22 * (0.35 + edgeFade * 0.65);
    ctx.lineTo(x, horizonY - peakH);
  }
  ctx.lineTo(width, horizonY);
  ctx.closePath();

  const ridgeFill = ctx.createLinearGradient(0, horizonY - minDim * 0.24, 0, horizonY);
  ridgeFill.addColorStop(0, hexToRgba(palette.secondary, 0.42));
  ridgeFill.addColorStop(1, hexToRgba(palette.background, 0.92));
  ctx.fillStyle = ridgeFill;
  ctx.fill();

  ctx.strokeStyle = palette.primary;
  ctx.lineWidth = Math.max(1.5, 2.2 * scale);
  ctx.shadowColor = hexToRgba(palette.primary, 0.75);
  ctx.shadowBlur = computeAlignedShadowBlur(10, minDim);
  ctx.stroke();
  ctx.shadowBlur = 0;

  // Perspective Traveling Floor Grid
  const floorHeight = Math.max(1, height - horizonY);
  const travel = (currentTime * (0.85 + metrics.bass * 0.5)) % 1;

  // Perspective radial depth lines
  const colCount = 16;
  ctx.strokeStyle = hexToRgba(palette.primary, 0.44 + metrics.beatPulse * 0.24);
  ctx.lineWidth = Math.max(1, 1.35 * scale);
  ctx.beginPath();
  for (let i = -colCount / 2; i <= colCount / 2; i++) {
    const norm = i / (colCount / 2);
    const topX = cx + norm * width * 0.16;
    const botX = cx + norm * width * 1.38;
    ctx.moveTo(topX, horizonY);
    ctx.lineTo(botX, height);
  }
  ctx.stroke();

  // Perspective horizontal scan ribs accelerating toward viewer
  const rowCount = 12;
  for (let r = 0; r < rowCount; r++) {
    const t = (r + travel) / rowCount;
    const persp = t * t * t;
    const y = horizonY + persp * floorHeight;
    const alpha = Math.min(0.9, 0.16 + persp * 0.62 + metrics.beatPulse * 0.14);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.strokeStyle = hexToRgba(r % 2 === 0 ? palette.secondary : palette.primary, alpha);
    ctx.lineWidth = Math.max(1, (1 + persp * 1.8) * scale);
    ctx.stroke();
  }

  // Horizon Laser Line
  ctx.beginPath();
  ctx.moveTo(0, horizonY);
  ctx.lineTo(width, horizonY);
  ctx.strokeStyle = hexToRgba(palette.text, 0.72 + metrics.beatPulse * 0.24);
  ctx.lineWidth = Math.max(1.5, 2.2 * scale);
  ctx.stroke();

  ctx.restore();
}

/**
 * 16. Harmonic Helix (dna-helix)
 * Counter-rotating twin sinusoidal energy strands with spectrum-modulated harmonic rungs
 * and depth-shaded glowing nucleotide nodes.
 */
function drawDnaHelix(
  ctx: Canvas2DContext,
  width: number,
  _height: number,
  cy: number,
  minDim: number,
  currentTime: number,
  frequencyData: Uint8Array,
  metrics: AudioMetrics,
  palette: PalettePreset,
  idleWave: number
): void {
  const scale = minDim / 720;
  const nodeCount = 36;
  const spectrum = sampleSmoothSpectrum(frequencyData, nodeCount, {
    symmetric: true,
    smoothingPasses: 2,
    idleWave,
    phase: currentTime * 1.6,
    beatBoost: metrics.beatPulse * 0.3,
  });

  const marginX = width * 0.08;
  const spanW = width - marginX * 2;
  const baseAmp = minDim * (0.145 + metrics.bass * 0.045 + metrics.beatPulse * 0.025);
  const spin = currentTime * 2.15;

  const strandA: Array<{ x: number; y: number; depth: number; energy: number }> = [];
  const strandB: Array<{ x: number; y: number; depth: number; energy: number }> = [];

  for (let i = 0; i < nodeCount; i++) {
    const t = i / (nodeCount - 1);
    const x = marginX + t * spanW;
    const energy = spectrum[i];
    const amp = baseAmp * (0.65 + energy * 0.65);
    const angle = t * Math.PI * 3.5 + spin;
    const sinV = Math.sin(angle);
    const cosV = Math.cos(angle);
    strandA.push({ x, y: cy + sinV * amp, depth: cosV, energy });
    strandB.push({ x, y: cy - sinV * amp, depth: -cosV, energy });
  }

  ctx.save();
  ctx.lineCap = 'round';

  // Harmonic Cross-Rungs connecting both strands
  for (let i = 0; i < nodeCount; i++) {
    const a = strandA[i];
    const b = strandB[i];
    const rungGrad = ctx.createLinearGradient(a.x, a.y, b.x, b.y);
    rungGrad.addColorStop(0, hexToRgba(palette.primary, 0.35 + a.energy * 0.5));
    rungGrad.addColorStop(0.5, hexToRgba(palette.text, 0.25 + a.energy * 0.45));
    rungGrad.addColorStop(1, hexToRgba(palette.secondary, 0.35 + b.energy * 0.5));
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.strokeStyle = rungGrad;
    ctx.lineWidth = Math.max(1.2, (1.4 + a.energy * 2.2) * scale);
    ctx.stroke();
  }

  // Smooth Luminous Backbone Ribbons
  const drawRibbon = (pts: typeof strandA, color: string) => {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length - 1; i++) {
      const midX = (pts[i].x + pts[i + 1].x) * 0.5;
      const midY = (pts[i].y + pts[i + 1].y) * 0.5;
      ctx.quadraticCurveTo(pts[i].x, pts[i].y, midX, midY);
    }
    const last = pts[pts.length - 1];
    ctx.lineTo(last.x, last.y);
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(2.2, 3.2 * scale);
    ctx.shadowColor = hexToRgba(color, 0.72);
    ctx.shadowBlur = computeAlignedShadowBlur(12, minDim);
    ctx.stroke();
    ctx.shadowBlur = 0;
  };

  drawRibbon(strandA, palette.primary);
  drawRibbon(strandB, palette.secondary);

  // Depth-shaded Nucleotide Nodes
  for (let i = 0; i < nodeCount; i++) {
    for (const [pt, color] of [
      [strandA[i], palette.primary],
      [strandB[i], palette.secondary],
    ] as const) {
      const depthNorm = (pt.depth + 1) * 0.5;
      const r = Math.max(2, (2.8 + depthNorm * 3.8 + pt.energy * 3.2) * scale);
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
      ctx.fillStyle = hexToRgba(color, 0.35 + depthNorm * 0.65);
      ctx.fill();
      if (depthNorm > 0.65) {
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, r * 0.42, 0, Math.PI * 2);
        ctx.fillStyle = hexToRgba(palette.text, 0.85);
        ctx.fill();
      }
    }
  }

  ctx.restore();
}

/**
 * 17. Plasma Core (liquid-orb)
 * Organic multi-lobe harmonic morphing energy orb with layered radial plasma gradients
 * and beat-reactive orbiting filaments.
 */
function drawLiquidOrb(
  ctx: Canvas2DContext,
  cx: number,
  cy: number,
  minDim: number,
  currentTime: number,
  frequencyData: Uint8Array,
  metrics: AudioMetrics,
  palette: PalettePreset,
  idleWave: number
): void {
  const scale = minDim / 720;
  const spectrum = sampleSmoothSpectrum(frequencyData, 64, {
    circular: true,
    smoothingPasses: 3,
    idleWave,
    phase: currentTime * 1.4,
    beatBoost: metrics.beatPulse * 0.32,
  });

  const baseRadius = minDim * (0.165 + metrics.bass * 0.038 + metrics.beatPulse * 0.025);
  const amp = minDim * (0.095 + metrics.overall * 0.045);

  ctx.save();

  // 3 Concentric Morphing Plasma Shells
  const layers = [
    { rot: currentTime * 0.35, radiusScale: 1.18, ampScale: 1.15, color: palette.secondary, alpha: 0.24 },
    { rot: -currentTime * 0.55, radiusScale: 1.0, ampScale: 1.0, color: palette.primary, alpha: 0.48 },
    { rot: currentTime * 0.8, radiusScale: 0.76, ampScale: 0.72, color: palette.text, alpha: 0.22 },
  ];

  for (const layer of layers) {
    const deformed = new Float32Array(spectrum.length);
    for (let i = 0; i < spectrum.length; i++) {
      const a = (i / spectrum.length) * Math.PI * 2;
      const harmonic =
        0.18 * Math.sin(a * 3 + currentTime * 1.8) +
        0.12 * Math.cos(a * 5 - currentTime * 1.3);
      deformed[i] = Math.max(0, spectrum[i] * layer.ampScale + harmonic * 0.45);
    }

    const pts = buildClosedRadialSplinePoints(
      cx,
      cy,
      baseRadius * layer.radiusScale,
      deformed,
      amp,
      layer.rot
    );

    const grad = ctx.createRadialGradient(
      cx - baseRadius * 0.22,
      cy - baseRadius * 0.22,
      baseRadius * 0.08,
      cx,
      cy,
      baseRadius * layer.radiusScale + amp
    );
    grad.addColorStop(0, hexToRgba(palette.text, layer.alpha * 1.15));
    grad.addColorStop(0.45, hexToRgba(layer.color, layer.alpha));
    grad.addColorStop(1, hexToRgba(layer.color, 0.04));

    ctx.beginPath();
    traceClosedSmoothLoop(ctx, pts);
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.strokeStyle = hexToRgba(layer.color, Math.min(0.95, layer.alpha * 1.65));
    ctx.lineWidth = Math.max(1.5, 2.4 * scale);
    ctx.shadowColor = hexToRgba(layer.color, 0.7);
    ctx.shadowBlur = computeAlignedShadowBlur(14, minDim);
    ctx.stroke();
    ctx.shadowBlur = 0;
  }

  // Specular Core Pulse Highlight
  const coreR = baseRadius * (0.42 + metrics.beatPulse * 0.14);
  const coreGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, coreR);
  coreGrad.addColorStop(0, hexToRgba(palette.text, 0.72));
  coreGrad.addColorStop(0.5, hexToRgba(palette.primary, 0.35));
  coreGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.beginPath();
  ctx.arc(cx, cy, coreR, 0, Math.PI * 2);
  ctx.fillStyle = coreGrad;
  ctx.fill();

  ctx.restore();
}

/**
 * 18. Sacred Geometry (poly-mandala) — Empty-Center Template
 * Counter-rotating hexagonal & dodecagonal geometric rings strictly outside the open
 * center aperture so logos or cover art remain crystal clear.
 */
function drawPolyMandala(
  ctx: Canvas2DContext,
  cx: number,
  cy: number,
  minDim: number,
  currentTime: number,
  frequencyData: Uint8Array,
  metrics: AudioMetrics,
  palette: PalettePreset,
  idleWave: number
): void {
  const scale = minDim / 720;
  const aperture = computeEmptyCenterApertureRadius(minDim, 'poly-mandala', metrics.beatPulse);
  const spectrum = sampleSmoothSpectrum(frequencyData, 24, {
    circular: true,
    smoothingPasses: 2,
    idleWave,
    phase: currentTime * 1.2,
    beatBoost: metrics.beatPulse * 0.35,
  });

  ctx.save();

  const drawPolygonRing = (
    sides: number,
    radius: number,
    rot: number,
    color: string,
    lineW: number,
    energyScale: number
  ) => {
    ctx.beginPath();
    for (let i = 0; i <= sides; i++) {
      const idx = i % sides;
      const spec = spectrum[idx % spectrum.length];
      const angle = (idx / sides) * Math.PI * 2 + rot;
      const r = radius + spec * minDim * energyScale;
      const x = cx + Math.cos(angle) * r;
      const y = cy + Math.sin(angle) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.strokeStyle = color;
    ctx.lineWidth = lineW;
    ctx.stroke();
  };

  // Clean open-center boundary ring
  ctx.beginPath();
  ctx.arc(cx, cy, aperture, 0, Math.PI * 2);
  ctx.strokeStyle = hexToRgba(palette.primary, 0.55 + metrics.beatPulse * 0.3);
  ctx.lineWidth = Math.max(1.5, 2 * scale);
  ctx.stroke();

  // Inner counter-rotating twin hexagrams (strictly >= aperture * 1.06)
  ctx.shadowColor = hexToRgba(palette.primary, 0.72);
  ctx.shadowBlur = computeAlignedShadowBlur(12, minDim);
  drawPolygonRing(
    6,
    aperture * 1.12,
    currentTime * 0.28,
    palette.primary,
    Math.max(2, 2.8 * scale),
    0.055
  );
  drawPolygonRing(
    6,
    aperture * 1.12,
    -currentTime * 0.28 + Math.PI / 6,
    palette.secondary,
    Math.max(1.8, 2.4 * scale),
    0.055
  );

  // Outer rotating dodecagon & filigree radial spokes
  const outerBase = aperture * 1.48;
  drawPolygonRing(
    12,
    outerBase,
    currentTime * 0.16,
    hexToRgba(palette.text, 0.55 + metrics.beatPulse * 0.32),
    Math.max(1.4, 1.8 * scale),
    0.085
  );
  ctx.shadowBlur = 0;

  // Radial vertex nodes & spokes strictly outside aperture
  const spokes = 12;
  for (let i = 0; i < spokes; i++) {
    const spec = spectrum[(i * 2) % spectrum.length];
    const angle = (i / spokes) * Math.PI * 2 + currentTime * 0.16;
    const r0 = aperture * 1.04;
    const r1 = outerBase + spec * minDim * 0.105;
    const x0 = cx + Math.cos(angle) * r0;
    const y0 = cy + Math.sin(angle) * r0;
    const x1 = cx + Math.cos(angle) * r1;
    const y1 = cy + Math.sin(angle) * r1;

    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.strokeStyle = hexToRgba(i % 2 === 0 ? palette.primary : palette.secondary, 0.42 + spec * 0.48);
    ctx.lineWidth = Math.max(1.2, 1.7 * scale);
    ctx.stroke();

    // Glowing geometric node at outer tip
    ctx.beginPath();
    ctx.arc(x1, y1, Math.max(2, (2.6 + spec * 3.4) * scale), 0, Math.PI * 2);
    ctx.fillStyle = i % 2 === 0 ? palette.primary : palette.secondary;
    ctx.fill();
  }

  ctx.restore();
}

/**
 * Mirror Horizon — Sleek symmetric studio bars reflecting softly across a crisp glass horizon line.
 */
function drawMirrorHorizon(
  ctx: Canvas2DContext,
  width: number,
  height: number,
  cy: number,
  minDim: number,
  currentTime: number,
  frequencyData: Uint8Array,
  metrics: AudioMetrics,
  palette: PalettePreset,
  peakCaps: Float32Array,
  idleWave: number
): void {
  const scale = minDim / 720;
  const bars = 56;
  const smooth = sampleSmoothSpectrum(frequencyData, bars, {
    usableFraction: 0.64,
    smoothingPasses: 2,
    symmetric: true,
    idleWave,
    phase: currentTime * 1.1,
    curveGamma: 0.84,
    beatBoost: metrics.beatPulse * 0.16,
  });

  const usableW = width * 0.82;
  const startX = (width - usableW) / 2;
  const step = usableW / bars;
  const barW = Math.max(2.5, step * 0.62);
  const maxUpH = height * 0.27;
  const horizonY = cy + minDim * 0.04;

  ctx.save();

  // Subtle horizon line
  const lineGrad = ctx.createLinearGradient(startX, horizonY, startX + usableW, horizonY);
  lineGrad.addColorStop(0, 'rgba(255,255,255,0)');
  lineGrad.addColorStop(0.2, hexToRgba(palette.primary, 0.45));
  lineGrad.addColorStop(0.5, hexToRgba(palette.text, 0.65));
  lineGrad.addColorStop(0.8, hexToRgba(palette.secondary, 0.45));
  lineGrad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = lineGrad;
  ctx.fillRect(startX, horizonY - 0.75 * scale, usableW, Math.max(1, 1.5 * scale));

  for (let i = 0; i < bars; i++) {
    const val = smooth[i];
    const capIdx = Math.min(peakCaps.length - 1, i);
    const prevCap = peakCaps[capIdx] || 0;
    const nextCap = val >= prevCap ? val : Math.max(val, prevCap - 0.012);
    peakCaps[capIdx] = nextCap;

    const x = startX + i * step + (step - barW) / 2;
    const h = Math.max(3 * scale, val * maxUpH);
    const reflH = h * 0.44;
    const radius = Math.min(barW * 0.45, 4 * scale);

    // Upper bar gradient
    const upGrad = ctx.createLinearGradient(x, horizonY - h, x, horizonY);
    upGrad.addColorStop(0, palette.secondary);
    upGrad.addColorStop(0.55, palette.primary);
    upGrad.addColorStop(1, hexToRgba(palette.primary, 0.68));
    ctx.fillStyle = upGrad;
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(x, horizonY - h - 2 * scale, barW, h, [radius, radius, 1, 1]);
    } else {
      ctx.rect(x, horizonY - h - 2 * scale, barW, h);
    }
    ctx.fill();

    // Soft glass reflection underneath
    const downGrad = ctx.createLinearGradient(x, horizonY + 2 * scale, x, horizonY + reflH + 4 * scale);
    downGrad.addColorStop(0, hexToRgba(palette.primary, 0.34));
    downGrad.addColorStop(1, hexToRgba(palette.primary, 0.0));
    ctx.fillStyle = downGrad;
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(x, horizonY + 2 * scale, barW, reflH, [1, 1, radius, radius]);
    } else {
      ctx.rect(x, horizonY + 2 * scale, barW, reflH);
    }
    ctx.fill();

    // Crisp floating peak cap
    const capY = horizonY - Math.max(h + 4 * scale, nextCap * maxUpH + 5 * scale);
    ctx.fillStyle = hexToRgba(palette.text, 0.82);
    ctx.fillRect(x, capY, barW, Math.max(1.5, 2.2 * scale));
  }

  ctx.restore();
}

/**
 * Liquid Halo — Smooth organic dual-ribbon circular audio ring with a clear open center for artwork.
 */
function drawLiquidHalo(
  ctx: Canvas2DContext,
  cx: number,
  cy: number,
  minDim: number,
  currentTime: number,
  frequencyData: Uint8Array,
  metrics: AudioMetrics,
  palette: PalettePreset,
  idleWave: number
): void {
  const scale = minDim / 720;
  const aperture = computeEmptyCenterApertureRadius(minDim, 'liquid-halo', metrics.beatPulse);
  const baseR = aperture + minDim * 0.014;
  const count = 88;
  const phase = currentTime * 0.95 + (idleWave > 0 ? performance.now() * 0.001 : 0);

  const primarySpec = sampleSmoothSpectrum(frequencyData, count, {
    usableFraction: 0.62,
    smoothingPasses: 3,
    circular: true,
    idleWave,
    phase,
    curveGamma: 0.82,
    beatBoost: metrics.beatPulse * 0.16,
  });

  const secondarySpec = sampleSmoothSpectrum(frequencyData, count, {
    usableFraction: 0.48,
    smoothingPasses: 3,
    circular: true,
    idleWave: idleWave * 0.85,
    phase: -phase * 0.8,
    curveGamma: 0.9,
    beatBoost: metrics.bass * 0.12,
  });

  ctx.save();

  // Crisp open-center rim
  ctx.beginPath();
  ctx.arc(cx, cy, aperture, 0, Math.PI * 2);
  ctx.strokeStyle = hexToRgba(palette.text, 0.24 + metrics.beatPulse * 0.18);
  ctx.lineWidth = Math.max(1, 1.4 * scale);
  ctx.stroke();

  // Secondary counter-rotating translucent ribbon
  const pts2 = buildClosedRadialSplinePoints(
    cx,
    cy,
    baseR + minDim * 0.008,
    secondarySpec,
    minDim * 0.115,
    -currentTime * 0.16
  );
  ctx.beginPath();
  traceClosedSmoothLoop(ctx, pts2);
  ctx.strokeStyle = hexToRgba(palette.secondary, 0.68);
  ctx.lineWidth = Math.max(2, 2.8 * scale);
  ctx.stroke();

  // Primary luminous organic spline
  const pts1 = buildClosedRadialSplinePoints(
    cx,
    cy,
    baseR,
    primarySpec,
    minDim * 0.145,
    currentTime * 0.12
  );
  const ringGrad = ctx.createLinearGradient(cx - baseR * 1.4, cy - baseR, cx + baseR * 1.4, cy + baseR);
  ringGrad.addColorStop(0, palette.primary);
  ringGrad.addColorStop(0.5, palette.secondary);
  ringGrad.addColorStop(1, palette.primary);

  ctx.beginPath();
  traceClosedSmoothLoop(ctx, pts1);
  ctx.strokeStyle = ringGrad;
  ctx.lineWidth = Math.max(2.5, 3.8 * scale);
  ctx.stroke();

  // Subtle fine inner highlight trace
  const ptsInner = buildClosedRadialSplinePoints(
    cx,
    cy,
    baseR + minDim * 0.002,
    primarySpec,
    minDim * 0.07,
    currentTime * 0.12
  );
  ctx.beginPath();
  traceClosedSmoothLoop(ctx, ptsInner);
  ctx.strokeStyle = hexToRgba(palette.text, 0.45);
  ctx.lineWidth = Math.max(1, 1.3 * scale);
  ctx.stroke();

  ctx.restore();
}

/**
 * Broadcast VU — Crisp segmented studio LED meter columns with smooth peak-hold caps.
 */
function drawStudioVuBars(
  ctx: Canvas2DContext,
  width: number,
  height: number,
  cy: number,
  minDim: number,
  currentTime: number,
  frequencyData: Uint8Array,
  metrics: AudioMetrics,
  palette: PalettePreset,
  peakCaps: Float32Array,
  idleWave: number
): void {
  const scale = minDim / 720;
  const cols = 32;
  const segmentsPerCol = 18;
  const smooth = sampleSmoothSpectrum(frequencyData, cols, {
    usableFraction: 0.68,
    smoothingPasses: 1,
    symmetric: false,
    idleWave,
    phase: currentTime * 1.2,
    curveGamma: 0.85,
    beatBoost: metrics.beatPulse * 0.15,
  });

  const usableW = width * 0.78;
  const startX = (width - usableW) / 2;
  const colStep = usableW / cols;
  const colW = Math.max(4, colStep * 0.72);
  const totalH = height * 0.44;
  const baseY = cy + totalH * 0.48;
  const segStep = totalH / segmentsPerCol;
  const segH = Math.max(2.5, segStep * 0.64);
  const segR = Math.min(2.5 * scale, segH * 0.4);

  ctx.save();

  for (let i = 0; i < cols; i++) {
    const val = smooth[i];
    const capIdx = Math.min(peakCaps.length - 1, i);
    const prevCap = peakCaps[capIdx] || 0;
    const nextCap = val >= prevCap ? val : Math.max(val, prevCap - 0.014);
    peakCaps[capIdx] = nextCap;

    const litCount = Math.round(val * segmentsPerCol);
    const peakSeg = Math.min(segmentsPerCol - 1, Math.max(0, Math.floor(nextCap * segmentsPerCol)));
    const x = startX + i * colStep + (colStep - colW) / 2;

    for (let s = 0; s < segmentsPerCol; s++) {
      const y = baseY - (s + 1) * segStep;
      const ratio = s / (segmentsPerCol - 1);
      const isLit = s < litCount;
      const isPeak = s === peakSeg && nextCap > 0.04;

      if (isPeak) {
        ctx.fillStyle = palette.text;
      } else if (isLit) {
        ctx.fillStyle =
          ratio > 0.78
            ? palette.secondary
            : ratio > 0.45
              ? hexToRgba(palette.primary, 0.95)
              : hexToRgba(palette.primary, 0.72);
      } else {
        ctx.fillStyle = hexToRgba(palette.text, 0.065);
      }

      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') {
        ctx.roundRect(x, y, colW, segH, segR);
      } else {
        ctx.rect(x, y, colW, segH);
      }
      ctx.fill();
    }
  }

  ctx.restore();
}

