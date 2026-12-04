import { resolveCbrTargetBitrateBps } from './exportResolution';
import type { GpuEncoderBackend } from './hevcExport';
import type { Canvas2DContext } from './visualizerRenderer';

export type ExportCanvasSurface = HTMLCanvasElement | OffscreenCanvas;

export type ExportGpuPipelinePreference = 'auto' | 'webcodecs' | 'server-nvenc';

export type ResolvedExportGpuPipeline = 'webcodecs-parallel' | 'server-gpu-parallel' | 'cpu';

export interface GpuExportSegment {
  workerIndex: number;
  startFrame: number;
  endFrame: number;
  frameCount: number;
}

export interface ClientGpuStatus {
  hasOffscreenCanvas: boolean;
  hasWebGpu: boolean;
  hasWebCodecsVideoEncoder: boolean;
  webglRenderer: string | null;
  adapterName: string | null;
  isHardwareGpu: boolean;
}

export function getRecommendedGpuWorkerCount(hardwareConcurrency?: number): number {
  const cores =
    typeof hardwareConcurrency === 'number' && Number.isFinite(hardwareConcurrency)
      ? hardwareConcurrency
      : typeof navigator !== 'undefined' && typeof navigator.hardwareConcurrency === 'number'
        ? navigator.hardwareConcurrency
        : 4;
  // RTX 40-series supports up to 8 concurrent NVENC sessions; 4 parallel GPU workers saturate
  // both dual NVENC engines and GPU 2D rasterization without exhausting browser VRAM.
  return Math.max(2, Math.min(4, Math.floor(Math.max(2, cores) / 2)));
}

export function planParallelGpuExportSegments(
  totalFrames: number,
  fps: number,
  maxWorkers?: number
): GpuExportSegment[] {
  const safeTotal = Math.max(1, Math.floor(totalFrames));
  const safeFps = fps >= 50 ? 60 : 30;
  const requestedWorkers =
    typeof maxWorkers === 'number' && Number.isFinite(maxWorkers)
      ? Math.max(1, Math.min(8, Math.floor(maxWorkers)))
      : getRecommendedGpuWorkerCount();

  // Keep at least ~1.5 seconds of frames per worker so short clips don't pay worker startup overhead
  const minFramesPerWorker = Math.max(45, Math.round(safeFps * 1.5));
  const workerCount = Math.max(
    1,
    Math.min(requestedWorkers, Math.floor(safeTotal / minFramesPerWorker) || 1)
  );

  const segments: GpuExportSegment[] = [];
  const baseCount = Math.floor(safeTotal / workerCount);
  const remainder = safeTotal % workerCount;
  let cursor = 0;

  for (let i = 0; i < workerCount; i++) {
    const count = baseCount + (i < remainder ? 1 : 0);
    if (count <= 0) continue;
    segments.push({
      workerIndex: i,
      startFrame: cursor,
      endFrame: cursor + count,
      frameCount: count,
    });
    cursor += count;
  }

  return segments;
}

export function selectExportGpuPipelineMode(options: {
  gpuAccelerated: boolean;
  hasWebCodecs: boolean;
  serverBackend: GpuEncoderBackend | null;
  preference: ExportGpuPipelinePreference;
}): ResolvedExportGpuPipeline {
  if (!options.gpuAccelerated) {
    return 'cpu';
  }
  const hasServerGpu = Boolean(options.serverBackend && options.serverBackend !== 'cpu');

  if (options.preference === 'server-nvenc') {
    if (hasServerGpu) return 'server-gpu-parallel';
    if (options.hasWebCodecs) return 'webcodecs-parallel';
    return 'server-gpu-parallel';
  }

  if (options.preference === 'webcodecs') {
    if (options.hasWebCodecs) return 'webcodecs-parallel';
    return 'server-gpu-parallel';
  }

  // Auto mode: prefer parallel hardware WebCodecs (direct GPU VideoEncoder with 4 concurrent sessions),
  // otherwise use parallel GPU OffscreenCanvas workers feeding server NVENC/AMF/QSV/VideoToolbox.
  if (options.hasWebCodecs) {
    return 'webcodecs-parallel';
  }
  return 'server-gpu-parallel';
}

const SOFTWARE_RENDERER_PATTERN = /swiftshader|llvmpipe|softpipe|microsoft basic render/i;

export function isLikelyHardwareWebGl(renderer: string | null): boolean {
  if (!renderer || !renderer.trim()) return false;
  return !SOFTWARE_RENDERER_PATTERN.test(renderer);
}

/**
 * Extracts a human-readable GPU name from WebGL UNMASKED_RENDERER strings such as:
 * "ANGLE (NVIDIA, NVIDIA GeForce RTX 4060 Ti (0x00002803) Direct3D11 vs_5_0 ps_5_0, D3D11)"
 */
export function extractGpuAdapterName(renderer: string | null): string | null {
  if (!renderer) return null;
  const trimmed = renderer.trim();
  if (!trimmed) return null;

  const angleMatch = trimmed.match(/^ANGLE\s*\((.*)\)\s*$/i);
  if (angleMatch) {
    const parts = angleMatch[1].split(',').map((s) => s.trim()).filter(Boolean);
    const gpuPart =
      parts.find((p) => /geforce|rtx|gtx|quadro|radeon|rx\s*\d|arc\s|iris|uhd|apple\s*m/i.test(p)) ??
      parts.find((p) => /direct3d|d3d|opengl|vulkan|metal/i.test(p)) ??
      parts[1] ??
      parts[0];
    if (gpuPart) {
      return gpuPart
        .replace(/\s*\(0x[0-9a-f]+\)/gi, '')
        .replace(/\s*(Direct3D11|Direct3D9|OpenGL|Vulkan|Metal|D3D11).*$/i, '')
        .trim();
    }
  }

  return trimmed
    .replace(/\s*\(0x[0-9a-f]+\)/gi, '')
    .trim();
}

export function detectClientGpuStatus(): ClientGpuStatus {
  if (typeof window === 'undefined') {
    return {
      hasOffscreenCanvas: false,
      hasWebGpu: false,
      hasWebCodecsVideoEncoder: false,
      webglRenderer: null,
      adapterName: null,
      isHardwareGpu: false,
    };
  }

  const hasOffscreenCanvas = typeof OffscreenCanvas !== 'undefined';
  const hasWebGpu = typeof navigator !== 'undefined' && 'gpu' in navigator;
  const hasWebCodecsVideoEncoder =
    typeof VideoEncoder !== 'undefined' && typeof VideoFrame !== 'undefined';
  let webglRenderer: string | null = null;

  try {
    const probeCanvas = document.createElement('canvas');
    const gl =
      (probeCanvas.getContext('webgl2') as WebGL2RenderingContext | null) ??
      (probeCanvas.getContext('webgl') as WebGLRenderingContext | null);
    if (gl) {
      const debugExt = gl.getExtension('WEBGL_debug_renderer_info');
      if (debugExt) {
        const renderer = gl.getParameter(debugExt.UNMASKED_RENDERER_WEBGL);
        if (typeof renderer === 'string' && renderer.trim().length > 0) {
          webglRenderer = renderer.trim();
        }
      }
    }
  } catch {
    webglRenderer = null;
  }

  return {
    hasOffscreenCanvas,
    hasWebGpu,
    hasWebCodecsVideoEncoder,
    webglRenderer,
    adapterName: extractGpuAdapterName(webglRenderer),
    isHardwareGpu: isLikelyHardwareWebGl(webglRenderer),
  };
}

export interface ExportSurfaceBuffer {
  surface: ExportCanvasSurface;
  ctx: Canvas2DContext;
}

/**
 * Allocates an export rendering surface optimized for GPU-backed 2D compositing
 * when GPU acceleration is requested.
 */
export function createExportCanvasSurface(
  width: number,
  height: number,
  preferGpu: boolean
): ExportSurfaceBuffer {
  const contextOptions: CanvasRenderingContext2DSettings = {
    alpha: false,
    // Keep synchronized mailbox for sustained export readbacks (VideoFrame / convertToBlob)
    // to prevent Windows D3D11 ANGLE SharedImage GPU process crashes on long 4K renders.
    desynchronized: false,
    willReadFrequently: false,
    colorSpace: 'srgb',
  };

  if (preferGpu && typeof OffscreenCanvas !== 'undefined') {
    const offscreen = new OffscreenCanvas(width, height);
    const ctx = offscreen.getContext('2d', contextOptions);
    if (ctx) {
      return { surface: offscreen, ctx };
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', contextOptions);
  if (!ctx) {
    throw new Error('Could not initialize 2D rendering canvas for export.');
  }
  return { surface: canvas, ctx };
}

function encodeCanvasRawToJpegBlob(
  surface: ExportCanvasSurface,
  quality: number
): Promise<Blob> {
  if (typeof OffscreenCanvas !== 'undefined' && surface instanceof OffscreenCanvas) {
    return surface.convertToBlob({ type: 'image/jpeg', quality });
  }

  const htmlCanvas = surface as HTMLCanvasElement;
  return new Promise((resolve, reject) => {
    htmlCanvas.toBlob(
      (blob) => {
        if (blob && blob.size > 0) {
          resolve(blob);
        } else {
          reject(new Error('Canvas frame encoder returned an empty frame.'));
        }
      },
      'image/jpeg',
      quality
    );
  });
}

function createCpuReadbackCanvasSurface(
  width: number,
  height: number
): ExportSurfaceBuffer | null {
  const safeW = Math.max(2, Math.round(width));
  const safeH = Math.max(2, Math.round(height));
  const readbackOpts: CanvasRenderingContext2DSettings = {
    alpha: false,
    willReadFrequently: true,
    colorSpace: 'srgb',
  };
  try {
    // On main thread, HTMLCanvasElement with willReadFrequently:true uses a pure CPU SkSurface
    // and HTMLCanvasElement.toBlob, completely bypassing OffscreenCanvas OOP-R GPU readback bugs.
    if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
      const canvas = document.createElement('canvas');
      canvas.width = safeW;
      canvas.height = safeH;
      const ctx = canvas.getContext('2d', readbackOpts);
      if (ctx) {
        return { surface: canvas, ctx };
      }
    }
    if (typeof OffscreenCanvas !== 'undefined') {
      const offscreen = new OffscreenCanvas(safeW, safeH);
      const ctx = offscreen.getContext('2d', readbackOpts);
      if (ctx) {
        return { surface: offscreen, ctx };
      }
    }
  } catch {
    return null;
  }
  return null;
}

function isCanvasSurfaceHealthy(
  surface: ExportCanvasSurface | null | undefined,
  ctx?: Canvas2DContext | null
): boolean {
  if (!surface) return false;
  const w = Number(surface.width);
  const h = Number(surface.height);
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) {
    return false;
  }
  const maybeLossCheck = ctx as { isContextLost?: () => boolean } | null | undefined;
  if (maybeLossCheck && typeof maybeLossCheck.isContextLost === 'function') {
    try {
      if (maybeLossCheck.isContextLost()) {
        return false;
      }
    } catch {
      return false;
    }
  }
  return true;
}

function shrinkReadbackSurface(surface: ExportCanvasSurface | null | undefined): void {
  if (!surface) return;
  try {
    surface.width = 0;
    surface.height = 0;
  } catch {
    try {
      surface.width = 1;
      surface.height = 1;
    } catch {
      // Ignore already-detached surface
    }
  }
}

export interface ResilientJpegEncoderOptions {
  width: number;
  height: number;
  quality: number;
  /** Optional custom CPU-backed readback surface factory (for tests / custom runtimes). */
  createReadbackSurface?: (width: number, height: number) => ExportSurfaceBuffer | null;
  /** Optional custom raw blob encoder (for tests). */
  encodeBlob?: (surface: ExportCanvasSurface, quality: number) => Promise<Blob>;
  /** Brief pause (ms) before retrying a transient GPU readback failure (default 24ms). */
  retryDelayMs?: number;
}

export interface ResilientJpegFrameEncodeParams {
  surface: ExportCanvasSurface;
  ctx?: Canvas2DContext | null;
  /**
   * Optional recovery callback invoked if the GPU surface lost its context or failed
   * readback: caller recreates the surface and re-renders the exact frame onto it.
   */
  recoverAndRerender?: () => ExportSurfaceBuffer | null;
}

export interface ResilientJpegSurfaceEncoder {
  encodeFrameBytes: (params: ResilientJpegFrameEncodeParams) => Promise<Uint8Array>;
  isUsingReadbackFallback: () => boolean;
  getRecoveryCount: () => number;
  dispose: () => void;
}

/**
 * Multi-stage resilient JPEG frame encoder for 4K/2K/HD GPU export surfaces.
 *
 * Fast path has zero overhead (direct GPU OffscreenCanvas.convertToBlob).
 * If Chromium/Skia throws `EncodingError: "Encoding of the source image has failed."`
 * under 4K D3D11/OOP-R readback contention or a transient GPU context reset:
 * 1. Yields briefly for the GPU command buffer to drain and retries once;
 * 2. Blits the rendered GPU frame onto a reusable CPU-backed (`willReadFrequently: true`)
 *    readback canvas and encodes JPEG without GPU-mailbox snapshot contention;
 * 3. If the GPU surface lost its context, invokes `recoverAndRerender()` to allocate a
 *    fresh surface, re-render the exact frame cleanly, and encode;
 * 4. Automatically switches to sticky CPU-readback JPEG encoding after 2 consecutive
 *    GPU-mailbox failures while keeping 100% GPU visualizer rendering & GPU NVENC active.
 */
export function createResilientJpegSurfaceEncoder(
  options: ResilientJpegEncoderOptions
): ResilientJpegSurfaceEncoder {
  const width = Math.max(2, Math.round(options.width));
  const height = Math.max(2, Math.round(options.height));
  const quality = Math.max(0.5, Math.min(0.98, Number.isFinite(options.quality) ? options.quality : 0.9));
  const fallbackQuality = Math.max(0.74, Number((quality - 0.08).toFixed(2)));
  const retryDelayMs = Math.max(0, Math.min(250, options.retryDelayMs ?? 24));
  const encodeRaw = options.encodeBlob ?? encodeCanvasRawToJpegBlob;
  const makeReadback = options.createReadbackSurface ?? createCpuReadbackCanvasSurface;

  let readbackSlot: ExportSurfaceBuffer | null = null;
  let stickyReadbackFallback = false;
  let consecutiveGpuFailures = 0;
  let recoveryCount = 0;

  const ensureReadbackSlot = (): ExportSurfaceBuffer | null => {
    if (readbackSlot && isCanvasSurfaceHealthy(readbackSlot.surface, readbackSlot.ctx)) {
      if (readbackSlot.surface.width === width && readbackSlot.surface.height === height) {
        return readbackSlot;
      }
      shrinkReadbackSurface(readbackSlot.surface);
      readbackSlot = null;
    }
    readbackSlot = makeReadback(width, height);
    return readbackSlot;
  };

  const blobToBytes = async (blob: Blob): Promise<Uint8Array> => {
    if (!blob || blob.size <= 0) {
      throw new Error('Canvas frame encoder returned an empty JPEG frame.');
    }
    const ab = await blob.arrayBuffer();
    if (!ab || ab.byteLength <= 0) {
      throw new Error('Canvas frame encoder produced an empty ArrayBuffer.');
    }
    return new Uint8Array(ab);
  };

  const encodeViaReadbackSurface = async (
    sourceSurface: ExportCanvasSurface,
    targetQuality: number
  ): Promise<Uint8Array> => {
    const rb = ensureReadbackSlot();
    if (!rb) {
      throw new Error('Unable to allocate CPU readback canvas for JPEG frame recovery.');
    }
    rb.ctx.save();
    rb.ctx.globalCompositeOperation = 'source-over';
    rb.ctx.globalAlpha = 1;
    rb.ctx.filter = 'none';
    rb.ctx.drawImage(sourceSurface as CanvasImageSource, 0, 0, width, height);
    rb.ctx.restore();
    return blobToBytes(await encodeRaw(rb.surface, targetQuality));
  };

  const pauseBriefly = async (ms: number): Promise<void> => {
    if (ms <= 0) return;
    await new Promise<void>((resolve) => setTimeout(resolve, ms));
  };

  return {
    async encodeFrameBytes(params: ResilientJpegFrameEncodeParams): Promise<Uint8Array> {
      let activeSurface = params.surface;
      let activeCtx = params.ctx;
      let lastError: unknown = null;

      // 1. Direct GPU fast path (zero extra copies when healthy and not in sticky readback mode)
      if (!stickyReadbackFallback && isCanvasSurfaceHealthy(activeSurface, activeCtx)) {
        try {
          const bytes = await blobToBytes(await encodeRaw(activeSurface, quality));
          consecutiveGpuFailures = 0;
          return bytes;
        } catch (err) {
          lastError = err;
          // Brief drain pause + single direct retry for transient Skia/D3D11 readback spikes
          await pauseBriefly(retryDelayMs);
          if (isCanvasSurfaceHealthy(activeSurface, activeCtx)) {
            try {
              const bytes = await blobToBytes(await encodeRaw(activeSurface, quality));
              consecutiveGpuFailures = 0;
              recoveryCount += 1;
              return bytes;
            } catch (retryErr) {
              lastError = retryErr;
            }
          }
          consecutiveGpuFailures += 1;
          if (consecutiveGpuFailures >= 2) {
            stickyReadbackFallback = true;
          }
        }
      }

      // 2. CPU-backed readback canvas path (avoids Chromium OOP-R OffscreenCanvas convertToBlob bugs)
      if (isCanvasSurfaceHealthy(activeSurface, activeCtx)) {
        try {
          const bytes = await encodeViaReadbackSurface(activeSurface, quality);
          if (!stickyReadbackFallback) {
            recoveryCount += 1;
          }
          return bytes;
        } catch (rbErr) {
          lastError = rbErr;
          try {
            const bytes = await encodeViaReadbackSurface(activeSurface, fallbackQuality);
            recoveryCount += 1;
            return bytes;
          } catch (rbLowerErr) {
            lastError = rbLowerErr;
          }
        }
      }

      // 3. Full surface context-loss recovery: recreate surface, re-render the exact frame, and encode
      if (params.recoverAndRerender) {
        await pauseBriefly(Math.max(retryDelayMs, 35));
        const recovered = params.recoverAndRerender();
        if (recovered && isCanvasSurfaceHealthy(recovered.surface, recovered.ctx)) {
          activeSurface = recovered.surface;
          activeCtx = recovered.ctx;
          // Prefer CPU-backed readback encoding on recovered frames to guarantee success
          try {
            const bytes = await encodeViaReadbackSurface(activeSurface, quality);
            recoveryCount += 1;
            stickyReadbackFallback = true;
            return bytes;
          } catch (recRbErr) {
            lastError = recRbErr;
          }
          try {
            const bytes = await blobToBytes(await encodeRaw(activeSurface, quality));
            recoveryCount += 1;
            return bytes;
          } catch (recDirectErr) {
            lastError = recDirectErr;
          }
          try {
            const bytes = await blobToBytes(await encodeRaw(activeSurface, fallbackQuality));
            recoveryCount += 1;
            return bytes;
          } catch (recLowerErr) {
            lastError = recLowerErr;
          }
        }
      }

      throw lastError instanceof Error
        ? lastError
        : new Error(String(lastError || 'Encoding of the source image has failed.'));
    },

    isUsingReadbackFallback(): boolean {
      return stickyReadbackFallback;
    },

    getRecoveryCount(): number {
      return recoveryCount;
    },

    dispose(): void {
      if (readbackSlot) {
        shrinkReadbackSurface(readbackSlot.surface);
        readbackSlot = null;
      }
    },
  };
}

export async function encodeSurfaceToJpegBlob(
  surface: ExportCanvasSurface,
  quality: number = 0.92
): Promise<Blob> {
  const safeQ = Math.max(0.5, Math.min(0.98, Number.isFinite(quality) ? quality : 0.92));
  try {
    const blob = await encodeCanvasRawToJpegBlob(surface, safeQ);
    if (blob && blob.size > 0) return blob;
  } catch {
    // Fall through to brief drain retry + CPU readback fallback below
  }

  await new Promise<void>((resolve) => setTimeout(resolve, 24));
  try {
    const retryBlob = await encodeCanvasRawToJpegBlob(surface, safeQ);
    if (retryBlob && retryBlob.size > 0) return retryBlob;
  } catch {
    // Fall through to CPU-backed readback canvas copy
  }

  const w = Math.max(2, Number(surface.width) || 0);
  const h = Math.max(2, Number(surface.height) || 0);
  if (w > 0 && h > 0) {
    const rb = createCpuReadbackCanvasSurface(w, h);
    if (rb) {
      try {
        rb.ctx.drawImage(surface as CanvasImageSource, 0, 0, w, h);
        const recoveredBlob = await encodeCanvasRawToJpegBlob(rb.surface, safeQ);
        if (recoveredBlob && recoveredBlob.size > 0) {
          return recoveredBlob;
        }
      } finally {
        shrinkReadbackSurface(rb.surface);
      }
    }
  }

  throw new Error('Encoding of the source image has failed.');
}

export function yieldToEventLoop(): Promise<void> {
  if (typeof MessageChannel !== 'undefined') {
    return new Promise((resolve) => {
      const ch = new MessageChannel();
      ch.port1.onmessage = () => {
        ch.port1.close();
        ch.port2.close();
        resolve();
      };
      ch.port2.postMessage(null);
    });
  }
  return new Promise((resolve) => setTimeout(resolve, 0));
}

export function getExportRingBufferSize(
  width: number,
  height: number,
  mode: 'webcodecs' | 'mjpeg' = 'webcodecs'
): number {
  const pixels = Math.max(1, Math.round(width) * Math.round(height));
  // At 4K (~8.3 MP), a single reused GPU surface per worker avoids multi-surface D3D11 VRAM spikes.
  if (pixels >= 6_000_000) {
    return 1;
  }
  return mode === 'webcodecs' ? 2 : 2;
}

export function getExportMjpegQuality(
  width: number,
  height: number,
  gpuUtilizationMode: 'balanced' | 'max-gpu' = 'balanced'
): number {
  const pixels = Math.max(1, Math.round(width) * Math.round(height));
  const turbo = gpuUtilizationMode === 'max-gpu';
  // At 4K, 0.88 (balanced) / 0.80 (max-gpu) preserves crisp lyrics & glow gradients while matching
  // final HEVC yuv420p 4:2:0 chroma alignment (maximizing mjpeg_cuvid HW decode compatibility) and
  // cutting CPU libjpeg-turbo frame time ~22% so GPU rasterization & live NVENC stay heavily saturated.
  if (pixels >= 6_000_000) {
    return turbo ? 0.8 : 0.88;
  }
  if (pixels >= 3_000_000) {
    return turbo ? 0.85 : 0.91;
  }
  return turbo ? 0.9 : 0.94;
}

export type ClientWebCodecsCodec = 'hevc' | 'h264';

export const WEBCODECS_HEVC_PROFILES = [
  'hev1.1.6.L156.B0', // Main L5.2 (4K 60fps+ high headroom)
  'hev1.1.6.L153.B0', // Main L5.1 (4K 60fps)
  'hev1.1.6.L156.90', // Main L5.2 (alt constraint flags)
  'hev1.1.6.L153.90', // Main L5.1 (alt constraint flags)
  'hev1.1.6.L180.B0', // Main L6.0 (4K/8K)
  'hev1.1.6.L150.B0', // Main L5.0 (4K 30fps)
  'hev1.1.6.L123.B0', // Main L4.1 (1080p 60fps)
  'hev1.1.6.L120.90', // Main L4.0 (1080p 30fps)
  'hvc1.1.6.L156.B0',
  'hvc1.1.6.L153.B0',
  'hvc1.1.6.L156.90',
  'hvc1.1.6.L153.90',
  'hvc1.1.6.L120.90',
] as const;

export const WEBCODECS_H264_PROFILES = [
  'avc1.640034', // High L5.2 (4K 60fps — MaxMBPS 2,073,600)
  'avc1.4d0034', // Main L5.2 (4K 60fps)
  'avc1.64003c', // High L6.0 (4K/8K)
  'avc1.640033', // High L5.1 (4K 30fps)
  'avc1.4d0033', // Main L5.1 (4K 30fps)
  'avc1.640032', // High L5.0 (4K 30fps)
  'avc1.4d0032', // Main L5.0
  'avc1.420034', // Baseline L5.2 (widest MFT fallback)
  'avc1.64002a', // High L4.2 (1080p 60fps)
  'avc1.4d002a', // Main L4.2
] as const;

export function computeTargetVideoBitrate(
  width: number,
  height: number,
  _fps: number,
  _codec: ClientWebCodecsCodec
): number {
  // Exact resolution-tier CBR targets (identical for landscape 16:9, vertical 9:16, and square 1:1):
  // HD: 15 Mbps | Full HD: 30 Mbps | 2K: 40 Mbps | 4K: 50 Mbps
  return resolveCbrTargetBitrateBps(width, height);
}

export interface WebCodecsProbeResult {
  codec: ClientWebCodecsCodec;
  codecString: string;
  bitrate: number;
  config: Record<string, unknown>;
}

export type VideoEncoderSupportChecker = (
  config: Record<string, unknown>
) => Promise<{ supported?: boolean }>;

export async function probeClientWebCodecsEncoder(options: {
  width: number;
  height: number;
  fps: number;
  preferHevc?: boolean;
  isHardwareGpu?: boolean;
  checkSupported?: VideoEncoderSupportChecker;
}): Promise<WebCodecsProbeResult | null> {
  const checker =
    options.checkSupported ??
    (typeof VideoEncoder !== 'undefined' && typeof VideoEncoder.isConfigSupported === 'function'
      ? (cfg) => VideoEncoder.isConfigSupported(cfg as unknown as VideoEncoderConfig)
      : null);

  if (!checker) {
    return null;
  }

  // Without a hardware GPU adapter, Chromium's software OpenH264 encoder is slower than
  // pipelined JPEG -> server NVENC / libx265; require a hardware GPU when using default browser check.
  const requireHardware =
    options.isHardwareGpu ?? (typeof window !== 'undefined' ? detectClientGpuStatus().isHardwareGpu : true);
  if (!options.checkSupported && !requireHardware) {
    return null;
  }

  const preferHevc = options.preferHevc !== false;
  const candidates: Array<{ codec: ClientWebCodecsCodec; profile: string }> = [
    ...(preferHevc
      ? WEBCODECS_HEVC_PROFILES.map((profile) => ({ codec: 'hevc' as const, profile }))
      : []),
    ...WEBCODECS_H264_PROFILES.map((profile) => ({ codec: 'h264' as const, profile })),
  ];

  // Prefer 'realtime' first: disables B-frame reordering so raw Annex-B elementary streams
  // stay strictly monotonic (PTS === DTS) across parallel NVENC/MFT worker segments and
  // deliver higher GPU encode throughput with zero audio-sync drift. Fall back to 'quality'
  // or driver default (undefined) if a GPU driver rejects explicit latencyMode values.
  const latencyModes: Array<'realtime' | 'quality' | undefined> = ['realtime', 'quality', undefined];
  // Prefer strict Constant Bitrate ('constant' / CBR) FIRST across all resolutions (30M/40M/50M).
  // Fall back to 'variable' or driver default only if a browser hardware encoder rejects 'constant'.
  const bitrateModes: Array<'constant' | 'variable' | undefined> = [
    'constant',
    'variable',
    undefined,
  ];
  const primaryBitrate = resolveCbrTargetBitrateBps(options.width, options.height);
  const bitratePasses =
    primaryBitrate > 30_000_000
      ? [primaryBitrate, Math.max(30_000_000, Math.round(primaryBitrate * 0.8)), 28_000_000]
      : [primaryBitrate];

  // Evaluate EVERY codec profile at the full target CBR bitrate before attempting any fallback bitrate
  for (const bitrate of bitratePasses) {
    for (const candidate of candidates) {
      for (const latencyMode of latencyModes) {
        for (const bitrateMode of bitrateModes) {
          const baseConfig: Record<string, unknown> = {
            codec: candidate.profile,
            width: options.width,
            height: options.height,
            bitrate,
            framerate: options.fps,
            hardwareAcceleration: 'prefer-hardware',
          };
          if (latencyMode) {
            baseConfig.latencyMode = latencyMode;
          }
          if (bitrateMode) {
            baseConfig.bitrateMode = bitrateMode;
          }
          if (candidate.codec === 'h264') {
            baseConfig.avc = { format: 'annexb' };
          } else {
            baseConfig.hevc = { format: 'annexb' };
          }

          try {
            const support = await checker(baseConfig);
            if (support?.supported) {
              return {
                codec: candidate.codec,
                codecString: candidate.profile,
                bitrate,
                config: baseConfig,
              };
            }
          } catch {
            // Try next bitrateMode, latencyMode, profile, or bitrate pass
          }
        }
      }
    }
  }

  return null;
}

export interface WebCodecsFramePipeline {
  codec: ClientWebCodecsCodec;
  encodeFrame: (
    surface: ExportCanvasSurface,
    frameIndex: number,
    forceKeyFrame?: boolean
  ) => Promise<void>;
  finish: () => Promise<{ blob: Blob; codec: ClientWebCodecsCodec }>;
  finishBuffer: () => Promise<{ buffer: ArrayBuffer; codec: ClientWebCodecsCodec }>;
  abort: () => void;
}

/**
 * Strips Annex-B End-of-Sequence (EOS) and End-of-Stream (EOB) NAL units emitted when
 * parallel WebCodecs hardware encoders flush individual segments:
 *   - H.264: NAL unit types 10 (EOS) and 11 (EOB)
 *   - HEVC:  NAL unit types 36 (EOS_NUT) and 37 (EOB_NUT)
 * Leaving EOS/EOB NAL units inside concatenated multi-worker bitstreams causes media
 * players and demuxers to stop decoding video early while audio continues playing.
 */
export function stripAnnexBEosNalUnits(
  data: Uint8Array,
  codec: ClientWebCodecsCodec
): Uint8Array<ArrayBuffer> {
  const len = data.length;
  if (len < 4) {
    const copy = new Uint8Array(new ArrayBuffer(len));
    copy.set(data);
    return copy;
  }

  // Locate every Annex-B start code (00 00 01 or 00 00 00 01)
  const units: Array<{ start: number; headerPos: number; end: number }> = [];
  let i = 0;
  while (i < len - 2) {
    let scLen = 0;
    if (data[i] === 0 && data[i + 1] === 0) {
      if (data[i + 2] === 1) {
        scLen = 3;
      } else if (i + 3 < len && data[i + 2] === 0 && data[i + 3] === 1) {
        scLen = 4;
      }
    }
    if (scLen > 0) {
      if (units.length > 0) {
        units[units.length - 1].end = i;
      }
      units.push({ start: i, headerPos: i + scLen, end: len });
      i += scLen;
    } else {
      i++;
    }
  }

  if (units.length === 0) {
    const copy = new Uint8Array(new ArrayBuffer(len));
    copy.set(data);
    return copy;
  }

  const isEosUnit = (headerByte: number): boolean => {
    if (codec === 'h264') {
      const nalType = headerByte & 0x1f;
      return nalType === 10 || nalType === 11;
    }
    const nalType = (headerByte >> 1) & 0x3f;
    return nalType === 36 || nalType === 37;
  };

  let keptBytes = units[0].start; // Preserve any leading bytes before first start code
  let strippedAny = false;
  for (const unit of units) {
    const header = unit.headerPos < unit.end ? data[unit.headerPos] : -1;
    if (header >= 0 && isEosUnit(header)) {
      strippedAny = true;
    } else {
      keptBytes += unit.end - unit.start;
    }
  }

  if (!strippedAny) {
    const copy = new Uint8Array(new ArrayBuffer(len));
    copy.set(data);
    return copy;
  }

  const out = new Uint8Array(new ArrayBuffer(keptBytes));
  let offset = 0;
  if (units[0].start > 0) {
    out.set(data.subarray(0, units[0].start), 0);
    offset = units[0].start;
  }
  for (const unit of units) {
    const header = unit.headerPos < unit.end ? data[unit.headerPos] : -1;
    if (header >= 0 && isEosUnit(header)) {
      continue;
    }
    const slice = data.subarray(unit.start, unit.end);
    out.set(slice, offset);
    offset += slice.length;
  }
  return out;
}

export function createWebCodecsFramePipeline(options: {
  probe: WebCodecsProbeResult;
  fps: number;
  onChunk?: (chunk: Uint8Array<ArrayBuffer>) => void;
  /** Hardware encode queue depth (default 3 for balanced; up to 8 for Max GPU Turbo). */
  maxQueueDepth?: number;
}): WebCodecsFramePipeline {
  if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') {
    throw new Error('WebCodecs hardware video encoding is unavailable in this browser.');
  }

  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let emittedChunkCount = 0;
  let emittedByteCount = 0;
  let submittedFrames = 0;
  let fatalError: Error | null = null;
  let closed = false;
  let dequeueResolver: (() => void) | null = null;

  // Bounded hardware encode queue: default 3 in balanced mode, up to 12-16 in Max GPU Turbo mode
  // so NVENC/AMF/QSV hardware engines stay fed continuously up to 100% GPU utilization without draining.
  const MAX_QUEUE_DEPTH = Math.max(
    2,
    Math.min(16, Math.round(options.maxQueueDepth ?? 3))
  );
  const RESUME_QUEUE_DEPTH = Math.max(
    1,
    MAX_QUEUE_DEPTH >= 8 ? Math.floor(MAX_QUEUE_DEPTH * 0.65) : Math.floor(MAX_QUEUE_DEPTH / 2)
  );

  const encoder = new VideoEncoder({
    output: (chunk) => {
      const raw = new Uint8Array(new ArrayBuffer(chunk.byteLength));
      chunk.copyTo(raw);
      const cleaned = stripAnnexBEosNalUnits(raw, options.probe.codec);
      if (cleaned.byteLength > 0) {
        emittedChunkCount += 1;
        emittedByteCount += cleaned.byteLength;
        if (options.onChunk) {
          options.onChunk(cleaned);
        } else {
          chunks.push(cleaned);
        }
      }
    },
    error: (err) => {
      fatalError = err instanceof Error ? err : new Error(String(err));
      dequeueResolver?.();
      dequeueResolver = null;
    },
  });

  encoder.ondequeue = () => {
    if (encoder.encodeQueueSize <= RESUME_QUEUE_DEPTH && dequeueResolver) {
      const fn = dequeueResolver;
      dequeueResolver = null;
      fn();
    }
  };

  encoder.configure(options.probe.config as unknown as VideoEncoderConfig);

  const frameDurationUs = Math.round(1_000_000 / Math.max(15, options.fps));
  const keyFrameEvery = Math.max(15, Math.round(options.fps * 2));

  const finalizeChunks = async (): Promise<Uint8Array<ArrayBuffer>[]> => {
    if (fatalError) throw fatalError;
    await encoder.flush();
    if (fatalError) throw fatalError;
    if (!closed) {
      closed = true;
      encoder.close();
    }
    if (emittedChunkCount === 0 || emittedByteCount === 0) {
      throw new Error('Hardware VideoEncoder produced an empty bitstream.');
    }
    // Catch silent hardware MFT frame drops (e.g., vertical 9:16 encoders halting after 1 GOP / ~2s)
    // so the export automatically falls back to Server GPU NVENC instead of writing a frozen video.
    const minRequiredChunks =
      submittedFrames >= 10 ? Math.floor(submittedFrames * 0.95) : Math.max(1, submittedFrames - 1);
    if (submittedFrames > 0 && emittedChunkCount < minRequiredChunks) {
      throw new Error(
        `WEBCODECS_TRUNCATED_STREAM: Hardware VideoEncoder emitted ${emittedChunkCount} of ${submittedFrames} frames.`
      );
    }
    return chunks;
  };

  return {
    codec: options.probe.codec,

    async encodeFrame(
      surface: ExportCanvasSurface,
      frameIndex: number,
      forceKeyFrame = false
    ): Promise<void> {
      if (fatalError) throw fatalError;
      if (closed) throw new Error('VideoEncoder pipeline is already closed.');

      while (encoder.encodeQueueSize >= MAX_QUEUE_DEPTH && !fatalError && !closed) {
        // Event-driven ondequeue wait avoids Chromium's 1000ms background-tab setTimeout clamp
        await new Promise<void>((resolve) => {
          let settled = false;
          const finish = () => {
            if (settled) return;
            settled = true;
            if (dequeueResolver === finish) dequeueResolver = null;
            clearTimeout(safetyTimer);
            resolve();
          };
          dequeueResolver = finish;
          // Safety net only if a browser misses an ondequeue callback; never relies on timer cadence
          const safetyTimer = setTimeout(finish, 250);
          if (encoder.encodeQueueSize <= RESUME_QUEUE_DEPTH) {
            finish();
          }
        });
      }

      if (fatalError) throw fatalError;

      const timestampUs = Math.round(frameIndex * (1_000_000 / options.fps));
      const frame = new VideoFrame(surface, {
        timestamp: timestampUs,
        duration: frameDurationUs,
      });

      try {
        submittedFrames += 1;
        encoder.encode(frame, {
          keyFrame: forceKeyFrame || frameIndex % keyFrameEvery === 0,
        });
      } finally {
        frame.close();
      }
    },

    async finish(): Promise<{ blob: Blob; codec: ClientWebCodecsCodec }> {
      const outChunks = await finalizeChunks();
      return {
        blob: new Blob(outChunks, { type: 'application/octet-stream' }),
        codec: options.probe.codec,
      };
    },

    async finishBuffer(): Promise<{ buffer: ArrayBuffer; codec: ClientWebCodecsCodec }> {
      const outChunks = await finalizeChunks();
      let totalBytes = 0;
      for (const c of outChunks) totalBytes += c.byteLength;
      const merged = new Uint8Array(new ArrayBuffer(totalBytes));
      let offset = 0;
      for (const c of outChunks) {
        merged.set(c, offset);
        offset += c.byteLength;
      }
      return {
        buffer: merged.buffer,
        codec: options.probe.codec,
      };
    },

    abort(): void {
      if (!closed) {
        closed = true;
        try {
          encoder.close();
        } catch {
          // Ignore close error on abort
        }
      }
      dequeueResolver?.();
      dequeueResolver = null;
    },
  };
}

