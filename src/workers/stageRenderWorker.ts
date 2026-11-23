/// <reference lib="webworker" />
import type {
  StageWorkerInboundMessage,
  StageWorkerOutboundMessage,
} from '../utils/offscreenStagePipeline';
import {
  releaseVisualizerEffectBuffers,
  renderVisualizerSceneToOffscreen,
} from '../utils/visualizerRenderer';

let stageCanvas: OffscreenCanvas | null = null;
let stageCtx: OffscreenCanvasRenderingContext2D | null = null;
let backgroundBitmap: ImageBitmap | null = null;
const peakCaps = new Float32Array(64);

function closeBackgroundBitmap(): void {
  if (!backgroundBitmap) return;
  try {
    backgroundBitmap.close();
  } catch {
    // Ignore close error
  }
  backgroundBitmap = null;
}

function ensureStageOffscreenSurface(
  width: number,
  height: number
): { canvas: OffscreenCanvas; ctx: OffscreenCanvasRenderingContext2D } | null {
  const targetWidth = Math.max(2, Math.round(width));
  const targetHeight = Math.max(2, Math.round(height));

  if (!stageCanvas) {
    stageCanvas = new OffscreenCanvas(targetWidth, targetHeight);
    stageCtx = stageCanvas.getContext('2d', {
      alpha: false,
      willReadFrequently: false,
      colorSpace: 'srgb',
    });
  } else if (stageCanvas.width !== targetWidth || stageCanvas.height !== targetHeight) {
    stageCanvas.width = targetWidth;
    stageCanvas.height = targetHeight;
    if (!stageCtx) {
      stageCtx = stageCanvas.getContext('2d', {
        alpha: false,
        willReadFrequently: false,
        colorSpace: 'srgb',
      });
    }
  }

  if (!stageCtx) return null;
  return { canvas: stageCanvas, ctx: stageCtx };
}

self.onmessage = (event: MessageEvent<StageWorkerInboundMessage>) => {
  const msg = event.data;

  try {
    if (msg.type === 'init') {
      ensureStageOffscreenSurface(msg.width, msg.height);
      self.postMessage({ type: 'ready' } satisfies StageWorkerOutboundMessage);
      return;
    }

    if (msg.type === 'background') {
      closeBackgroundBitmap();
      backgroundBitmap = msg.bitmap;
      return;
    }

    if (msg.type === 'release-buffers') {
      // Free all stage OffscreenCanvas scratch textures (bloom, glow, motion blur, bg blur)
      // and shrink the worker OffscreenCanvas immediately when a high-res 4K export starts
      // so export workers get uncontested GPU VRAM and rasterization throughput.
      releaseVisualizerEffectBuffers(peakCaps);
      if (stageCanvas) {
        stageCanvas.width = 1;
        stageCanvas.height = 1;
      }
      return;
    }

    if (msg.type === 'dispose') {
      releaseVisualizerEffectBuffers(peakCaps);
      closeBackgroundBitmap();
      if (stageCanvas) {
        stageCanvas.width = 1;
        stageCanvas.height = 1;
      }
      stageCtx = null;
      stageCanvas = null;
      return;
    }

    if (msg.type === 'render') {
      const target = ensureStageOffscreenSurface(msg.width, msg.height);
      if (!target) {
        self.postMessage({
          type: 'frame-done',
          frameId: msg.frameId,
          bitmap: null,
        } satisfies StageWorkerOutboundMessage);
        return;
      }

      renderVisualizerSceneToOffscreen({
        surface: target.canvas,
        ctx: target.ctx,
        width: target.canvas.width,
        height: target.canvas.height,
        currentTime: msg.currentTime,
        duration: msg.duration,
        isPlaying: msg.isPlaying,
        frequencyData: msg.frequencyData,
        timeDomainData: msg.timeDomainData,
        metrics: msg.metrics,
        config: msg.config,
        palette: msg.palette,
        peakCaps,
        sampleRate: msg.sampleRate,
        backgroundImage: backgroundBitmap,
        cues: msg.cues,
        activeTransition: msg.activeTransition ?? null,
      });

      const bitmap = target.canvas.transferToImageBitmap();
      self.postMessage(
        {
          type: 'frame-done',
          frameId: msg.frameId,
          bitmap,
        } satisfies StageWorkerOutboundMessage,
        [bitmap]
      );
    }
  } catch (err) {
    self.postMessage({
      type: 'error',
      message: err instanceof Error ? err.message : String(err),
    } satisfies StageWorkerOutboundMessage);
  }
};
