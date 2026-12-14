import type { AudioMetrics, LyricCue, PalettePreset, VisualizerConfig } from '../types';
import type { ActiveTemplateTransition } from './templateTransition';
import {
  applyPostLyricsVideoFade,
  applyScreenWideBeatPulseOverlay,
  releaseVisualizerEffectBuffers,
  renderLyricsOverlay,
  renderVisualizerFrame,
  renderVisualizerSceneToOffscreen,
  type Canvas2DContext,
} from './visualizerRenderer';
import {
  registerOffscreenTexture,
  unregisterOffscreenTexture,
} from './renderPerfCache';

/**
 * Maximum long-edge resolution for the interactive live stage preview OffscreenCanvas.
 * Editing a 4K (3840×2160) project stays razor-sharp on screen at 1920×1080 (4× less GPU fill-rate
 * & VRAM during live preview) while exports always render at native full resolution.
 */
export const STAGE_PREVIEW_MAX_LONG_EDGE = 1920;

export type StageRenderMode = 'offscreen-worker' | 'offscreen-main' | 'canvas-2d';

export interface StagePreviewDimensions {
  width: number;
  height: number;
  isDownscaled: boolean;
}

/**
 * Computes orientation-agnostic OffscreenCanvas dimensions for the interactive stage preview.
 * Preserves the exact aspect ratio (16:9, 9:16, 1:1) and even pixel parity while capping
 * 2K/4K live previews to `maxLongEdge` so GPU VRAM and fill-rate stay lean.
 */
export function computeStagePreviewDimensions(
  exportWidth: number,
  exportHeight: number,
  maxLongEdge: number = STAGE_PREVIEW_MAX_LONG_EDGE
): StagePreviewDimensions {
  const safeW = Math.max(2, Math.round(Number.isFinite(exportWidth) ? exportWidth : 1280));
  const safeH = Math.max(2, Math.round(Number.isFinite(exportHeight) ? exportHeight : 720));
  const cap = Math.max(
    320,
    Math.round(Number.isFinite(maxLongEdge) ? maxLongEdge : STAGE_PREVIEW_MAX_LONG_EDGE)
  );
  const longEdge = Math.max(safeW, safeH);

  if (longEdge <= cap) {
    return {
      width: safeW % 2 === 0 ? safeW : safeW + 1,
      height: safeH % 2 === 0 ? safeH : safeH + 1,
      isDownscaled: false,
    };
  }

  const scale = cap / longEdge;
  const scaledW = Math.max(2, Math.round((safeW * scale) / 2) * 2);
  const scaledH = Math.max(2, Math.round((safeH * scale) / 2) * 2);
  return {
    width: scaledW,
    height: scaledH,
    isDownscaled: true,
  };
}

export interface StageFramePayload {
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
  cues: LyricCue[];
  sampleRate: number;
  activeTransition?: ActiveTemplateTransition | null;
}

export type StageWorkerInboundMessage =
  | {
      type: 'init';
      width: number;
      height: number;
    }
  | {
      type: 'background';
      bitmap: ImageBitmap | null;
    }
  | ({
      type: 'render';
      frameId: number;
    } & StageFramePayload)
  | {
      type: 'release-buffers';
    }
  | {
      type: 'dispose';
    };

export type StageWorkerOutboundMessage =
  | { type: 'ready' }
  | { type: 'frame-done'; frameId: number; bitmap: ImageBitmap | null }
  | { type: 'error'; message: string };

export interface ScheduledStageFrame<T> {
  frameId: number;
  payload: T;
}

export interface StageFrameScheduler<T> {
  submit: (payload: T) => ScheduledStageFrame<T> | null;
  onFrameDone: () => ScheduledStageFrame<T> | null;
  setSuspended: (suspended: boolean) => ScheduledStageFrame<T> | null;
  isSuspended: () => boolean;
  isInFlight: () => boolean;
  hasPending: () => boolean;
  reset: () => void;
}

/**
 * Pure single-slot backpressure & export-suspension scheduler for OffscreenCanvas stage workers.
 * - Guarantees at most 1 frame is in-flight in the worker (prevents 60Hz postMessage queue buildup).
 * - Coalesces rapid updates by retaining only the latest pending frame so scrubbing/UI changes never drop.
 * - While `suspended === true` (e.g. during 4K exports), blocks all worker dispatches and remembers
 *   the latest frame to repaint cleanly as soon as export finishes.
 */
export function createStageFrameScheduler<T>(): StageFrameScheduler<T> {
  let inFlight = false;
  let suspended = false;
  let pending: T | null = null;
  let nextFrameId = 1;

  const dispatchNext = (payload: T): ScheduledStageFrame<T> => {
    inFlight = true;
    const frameId = nextFrameId++;
    return { frameId, payload };
  };

  return {
    submit(payload: T): ScheduledStageFrame<T> | null {
      if (suspended || inFlight) {
        pending = payload;
        return null;
      }
      pending = null;
      return dispatchNext(payload);
    },

    onFrameDone(): ScheduledStageFrame<T> | null {
      inFlight = false;
      if (suspended || pending === null) {
        return null;
      }
      const latest = pending;
      pending = null;
      return dispatchNext(latest);
    },

    setSuspended(nextSuspended: boolean): ScheduledStageFrame<T> | null {
      suspended = nextSuspended;
      if (!suspended && !inFlight && pending !== null) {
        const latest = pending;
        pending = null;
        return dispatchNext(latest);
      }
      return null;
    },

    isSuspended: () => suspended,
    isInFlight: () => inFlight,
    hasPending: () => pending !== null,

    reset(): void {
      inFlight = false;
      pending = null;
    },
  };
}

export interface StageOffscreenController {
  readonly mode: StageRenderMode;
  renderFrame: (payload: StageFramePayload) => void;
  setBackgroundImage: (image: HTMLImageElement | null) => void;
  setSuspendedForExport: (suspended: boolean) => void;
  isSuspendedForExport: () => boolean;
  dispose: () => void;
}

export interface StageControllerDeps {
  createWorker?: () => Worker;
  createBitmap?: (image: HTMLImageElement) => Promise<ImageBitmap>;
}

const controllerByCanvas = new WeakMap<HTMLCanvasElement, StageOffscreenController>();

function defaultCreateStageWorker(): Worker {
  return new Worker(new URL('../workers/stageRenderWorker.ts', import.meta.url), {
    type: 'module',
  });
}

function presentBitmapToCanvas(
  canvas: HTMLCanvasElement,
  bitmap: ImageBitmap,
  displayCtx: CanvasRenderingContext2D | null,
  bitmapCtx: ImageBitmapRenderingContext | null
): void {
  if (displayCtx) {
    if (canvas.width !== bitmap.width || canvas.height !== bitmap.height) {
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
    }
    displayCtx.drawImage(bitmap, 0, 0);
    try {
      bitmap.close();
    } catch {
      // Ignore close error
    }
    return;
  }
  if (bitmapCtx) {
    bitmapCtx.transferFromImageBitmap(bitmap);
  }
}

/**
 * Creates or returns the singleton OffscreenCanvas stage controller bound to a `<canvas>` element.
 * Offloads 100% of heavy Canvas 2D drawing (`renderVisualizerFrame` + `renderLyricsOverlay`) to a
 * dedicated Web Worker owning a GPU-backed `OffscreenCanvas`, presenting completed frames via
 * zero-copy `ImageBitmapRenderingContext.transferFromImageBitmap()`.
 */
export function getOrCreateStageOffscreenController(
  canvas: HTMLCanvasElement,
  initialWidth: number,
  initialHeight: number,
  deps: StageControllerDeps = {}
): StageOffscreenController {
  const existing = controllerByCanvas.get(canvas);
  if (existing) {
    return existing;
  }

  const createWorker = deps.createWorker ?? defaultCreateStageWorker;
  const createBitmap =
    deps.createBitmap ??
    (typeof createImageBitmap === 'function' ? (img) => createImageBitmap(img) : null);

  const previewInit = computeStagePreviewDimensions(initialWidth, initialHeight);
  const scheduler = createStageFrameScheduler<StageFramePayload>();

  // 1. Preferred Path: Dedicated Web Worker owning an OffscreenCanvas + zero-copy ImageBitmap presentation
  const canUseOffscreenWorker =
    typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined';

  if (canUseOffscreenWorker) {
    let worker: Worker | null = null;
    try {
      const display2dCtx =
        typeof canvas.getContext === 'function'
          ? canvas.getContext('2d', { alpha: false, willReadFrequently: false })
          : null;
      const bitmapCtx =
        !display2dCtx && typeof canvas.getContext === 'function'
          ? (canvas.getContext('bitmaprenderer') as ImageBitmapRenderingContext | null)
          : null;

      if (!display2dCtx && !bitmapCtx) {
        throw new Error('Display canvas presentation context unavailable.');
      }

      worker = createWorker();

      let disposed = false;
      let bgGeneration = 0;

      const postFrameToWorker = (scheduled: ScheduledStageFrame<StageFramePayload>) => {
        if (!worker || disposed) return;
        const { frameId, payload } = scheduled;
        const freqCopy = new Uint8Array(payload.frequencyData.length);
        freqCopy.set(payload.frequencyData);
        const timeCopy = new Uint8Array(payload.timeDomainData.length);
        timeCopy.set(payload.timeDomainData);

        const msg: StageWorkerInboundMessage = {
          type: 'render',
          frameId,
          width: payload.width,
          height: payload.height,
          currentTime: payload.currentTime,
          duration: payload.duration,
          isPlaying: payload.isPlaying,
          frequencyData: freqCopy,
          timeDomainData: timeCopy,
          metrics: payload.metrics,
          config: payload.config,
          palette: payload.palette,
          cues: payload.cues,
          sampleRate: payload.sampleRate,
          activeTransition: payload.activeTransition ?? null,
        };
        worker.postMessage(msg, [freqCopy.buffer, timeCopy.buffer]);
      };

      worker.onmessage = (ev: MessageEvent<StageWorkerOutboundMessage>) => {
        const data = ev.data;
        if (disposed) {
          if (data.type === 'frame-done' && data.bitmap) {
            try {
              data.bitmap.close();
            } catch {
              // Ignore close error
            }
          }
          return;
        }
        if (data.type === 'frame-done') {
          if (data.bitmap) {
            if (!scheduler.isSuspended()) {
              presentBitmapToCanvas(canvas, data.bitmap, display2dCtx, bitmapCtx);
              canvas.dataset.renderedFrameId = String(data.frameId);
            } else {
              try {
                data.bitmap.close();
              } catch {
                // Ignore close error
              }
            }
          }
          const next = scheduler.onFrameDone();
          if (next) postFrameToWorker(next);
        } else if (data.type === 'error') {
          // Unblock backpressure gate if a frame errors so the pipeline recovers cleanly
          scheduler.onFrameDone();
        }
      };

      worker.onerror = () => {
        if (!disposed) {
          scheduler.reset();
        }
      };

      const initMsg: StageWorkerInboundMessage = {
        type: 'init',
        width: previewInit.width,
        height: previewInit.height,
      };
      worker.postMessage(initMsg);

      canvas.dataset.renderMode = 'offscreen-worker';
      canvas.dataset.renderPaused = 'false';

      const controller: StageOffscreenController = {
        mode: 'offscreen-worker',

        renderFrame(payload: StageFramePayload) {
          if (disposed) return;
          const scheduled = scheduler.submit(payload);
          if (scheduled) {
            postFrameToWorker(scheduled);
          }
        },

        setBackgroundImage(image: HTMLImageElement | null) {
          if (disposed || !worker) return;
          const gen = ++bgGeneration;
          if (!image || !image.complete || image.naturalWidth <= 0 || !createBitmap) {
            worker.postMessage({
              type: 'background',
              bitmap: null,
            } satisfies StageWorkerInboundMessage);
            return;
          }
          void createBitmap(image)
            .then((bitmap) => {
              if (disposed || !worker || gen !== bgGeneration) {
                bitmap.close();
                return;
              }
              worker.postMessage(
                { type: 'background', bitmap } satisfies StageWorkerInboundMessage,
                [bitmap]
              );
            })
            .catch(() => {
              if (!disposed && worker && gen === bgGeneration) {
                worker.postMessage({
                  type: 'background',
                  bitmap: null,
                } satisfies StageWorkerInboundMessage);
              }
            });
        },

        setSuspendedForExport(suspended: boolean) {
          if (disposed || !worker) return;
          canvas.dataset.renderPaused = suspended ? 'export' : 'false';
          if (suspended) {
            scheduler.setSuspended(true);
            worker.postMessage({ type: 'release-buffers' } satisfies StageWorkerInboundMessage);
          } else {
            const flush = scheduler.setSuspended(false);
            if (flush) postFrameToWorker(flush);
          }
        },

        isSuspendedForExport: () => scheduler.isSuspended(),

        dispose() {
          if (disposed) return;
          disposed = true;
          scheduler.reset();
          try {
            worker?.postMessage({ type: 'dispose' } satisfies StageWorkerInboundMessage);
          } catch {
            // Ignore shutdown postMessage error
          }
          worker?.terminate();
          worker = null;
          controllerByCanvas.delete(canvas);
        },
      };

      controllerByCanvas.set(canvas, controller);
      return controller;
    } catch {
      worker?.terminate();
      // Fall through cleanly to OffscreenCanvas-on-main / direct 2D fallback
    }
  }

  // 2. Fallback Path: Render onto an OffscreenCanvas scratch buffer (or direct 2D canvas)
  // when Worker + OffscreenCanvas is unavailable.
  let offscreenScratch: OffscreenCanvas | null =
    typeof OffscreenCanvas !== 'undefined'
      ? new OffscreenCanvas(previewInit.width, previewInit.height)
      : null;
  let offscreenCtx: Canvas2DContext | null = offscreenScratch
    ? offscreenScratch.getContext('2d', {
        alpha: false,
        willReadFrequently: false,
        colorSpace: 'srgb',
      })
    : null;
  if (!offscreenCtx) {
    offscreenScratch = null;
  } else if (offscreenScratch) {
    registerOffscreenTexture(offscreenScratch, 'stage-offscreen-scratch');
  }

  const fallbackMode: StageRenderMode = offscreenScratch ? 'offscreen-main' : 'canvas-2d';
  const peakCaps = new Float32Array(64);
  let activeBg: HTMLImageElement | null = null;
  let suspended = false;
  let deferredPayload: StageFramePayload | null = null;

  canvas.dataset.renderMode = fallbackMode;
  canvas.dataset.renderPaused = 'false';

  const drawFallback = (payload: StageFramePayload) => {
    const targetW = Math.max(2, Math.round(payload.width));
    const targetH = Math.max(2, Math.round(payload.height));
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
    const displayCtx = canvas.getContext('2d', {
      alpha: false,
      willReadFrequently: false,
    });
    if (!displayCtx) return;

    if (offscreenScratch && offscreenCtx) {
      const renderedCtx = renderVisualizerSceneToOffscreen({
        surface: offscreenScratch,
        ctx: offscreenCtx,
        width: targetW,
        height: targetH,
        currentTime: payload.currentTime,
        duration: payload.duration,
        isPlaying: payload.isPlaying,
        frequencyData: payload.frequencyData,
        timeDomainData: payload.timeDomainData,
        metrics: payload.metrics,
        config: payload.config,
        palette: payload.palette,
        peakCaps,
        sampleRate: payload.sampleRate,
        backgroundImage: activeBg,
        cues: payload.cues,
        activeTransition: payload.activeTransition ?? null,
      });
      if (renderedCtx) {
        displayCtx.drawImage(offscreenScratch, 0, 0, targetW, targetH);
      }
      return;
    }

    renderVisualizerFrame({
      ctx: displayCtx,
      width: targetW,
      height: targetH,
      currentTime: payload.currentTime,
      duration: payload.duration,
      isPlaying: payload.isPlaying,
      frequencyData: payload.frequencyData,
      timeDomainData: payload.timeDomainData,
      metrics: payload.metrics,
      config: payload.config,
      palette: payload.palette,
      peakCaps,
      sampleRate: payload.sampleRate,
      backgroundImage: activeBg,
      cues: payload.cues,
      activeTransition: payload.activeTransition ?? null,
    });
    renderLyricsOverlay(
      displayCtx,
      targetW,
      targetH,
      payload.currentTime,
      payload.cues,
      payload.metrics,
      payload.config,
      payload.palette
    );
    applyScreenWideBeatPulseOverlay(
      displayCtx,
      targetW,
      targetH,
      payload.metrics,
      payload.config,
      peakCaps
    );
    applyPostLyricsVideoFade(
      displayCtx,
      targetW,
      targetH,
      payload.currentTime,
      payload.duration,
      payload.isPlaying,
      payload.config
    );
  };

  const controller: StageOffscreenController = {
    mode: fallbackMode,

    renderFrame(payload: StageFramePayload) {
      if (suspended) {
        deferredPayload = payload;
        return;
      }
      deferredPayload = null;
      drawFallback(payload);
    },

    setBackgroundImage(image: HTMLImageElement | null) {
      activeBg = image;
    },

    setSuspendedForExport(nextSuspended: boolean) {
      suspended = nextSuspended;
      canvas.dataset.renderPaused = nextSuspended ? 'export' : 'false';
      if (nextSuspended) {
        releaseVisualizerEffectBuffers(peakCaps);
      } else if (deferredPayload) {
        const next = deferredPayload;
        deferredPayload = null;
        drawFallback(next);
      }
    },

    isSuspendedForExport: () => suspended,

    dispose() {
      releaseVisualizerEffectBuffers(peakCaps);
      if (offscreenScratch) {
        unregisterOffscreenTexture(offscreenScratch);
        try {
          offscreenScratch.width = 0;
          offscreenScratch.height = 0;
        } catch {
          offscreenScratch.width = 1;
          offscreenScratch.height = 1;
        }
      }
      offscreenScratch = null;
      offscreenCtx = null;
      deferredPayload = null;
      controllerByCanvas.delete(canvas);
    },
  };

  controllerByCanvas.set(canvas, controller);
  return controller;
}
