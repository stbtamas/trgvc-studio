import test from 'node:test';
import assert from 'node:assert/strict';
import { PALETTE_PRESETS } from '../constants/presets';
import { DEFAULT_STUDIO_CONFIG } from './inspectorSections';
import {
  computeStagePreviewDimensions,
  createStageFrameScheduler,
  getOrCreateStageOffscreenController,
  STAGE_PREVIEW_MAX_LONG_EDGE,
  type StageFramePayload,
  type StageWorkerInboundMessage,
  type StageWorkerOutboundMessage,
} from './offscreenStagePipeline';
import {
  releaseVisualizerEffectBuffers,
  renderVisualizerSceneToOffscreen,
  type Canvas2DContext,
  type RenderCanvasSurface,
} from './visualizerRenderer';

function makeFramePayload(overrides: Partial<StageFramePayload> = {}): StageFramePayload {
  return {
    width: 1920,
    height: 1080,
    currentTime: 2.5,
    duration: 20,
    isPlaying: true,
    frequencyData: new Uint8Array(512).fill(96),
    timeDomainData: new Uint8Array(512).fill(128),
    metrics: {
      bass: 0.5,
      mid: 0.4,
      treble: 0.35,
      overall: 0.45,
      beatPulse: 0.6,
      isBeat: true,
      estimatedBpm: 120,
      beatPhase: 0.1,
    },
    config: DEFAULT_STUDIO_CONFIG,
    palette: PALETTE_PRESETS[0],
    cues: [{ id: 'c1', startTime: 0, endTime: 5, text: 'Test lyric line' }],
    sampleRate: 48000,
    ...overrides,
  };
}

function createMock2DContext(surface: { width: number; height: number }): Canvas2DContext {
  const grad = { addColorStop: () => undefined };
  const ctx = {
    canvas: surface,
    fillStyle: '#000',
    strokeStyle: '#fff',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    filter: 'none',
    shadowColor: 'transparent',
    shadowBlur: 0,
    font: '16px sans-serif',
    textAlign: 'left',
    textBaseline: 'top',
    imageSmoothingEnabled: true,
    save: () => undefined,
    restore: () => undefined,
    translate: () => undefined,
    rotate: () => undefined,
    scale: () => undefined,
    clearRect: () => undefined,
    fillRect: () => undefined,
    strokeRect: () => undefined,
    beginPath: () => undefined,
    closePath: () => undefined,
    moveTo: () => undefined,
    lineTo: () => undefined,
    quadraticCurveTo: () => undefined,
    bezierCurveTo: () => undefined,
    arc: () => undefined,
    ellipse: () => undefined,
    roundRect: () => undefined,
    fill: () => undefined,
    stroke: () => undefined,
    clip: () => undefined,
    drawImage: () => undefined,
    fillText: () => undefined,
    strokeText: () => undefined,
    measureText: (txt: string) => ({ width: txt.length * 8 }),
    createRadialGradient: () => grad,
    createLinearGradient: () => grad,
    setLineDash: () => undefined,
  };
  return ctx as unknown as Canvas2DContext;
}

test('computeStagePreviewDimensions keeps HD/FHD exact and caps 2K/4K symmetrically across 16:9, 9:16, and 1:1', () => {
  assert.deepEqual(computeStagePreviewDimensions(1280, 720), {
    width: 1280,
    height: 720,
    isDownscaled: false,
  });
  assert.deepEqual(computeStagePreviewDimensions(1920, 1080), {
    width: 1920,
    height: 1080,
    isDownscaled: false,
  });
  assert.deepEqual(computeStagePreviewDimensions(1080, 1920), {
    width: 1080,
    height: 1920,
    isDownscaled: false,
  });

  // 4K 16:9 and 4K 9:16 cap cleanly at STAGE_PREVIEW_MAX_LONG_EDGE (1920)
  const uhdLandscape = computeStagePreviewDimensions(3840, 2160);
  assert.deepEqual(uhdLandscape, {
    width: STAGE_PREVIEW_MAX_LONG_EDGE,
    height: 1080,
    isDownscaled: true,
  });

  const uhdPortrait = computeStagePreviewDimensions(2160, 3840);
  assert.deepEqual(uhdPortrait, {
    width: 1080,
    height: STAGE_PREVIEW_MAX_LONG_EDGE,
    isDownscaled: true,
  });

  const uhdSquare = computeStagePreviewDimensions(2160, 2160);
  assert.deepEqual(uhdSquare, {
    width: STAGE_PREVIEW_MAX_LONG_EDGE,
    height: STAGE_PREVIEW_MAX_LONG_EDGE,
    isDownscaled: true,
  });
});

test('createStageFrameScheduler enforces single-in-flight backpressure, coalesces rapid frames, and suspends during export', () => {
  const scheduler = createStageFrameScheduler<string>();

  // First frame dispatches immediately
  const first = scheduler.submit('frame-1');
  assert.ok(first);
  assert.equal(first.frameId, 1);
  assert.equal(first.payload, 'frame-1');
  assert.equal(scheduler.isInFlight(), true);

  // Subsequent frames while in-flight coalesce to latest only
  assert.equal(scheduler.submit('frame-2'), null);
  assert.equal(scheduler.submit('frame-3'), null);
  assert.equal(scheduler.hasPending(), true);

  // When frame-1 finishes, frame-3 (latest) flushes immediately
  const flushed = scheduler.onFrameDone();
  assert.ok(flushed);
  assert.equal(flushed.frameId, 2);
  assert.equal(flushed.payload, 'frame-3');
  assert.equal(scheduler.hasPending(), false);

  // Suspending for 4K export prevents further dispatches
  assert.equal(scheduler.setSuspended(true), null);
  assert.equal(scheduler.isSuspended(), true);
  assert.equal(scheduler.submit('frame-during-export'), null);
  assert.equal(scheduler.onFrameDone(), null);
  assert.equal(scheduler.isInFlight(), false);
  assert.equal(scheduler.hasPending(), true);

  // Resuming after export flushes the latest held frame cleanly
  const resumed = scheduler.setSuspended(false);
  assert.ok(resumed);
  assert.equal(resumed.payload, 'frame-during-export');
  assert.equal(scheduler.isInFlight(), true);
});

test('getOrCreateStageOffscreenController offloads frames to worker, presents zero-copy ImageBitmaps, and releases buffers during export', () => {
  const originalWorker = (globalThis as { Worker?: unknown }).Worker;
  const originalOffscreen = (globalThis as { OffscreenCanvas?: unknown }).OffscreenCanvas;

  const postedMessages: Array<{ msg: StageWorkerInboundMessage; transfer?: Transferable[] }> = [];
  let workerInstance: {
    onmessage: ((ev: MessageEvent<StageWorkerOutboundMessage>) => void) | null;
    onerror: (() => void) | null;
    terminated: boolean;
    postMessage: (msg: StageWorkerInboundMessage, transfer?: Transferable[]) => void;
    terminate: () => void;
  } | null = null;

  class FakeOffscreenCanvas {
    width: number;
    height: number;
    constructor(w: number, h: number) {
      this.width = w;
      this.height = h;
    }
  }

  (globalThis as { Worker?: unknown }).Worker = class {};
  (globalThis as { OffscreenCanvas?: unknown }).OffscreenCanvas = FakeOffscreenCanvas;

  try {
    let presentedBitmaps = 0;
    let closedBitmaps = 0;
    const fakeDisplay2dCtx = {
      drawImage() {
        presentedBitmaps++;
      },
    };
    const fakeCanvas = {
      width: 1920,
      height: 1080,
      dataset: {} as Record<string, string>,
      getContext(type: string) {
        return type === '2d' ? fakeDisplay2dCtx : null;
      },
    } as unknown as HTMLCanvasElement;

    const createWorker = () => {
      workerInstance = {
        onmessage: null,
        onerror: null,
        terminated: false,
        postMessage(msg: StageWorkerInboundMessage, transfer?: Transferable[]) {
          postedMessages.push({ msg, transfer });
        },
        terminate() {
          this.terminated = true;
        },
      };
      return workerInstance as unknown as Worker;
    };

    const controller1 = getOrCreateStageOffscreenController(fakeCanvas, 3840, 2160, {
      createWorker,
    });
    const controller2 = getOrCreateStageOffscreenController(fakeCanvas, 3840, 2160, {
      createWorker,
    });

    // Singleton guard returns identical controller instance per canvas element
    assert.equal(controller1, controller2);
    assert.equal(controller1.mode, 'offscreen-worker');
    assert.equal(fakeCanvas.dataset.renderMode, 'offscreen-worker');
    assert.equal(fakeCanvas.dataset.renderPaused, 'false');

    // First message must be 'init' with capped preview dimensions (1920x1080 for 4K 16:9)
    assert.equal(postedMessages.length, 1);
    assert.equal(postedMessages[0].msg.type, 'init');
    if (postedMessages[0].msg.type === 'init') {
      assert.equal(postedMessages[0].msg.width, 1920);
      assert.equal(postedMessages[0].msg.height, 1080);
    }

    // Submitting two frames while busy dispatches #1 immediately with transferable audio buffers and coalesces #2
    controller1.renderFrame(makeFramePayload({ currentTime: 1.0 }));
    controller1.renderFrame(makeFramePayload({ currentTime: 2.0 }));
    assert.equal(postedMessages.length, 2);
    assert.equal(postedMessages[1].msg.type, 'render');
    assert.equal(postedMessages[1].transfer?.length, 2);

    // Worker returns completed ImageBitmap -> blitted onto stage & closed cleanly; coalesced #2 dispatches
    const fakeBitmap = {
      width: 1920,
      height: 1080,
      close: () => {
        closedBitmaps++;
      },
    } as unknown as ImageBitmap;
    workerInstance!.onmessage?.({
      data: { type: 'frame-done', frameId: 1, bitmap: fakeBitmap },
    } as MessageEvent<StageWorkerOutboundMessage>);
    assert.equal(presentedBitmaps, 1);
    assert.equal(closedBitmaps, 1);
    assert.equal(fakeCanvas.dataset.renderedFrameId, '1');
    assert.equal(postedMessages.length, 3);
    assert.equal(postedMessages[2].msg.type, 'render');
    if (postedMessages[2].msg.type === 'render') {
      assert.equal(postedMessages[2].msg.currentTime, 2.0);
    }

    // Suspending for 4K export marks canvas paused and instructs worker to release GPU scratch buffers
    controller1.setSuspendedForExport(true);
    assert.equal(controller1.isSuspendedForExport(), true);
    assert.equal(fakeCanvas.dataset.renderPaused, 'export');
    assert.equal(postedMessages[3].msg.type, 'release-buffers');

    // Rendering while suspended does NOT post to worker
    controller1.renderFrame(makeFramePayload({ currentTime: 3.0 }));
    assert.equal(postedMessages.length, 4);

    // Cleanup disposes and terminates worker
    controller1.dispose();
    assert.equal(workerInstance!.terminated, true);
  } finally {
    (globalThis as { Worker?: unknown }).Worker = originalWorker;
    (globalThis as { OffscreenCanvas?: unknown }).OffscreenCanvas = originalOffscreen;
  }
});

test('renderVisualizerSceneToOffscreen resizes surface and renders frame + lyrics, and releaseVisualizerEffectBuffers cleans up cleanly', () => {
  const surfaceObj = {
    width: 300,
    height: 150,
    getContext() {
      return ctx;
    },
  };
  const ctx = createMock2DContext(surfaceObj);
  const peakCaps = new Float32Array(64);
  const payload = makeFramePayload({ width: 1280, height: 720 });

  const usedCtx = renderVisualizerSceneToOffscreen({
    surface: surfaceObj as unknown as RenderCanvasSurface,
    width: 1280,
    height: 720,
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
    cues: payload.cues,
  });

  assert.equal(usedCtx, ctx);
  assert.equal(surfaceObj.width, 1280);
  assert.equal(surfaceObj.height, 720);

  // Calling releaseVisualizerEffectBuffers must never throw and cleanly releases cached buffers
  assert.doesNotThrow(() => releaseVisualizerEffectBuffers(peakCaps));
});
