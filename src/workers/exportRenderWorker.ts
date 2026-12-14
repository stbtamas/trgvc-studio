/// <reference lib="webworker" />
import type { LyricCue, PalettePreset, VisualizerConfig } from '../types';
import { createBeatDetectorState, stepBeatDetector } from '../utils/beatDetector';
import {
  createResilientJpegSurfaceEncoder,
  createWebCodecsFramePipeline,
  getExportMjpegQuality,
  getExportRingBufferSize,
  type ClientWebCodecsCodec,
  type ResilientJpegSurfaceEncoder,
  type WebCodecsProbeResult,
} from '../utils/gpuAcceleration';
import { releaseCanvasSurface } from '../utils/gpuResourceOptimizer';
import { computeSpectrumFrameFromPcm } from '../utils/offlineAudioSpectrum';
import {
  flushAllRenderPerfCaches,
  flushLightweightRenderCaches,
} from '../utils/renderPerfCache';
import { getStreamChunkFrameCount } from '../utils/streamingExport';
import {
  applyPostLyricsVideoFade,
  applyScreenWideBeatPulseOverlay,
  clearVisualizerWrapTextCache,
  releaseVisualizerEffectBuffers,
  renderLyricsOverlay,
  renderVisualizerFrame,
} from '../utils/visualizerRenderer';
import {
  compositeUpscaledKeyframePlate,
  type AiUpscaleCompositeMode,
  type UpscaledKeyframePlate,
} from '../utils/aiKeyframeUpscaler';

export interface ExportWorkerRequest {
  type?: 'start';
  mode: 'webcodecs' | 'mjpeg';
  streaming?: boolean;
  ringBufferSize?: number;
  mjpegQuality?: number;
  chunkFrameCount?: number;
  maxInFlightChunks?: number;
  yieldPauseMs?: number;
  startingChunkSeq?: number;
  gcFlushEveryChunks?: number;
  gpuUtilizationMode?: 'balanced' | 'max-gpu';
  segmentIndex: number;
  startFrame: number;
  endFrame: number;
  fps: number;
  clipStart: number;
  duration: number;
  width: number;
  height: number;
  sampleRate: number;
  /**
   * PCM slice starting at `pcmStartSec` covering the 2-second warm-up + segment frames.
   */
  samples: Float32Array;
  pcmStartSec: number;
  config: VisualizerConfig;
  palette: PalettePreset;
  cues: LyricCue[];
  probe?: WebCodecsProbeResult;
  backgroundBitmap?: ImageBitmap | null;
  upscaledKeyframes?: Array<{ timeSec: number; bitmap: ImageBitmap }>;
  upscaledCompositeMode?: AiUpscaleCompositeMode;
  upscaledBlendStrength?: number;
}

export interface ExportWorkerChunkAck {
  type: 'chunk-ack';
  chunkSeq: number;
  error?: string;
}

export type ExportWorkerInboundMessage = ExportWorkerRequest | ExportWorkerChunkAck;

export type ExportWorkerResponse =
  | {
      type: 'progress';
      segmentIndex: number;
      completedFrames: number;
      frameIndex: number;
      frameTimestampSec: number;
      audioPlayheadSec: number;
    }
  | {
      type: 'chunk';
      segmentIndex: number;
      mode: 'webcodecs' | 'mjpeg';
      chunkSeq: number;
      frameCount: number;
      codec?: ClientWebCodecsCodec;
      buffer: ArrayBuffer;
    }
  | {
      type: 'done';
      segmentIndex: number;
      mode: 'webcodecs' | 'mjpeg';
      codec?: ClientWebCodecsCodec;
      buffer?: ArrayBuffer;
      totalChunks?: number;
    }
  | {
      type: 'error';
      segmentIndex: number;
      message: string;
    };

function createSingleOffscreenSurface(
  width: number,
  height: number
): { surface: OffscreenCanvas; ctx: OffscreenCanvasRenderingContext2D } {
  const surface = new OffscreenCanvas(width, height);
  const ctx = surface.getContext('2d', {
    alpha: false,
    // Synchronized surface avoids D3D11 SharedImage mailbox crashes during sustained export readbacks
    desynchronized: false,
    willReadFrequently: false,
    colorSpace: 'srgb',
  });
  if (!ctx) {
    throw new Error('GPU OffscreenCanvas 2D context is unavailable inside worker.');
  }
  return { surface, ctx };
}

function createOffscreenRingBuffer(width: number, height: number, count: number) {
  const surfaces: Array<{ surface: OffscreenCanvas; ctx: OffscreenCanvasRenderingContext2D }> = [];
  for (let i = 0; i < count; i++) {
    surfaces.push(createSingleOffscreenSurface(width, height));
  }
  return surfaces;
}

function mergeByteChunks(chunks: Uint8Array[]): ArrayBuffer {
  let totalBytes = 0;
  for (const chunk of chunks) {
    totalBytes += chunk ? chunk.byteLength : 0;
  }
  const merged = new Uint8Array(new ArrayBuffer(totalBytes));
  let offset = 0;
  for (const chunk of chunks) {
    if (!chunk || chunk.byteLength === 0) continue;
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return merged.buffer;
}

/**
 * Zero-delay macrotask yield using MessageChannel (avoids Chromium's 4ms minimum clamp
 * on nested setTimeout(fn, 0) calls, which otherwise starves the GPU pipeline).
 */
function yieldWorkerMacrotask(delayMs: number): Promise<void> {
  if (delayMs > 0) {
    return new Promise<void>((resolve) => setTimeout(resolve, delayMs));
  }
  if (typeof MessageChannel !== 'undefined') {
    return new Promise<void>((resolve) => {
      const ch = new MessageChannel();
      ch.port1.onmessage = () => {
        ch.port1.close();
        ch.port2.close();
        resolve();
      };
      ch.port2.postMessage(null);
    });
  }
  return Promise.resolve();
}

// Per-worker chunk acknowledgement tracker for bounded-memory live streaming
let inFlightChunkAcks = 0;
let chunkAckError: Error | null = null;
let ackWaiters: Array<() => void> = [];

function notifyAckWaiters() {
  const waiters = ackWaiters;
  ackWaiters = [];
  for (const fn of waiters) fn();
}

function waitForInFlightBelow(maxAllowed: number): Promise<void> {
  if (chunkAckError) return Promise.reject(chunkAckError);
  if (inFlightChunkAcks <= maxAllowed) return Promise.resolve();
  return new Promise<void>((resolve, reject) => {
    const check = () => {
      if (chunkAckError) {
        reject(chunkAckError);
        return;
      }
      if (inFlightChunkAcks <= maxAllowed) {
        resolve();
        return;
      }
      ackWaiters.push(check);
    };
    ackWaiters.push(check);
  });
}

self.onmessage = async (event: MessageEvent<ExportWorkerInboundMessage>) => {
  const incoming = event.data;
  if (incoming && incoming.type === 'chunk-ack') {
    inFlightChunkAcks = Math.max(0, inFlightChunkAcks - 1);
    if (incoming.error && !chunkAckError) {
      chunkAckError = new Error(incoming.error);
    }
    notifyAckWaiters();
    return;
  }

  const req = incoming as ExportWorkerRequest;
  inFlightChunkAcks = 0;
  chunkAckError = null;
  ackWaiters = [];

  const {
    mode,
    streaming = false,
    ringBufferSize: requestedRingSize,
    mjpegQuality: requestedMjpegQuality,
    chunkFrameCount: requestedChunkFrames,
    maxInFlightChunks: requestedMaxInFlight,
    yieldPauseMs: requestedYieldPauseMs,
    startingChunkSeq = 0,
    gcFlushEveryChunks = 4,
    gpuUtilizationMode = 'balanced',
    segmentIndex,
    startFrame,
    endFrame,
    fps,
    clipStart,
    duration,
    width,
    height,
    sampleRate,
    samples,
    pcmStartSec,
    config,
    palette,
    cues,
    probe,
    backgroundBitmap = null,
    upscaledKeyframes = [],
    upscaledCompositeMode = 'optical-detail',
    upscaledBlendStrength = 0.72,
  } = req;

  const upscaledPlates: UpscaledKeyframePlate[] = upscaledKeyframes.map((kf) => ({
    timeSec: kf.timeSec,
    source: kf.bitmap,
  }));

  let pipeline: ReturnType<typeof createWebCodecsFramePipeline> | null = null;
  let jpegEncoder: ResilientJpegSurfaceEncoder | null = null;
  const peakCaps = new Float32Array(64);
  let activeRing: Array<{ surface: OffscreenCanvas; ctx: OffscreenCanvasRenderingContext2D }> = [];

  const isMaxGpu = gpuUtilizationMode === 'max-gpu';
  // Lossless RAM guard backpressure: bound unacknowledged chunks in flight (0 = strict sequential ACK, 1-4 = overlapped upload)
  const MAX_IN_FLIGHT_CHUNKS = Math.max(0, Math.min(isMaxGpu ? 4 : 1, requestedMaxInFlight ?? (isMaxGpu ? 3 : 1)));
  const interChunkYieldMs = Math.max(0, Math.min(60, requestedYieldPauseMs ?? 0));
  const effectiveChunkFrames = Math.max(
    4,
    requestedChunkFrames ?? getStreamChunkFrameCount(width, height, mode)
  );
  const framePixels = Math.max(1, width * height);
  const isHighRes = framePixels >= 3_000_000;
  // In Max GPU Turbo mode, skip artificial per-frame setTimeout pauses completely so GPU raster
  // and hardware NVENC/WebCodecs stay continuously saturated (only micro-yield to deliver ACKs).
  const frameYieldEvery = isMaxGpu
    ? framePixels >= 6_000_000
      ? 64
      : 96
    : framePixels >= 6_000_000 || MAX_IN_FLIGHT_CHUNKS === 0
      ? 4
      : 8;
  const frameYieldMs = isMaxGpu ? 0 : Math.max(2, Math.min(8, interChunkYieldMs || 2));
  let nextChunkSeq = Math.max(0, Math.floor(startingChunkSeq));
  let chunksPostedInBatch = 0;
  const cacheFlushCadence = Math.max(
    1,
    Math.floor(isMaxGpu ? gcFlushEveryChunks * 2 : gcFlushEveryChunks)
  );

  const postStreamChunk = async (
    chunksToFlush: Uint8Array[],
    framesInBatch: number,
    codec?: ClientWebCodecsCodec
  ) => {
    if (chunksToFlush.length === 0) return;
    await waitForInFlightBelow(MAX_IN_FLIGHT_CHUNKS);
    const buffer = mergeByteChunks(chunksToFlush);
    chunksToFlush.length = 0;
    if (buffer.byteLength === 0) return;
    const seq = nextChunkSeq++;
    chunksPostedInBatch += 1;
    inFlightChunkAcks += 1;
    const msg: ExportWorkerResponse = {
      type: 'chunk',
      segmentIndex,
      mode,
      chunkSeq: seq,
      frameCount: framesInBatch,
      codec,
      buffer,
    };
    self.postMessage(msg, [buffer]);
    if (MAX_IN_FLIGHT_CHUNKS === 0) {
      // Strict sequential ACK mode: wait until main thread finishes uploading and frees chunk memory
      await waitForInFlightBelow(0);
    }
    if (chunksPostedInBatch % cacheFlushCadence === 0) {
      // Mid-stream maintenance: clear lightweight JS lookup/FFT caches ONLY.
      // Never purge active OffscreenCanvas scratch textures mid-render — shrinking live
      // motion-blur/bloom/glow/background surfaces to 0x0 crashes ctx.drawImage on the
      // next frame and forces GPU texture reallocation stalls. Full texture deallocation
      // happens cleanly in the finally block when this worker batch finishes.
      flushLightweightRenderCaches();
      clearVisualizerWrapTextCache();
      if (!isMaxGpu) {
        const gcFn = (globalThis as { gc?: () => void }).gc;
        if (typeof gcFn === 'function') {
          try {
            gcFn();
          } catch {
            // Ignore restricted GC call
          }
        }
      }
    }
    // Event-loop yield lets Chromium deliver chunk ACKs without Chromium's 4ms setTimeout clamp
    if (interChunkYieldMs > 0) {
      await yieldWorkerMacrotask(interChunkYieldMs);
    } else if (!isMaxGpu) {
      await yieldWorkerMacrotask(0);
    }
  };

  try {
    const frameCount = Math.max(0, endFrame - startFrame);
    const segmentStartSec = clipStart + startFrame / fps;

    // 1. Warm up beat detector & spectrum smoothing over the 2s window before startFrame
    const beatState = createBeatDetectorState();
    const freqBuffer = new Uint8Array(512);
    const timeBuffer = new Uint8Array(512);
    let prevMagnitudes: Float32Array | null = null;

    if (segmentStartSec > 0.05) {
      const warmUpStart = Math.max(0, segmentStartSec - 2.0);
      const warmFrames = Math.round((segmentStartSec - warmUpStart) * fps);
      for (let w = 0; w < warmFrames; w++) {
        const tSec = warmUpStart + w / fps;
        const localPcmSec = Math.max(0, tSec - pcmStartSec);
        prevMagnitudes = computeSpectrumFrameFromPcm(
          samples,
          sampleRate,
          localPcmSec,
          prevMagnitudes,
          freqBuffer,
          timeBuffer
        );
        stepBeatDetector(
          beatState,
          freqBuffer,
          tSec * 1000,
          config.beatSensitivity,
          config.motionSmoothing,
          config.bpmOverride,
          config.beatPhaseOffsetMs,
          tSec * 1000
        );
      }
    }

    const reportInterval = Math.max(4, fps === 60 ? 12 : 6);

    if (mode === 'webcodecs') {
      if (!probe) {
        throw new Error('Missing WebCodecs probe configuration for GPU worker.');
      }

      const rawRingSize = Math.max(
        1,
        requestedRingSize ?? getExportRingBufferSize(width, height, 'webcodecs')
      );
      // Honor multi-surface ring buffering in Max GPU mode (even at 2K/4K) so GPU rasterization
      // of frame N+1 overlaps hardware VideoFrame ingestion of frame N with zero pipeline bubble.
      const ringSize = isMaxGpu ? Math.max(2, Math.min(3, rawRingSize)) : isHighRes ? 1 : rawRingSize;
      const ring = createOffscreenRingBuffer(width, height, ringSize);
      activeRing = ring;

      const pendingWebCodecsChunks: Uint8Array[] = [];
      let pendingWebCodecsBytes = 0;
      let pendingWebCodecsFrames = 0;
      const WEBCODECS_FLUSH_BYTE_THRESHOLD = isMaxGpu ? 8 * 1024 * 1024 : 3 * 1024 * 1024;

      pipeline = createWebCodecsFramePipeline({
        probe,
        fps,
        maxQueueDepth: isMaxGpu ? 16 : 3,
        onChunk: streaming
          ? (chunk) => {
              pendingWebCodecsChunks.push(chunk);
              pendingWebCodecsBytes += chunk.byteLength;
              pendingWebCodecsFrames += 1;
            }
          : undefined,
      });

      for (let localIdx = 0; localIdx < frameCount; localIdx++) {
        if (chunkAckError) throw chunkAckError;
        const frameIdx = startFrame + localIdx;
        const tSec = clipStart + frameIdx / fps;
        const tMs = tSec * 1000;
        const localPcmSec = Math.max(0, tSec - pcmStartSec);

        prevMagnitudes = computeSpectrumFrameFromPcm(
          samples,
          sampleRate,
          localPcmSec,
          prevMagnitudes,
          freqBuffer,
          timeBuffer
        );

        const metrics = stepBeatDetector(
          beatState,
          freqBuffer,
          tMs,
          config.beatSensitivity,
          config.motionSmoothing,
          config.bpmOverride,
          config.beatPhaseOffsetMs,
          tMs
        );

        const slot = ring[localIdx % ring.length];

        renderVisualizerFrame({
          ctx: slot.ctx,
          width,
          height,
          currentTime: tSec,
          duration,
          isPlaying: true,
          frequencyData: freqBuffer,
          timeDomainData: timeBuffer,
          metrics,
          config,
          palette,
          peakCaps,
          sampleRate,
          backgroundImage: backgroundBitmap,
          cues,
        });

        if (upscaledPlates.length > 0) {
          compositeUpscaledKeyframePlate({
            ctx: slot.ctx,
            width,
            height,
            keyframes: upscaledPlates,
            timeSec: tSec,
            compositeMode: upscaledCompositeMode,
            blendStrength: upscaledBlendStrength,
            beatBoost: metrics.beatPulse,
          });
        }

        renderLyricsOverlay(
          slot.ctx,
          width,
          height,
          tSec,
          cues,
          metrics,
          config,
          palette
        );

        applyScreenWideBeatPulseOverlay(
          slot.ctx,
          width,
          height,
          metrics,
          config,
          peakCaps
        );

        applyPostLyricsVideoFade(
          slot.ctx,
          width,
          height,
          Math.max(0, tSec - clipStart),
          duration,
          true,
          config
        );

        await pipeline.encodeFrame(slot.surface, localIdx, localIdx === 0);

        if (
          streaming &&
          (pendingWebCodecsFrames >= effectiveChunkFrames ||
            pendingWebCodecsBytes >= WEBCODECS_FLUSH_BYTE_THRESHOLD)
        ) {
          const batch = pendingWebCodecsChunks.splice(0, pendingWebCodecsChunks.length);
          const flushedFrames = pendingWebCodecsFrames;
          pendingWebCodecsBytes = 0;
          pendingWebCodecsFrames = 0;
          await postStreamChunk(batch, flushedFrames, probe.codec);
        }

        if (localIdx === 0 || (localIdx + 1) % reportInterval === 0 || localIdx === frameCount - 1) {
          const maxPcmLocalSec = sampleRate > 0 ? samples.length / sampleRate : localPcmSec;
          const sampledAudioPlayheadSec = pcmStartSec + Math.min(localPcmSec, maxPcmLocalSec);
          self.postMessage({
            type: 'progress',
            segmentIndex,
            completedFrames: localIdx + 1,
            frameIndex: frameIdx,
            frameTimestampSec: tSec,
            audioPlayheadSec: sampledAudioPlayheadSec,
          } satisfies ExportWorkerResponse);
        }

        if ((localIdx + 1) % frameYieldEvery === 0) {
          await yieldWorkerMacrotask(frameYieldMs);
        }
      }

      if (streaming) {
        const finished = await pipeline.finishBuffer();
        if (pendingWebCodecsChunks.length > 0) {
          const batch = pendingWebCodecsChunks.splice(0, pendingWebCodecsChunks.length);
          const flushedFrames = pendingWebCodecsFrames;
          pendingWebCodecsBytes = 0;
          pendingWebCodecsFrames = 0;
          await postStreamChunk(batch, flushedFrames, finished.codec);
        }
        await waitForInFlightBelow(0);
        const response: ExportWorkerResponse = {
          type: 'done',
          segmentIndex,
          mode: 'webcodecs',
          codec: finished.codec,
          totalChunks: nextChunkSeq,
        };
        self.postMessage(response);
        return;
      }

      const finished = await pipeline.finishBuffer();
      const response: ExportWorkerResponse = {
        type: 'done',
        segmentIndex,
        mode: 'webcodecs',
        codec: finished.codec,
        buffer: finished.buffer,
      };
      self.postMessage(response, [finished.buffer]);
      return;
    }

    // Parallel MJPEG mode: GPU OffscreenCanvas streaming bounded chunks straight to live Server NVENC
    const rawPoolSize = Math.max(
      1,
      requestedRingSize ?? getExportRingBufferSize(width, height, 'mjpeg')
    );
    // In Max GPU mode, honor the budgeted 1-surface or 2-surface ring (1 surface when running
    // 4-6 parallel 4K workers keeps total VRAM compact; 2 surfaces overlaps draw & JPEG readback),
    // while strictly capping in-flight convertToBlob() to 1 per worker to prevent EncodingError.
    const poolSize = isMaxGpu ? Math.max(1, Math.min(2, rawPoolSize)) : isHighRes ? 1 : Math.min(2, rawPoolSize);
    const jpegQuality = requestedMjpegQuality ?? getExportMjpegQuality(width, height, gpuUtilizationMode);
    const ring = createOffscreenRingBuffer(width, height, poolSize);
    activeRing = ring;
    jpegEncoder = createResilientJpegSurfaceEncoder({
      width,
      height,
      quality: jpegQuality,
    });

    const jpegBatch: Uint8Array[] = streaming
      ? new Array<Uint8Array>(effectiveChunkFrames)
      : new Array<Uint8Array>(frameCount);
    let batchWriteCursor = 0;
    let inFlightEncode: Promise<void> | null = null;
    let inFlightEncodeError: unknown = null;

    const drainInFlightEncode = async () => {
      if (inFlightEncode) {
        const pending = inFlightEncode;
        inFlightEncode = null;
        await pending;
      }
      if (inFlightEncodeError) {
        const err = inFlightEncodeError;
        inFlightEncodeError = null;
        throw err;
      }
    };

    const flushMjpegBatch = async () => {
      if (batchWriteCursor <= 0) return;
      await drainInFlightEncode();
      const readySlice = jpegBatch.slice(0, batchWriteCursor);
      const count = batchWriteCursor;
      batchWriteCursor = 0;
      for (let i = 0; i < count; i++) {
        // Release references immediately for GC
        jpegBatch[i] = undefined as unknown as Uint8Array;
      }
      await postStreamChunk(readySlice, count);
    };

    const renderFrameToSurface = (
      target: { surface: OffscreenCanvas; ctx: OffscreenCanvasRenderingContext2D },
      tSec: number,
      metrics: ReturnType<typeof stepBeatDetector>
    ) => {
      renderVisualizerFrame({
        ctx: target.ctx,
        width,
        height,
        currentTime: tSec,
        duration,
        isPlaying: true,
        frequencyData: freqBuffer,
        timeDomainData: timeBuffer,
        metrics,
        config,
        palette,
        peakCaps,
        sampleRate,
        backgroundImage: backgroundBitmap,
        cues,
      });

      if (upscaledPlates.length > 0) {
        compositeUpscaledKeyframePlate({
          ctx: target.ctx,
          width,
          height,
          keyframes: upscaledPlates,
          timeSec: tSec,
          compositeMode: upscaledCompositeMode,
          blendStrength: upscaledBlendStrength,
          beatBoost: metrics.beatPulse,
        });
      }

      renderLyricsOverlay(
        target.ctx,
        width,
        height,
        tSec,
        cues,
        metrics,
        config,
        palette
      );

      applyScreenWideBeatPulseOverlay(
        target.ctx,
        width,
        height,
        metrics,
        config,
        peakCaps
      );

      applyPostLyricsVideoFade(
        target.ctx,
        width,
        height,
        Math.max(0, tSec - clipStart),
        duration,
        true,
        config
      );
    };

    for (let localIdx = 0; localIdx < frameCount; localIdx++) {
      if (chunkAckError) throw chunkAckError;
      const frameIdx = startFrame + localIdx;
      const tSec = clipStart + frameIdx / fps;
      const tMs = tSec * 1000;
      const localPcmSec = Math.max(0, tSec - pcmStartSec);

      prevMagnitudes = computeSpectrumFrameFromPcm(
        samples,
        sampleRate,
        localPcmSec,
        prevMagnitudes,
        freqBuffer,
        timeBuffer
      );

      const metrics = stepBeatDetector(
        beatState,
        freqBuffer,
        tMs,
        config.beatSensitivity,
        config.motionSmoothing,
        config.bpmOverride,
        config.beatPhaseOffsetMs,
        tMs
      );

      const slotIndex = localIdx % poolSize;
      // When poolSize === 1, wait for previous readback before redrawing the sole surface.
      // When poolSize === 2, ring[slotIndex] is idle while ring[1 - slotIndex] encodes in parallel!
      if (poolSize === 1) {
        await drainInFlightEncode();
      }

      let activeSurface = ring[slotIndex];
      if (
        activeSurface.surface.width !== width ||
        activeSurface.surface.height !== height ||
        (typeof activeSurface.ctx.isContextLost === 'function' && activeSurface.ctx.isContextLost())
      ) {
        releaseCanvasSurface(activeSurface.surface);
        activeSurface = createSingleOffscreenSurface(width, height);
        ring[slotIndex] = activeSurface;
      }

      renderFrameToSurface(activeSurface, tSec, metrics);

      // Ensure the previous frame's JPEG readback has completed BEFORE starting this frame's
      // readback: preserves 100% GPU-draw <-> JPEG-encode overlap while keeping at most 1 active
      // 4K convertToBlob() per worker (prevents Chromium D3D11/OOP-R EncodingError readback storms).
      await drainInFlightEncode();

      const targetIdx = streaming ? batchWriteCursor++ : localIdx;
      const capturedSlotIdx = slotIndex;
      const capturedSurface = activeSurface;
      const capturedTimeSec = tSec;
      const capturedMetrics = metrics;

      const encodePromise = jpegEncoder
        .encodeFrameBytes({
          surface: capturedSurface.surface,
          ctx: capturedSurface.ctx,
          recoverAndRerender: () => {
            try {
              releaseVisualizerEffectBuffers(peakCaps);
              releaseCanvasSurface(ring[capturedSlotIdx].surface);
              const fresh = createSingleOffscreenSurface(width, height);
              ring[capturedSlotIdx] = fresh;
              renderFrameToSurface(fresh, capturedTimeSec, capturedMetrics);
              return fresh;
            } catch {
              return null;
            }
          },
        })
        .then((bytes) => {
          jpegBatch[targetIdx] = bytes;
        })
        .catch((err) => {
          inFlightEncodeError = err;
        });

      if (poolSize === 1) {
        await encodePromise;
        await drainInFlightEncode();
      } else {
        inFlightEncode = encodePromise;
      }

      if (streaming && batchWriteCursor >= effectiveChunkFrames) {
        await flushMjpegBatch();
      }

      if (localIdx === 0 || (localIdx + 1) % reportInterval === 0 || localIdx === frameCount - 1) {
        const maxPcmLocalSec = sampleRate > 0 ? samples.length / sampleRate : localPcmSec;
        const sampledAudioPlayheadSec = pcmStartSec + Math.min(localPcmSec, maxPcmLocalSec);
        self.postMessage({
          type: 'progress',
          segmentIndex,
          completedFrames: localIdx + 1,
          frameIndex: frameIdx,
          frameTimestampSec: tSec,
          audioPlayheadSec: sampledAudioPlayheadSec,
        } satisfies ExportWorkerResponse);
      }

      if ((localIdx + 1) % frameYieldEvery === 0) {
        await yieldWorkerMacrotask(frameYieldMs);
      }
    }

    if (streaming) {
      await flushMjpegBatch();
      await waitForInFlightBelow(0);
      const response: ExportWorkerResponse = {
        type: 'done',
        segmentIndex,
        mode: 'mjpeg',
        totalChunks: nextChunkSeq,
      };
      self.postMessage(response);
      return;
    }

    await drainInFlightEncode();
    const mergedBuffer = mergeByteChunks(jpegBatch);

    const response: ExportWorkerResponse = {
      type: 'done',
      segmentIndex,
      mode: 'mjpeg',
      buffer: mergedBuffer,
    };
    self.postMessage(response, [mergedBuffer]);
  } catch (err) {
    pipeline?.abort();
    const response: ExportWorkerResponse = {
      type: 'error',
      segmentIndex,
      message: err instanceof Error ? err.message : String(err),
    };
    self.postMessage(response);
  } finally {
    jpegEncoder?.dispose();
    jpegEncoder = null;
    releaseVisualizerEffectBuffers(peakCaps);
    flushAllRenderPerfCaches();
    clearVisualizerWrapTextCache();
    for (const slot of activeRing) {
      releaseCanvasSurface(slot.surface);
    }
    activeRing = [];
    if (backgroundBitmap) {
      try {
        backgroundBitmap.close();
      } catch {
        // Ignore close error
      }
    }
    for (const kf of upscaledKeyframes) {
      try {
        kf.bitmap.close();
      } catch {
        // Ignore close error
      }
    }
    const gcFn = (globalThis as { gc?: () => void }).gc;
    if (typeof gcFn === 'function') {
      try {
        gcFn();
      } catch {
        // Ignore restricted GC call
      }
    }
  }
};
