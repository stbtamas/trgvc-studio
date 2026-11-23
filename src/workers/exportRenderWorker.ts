/// <reference lib="webworker" />
import type { LyricCue, PalettePreset, VisualizerConfig } from '../types';
import { createBeatDetectorState, stepBeatDetector } from '../utils/beatDetector';
import {
  createWebCodecsFramePipeline,
  getExportMjpegQuality,
  getExportRingBufferSize,
  type ClientWebCodecsCodec,
  type WebCodecsProbeResult,
} from '../utils/gpuAcceleration';
import { computeSpectrumFrameFromPcm } from '../utils/offlineAudioSpectrum';
import {
  applyScreenWideBeatPulseOverlay,
  releaseVisualizerEffectBuffers,
  renderLyricsOverlay,
  renderVisualizerFrame,
} from '../utils/visualizerRenderer';

export interface ExportWorkerRequest {
  mode: 'webcodecs' | 'mjpeg';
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
}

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
      type: 'done';
      segmentIndex: number;
      mode: 'webcodecs' | 'mjpeg';
      codec?: ClientWebCodecsCodec;
      buffer: ArrayBuffer;
    }
  | {
      type: 'error';
      segmentIndex: number;
      message: string;
    };

function createOffscreenRingBuffer(width: number, height: number, count: number) {
  const surfaces: Array<{ surface: OffscreenCanvas; ctx: OffscreenCanvasRenderingContext2D }> = [];
  for (let i = 0; i < count; i++) {
    const surface = new OffscreenCanvas(width, height);
    const ctx = surface.getContext('2d', {
      alpha: false,
      desynchronized: true,
      willReadFrequently: false,
      colorSpace: 'srgb',
    });
    if (!ctx) {
      throw new Error('GPU OffscreenCanvas 2D context is unavailable inside worker.');
    }
    surfaces.push({ surface, ctx });
  }
  return surfaces;
}

self.onmessage = async (event: MessageEvent<ExportWorkerRequest>) => {
  const req = event.data;
  const {
    mode,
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
  } = req;

  let pipeline: ReturnType<typeof createWebCodecsFramePipeline> | null = null;
  const peakCaps = new Float32Array(64);
  let activeRing: Array<{ surface: OffscreenCanvas; ctx: OffscreenCanvasRenderingContext2D }> = [];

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

      // Resolution-aware GPU ring buffer avoids single-texture fence stalls and 4K VRAM thrashing
      const ringSize = getExportRingBufferSize(width, height, 'webcodecs');
      const ring = createOffscreenRingBuffer(width, height, ringSize);
      activeRing = ring;
      pipeline = createWebCodecsFramePipeline({ probe, fps });

      for (let localIdx = 0; localIdx < frameCount; localIdx++) {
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

        // Force IDR keyframe + Annex-B parameter sets on the first frame of every segment
        // so parallel worker bitstreams concatenate into one valid continuous elementary stream.
        await pipeline.encodeFrame(slot.surface, localIdx, localIdx === 0);

        if ((localIdx + 1) % reportInterval === 0 || localIdx === frameCount - 1) {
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

    // Parallel MJPEG mode: resolution-tuned GPU OffscreenCanvas feeding server hevc_nvenc / HW encoder
    const poolSize = getExportRingBufferSize(width, height, 'mjpeg');
    const jpegQuality = getExportMjpegQuality(width, height);
    const ring = createOffscreenRingBuffer(width, height, poolSize);
    activeRing = ring;
    const slotPromises: Array<Promise<void> | null> = new Array(poolSize).fill(null);
    const jpegChunks: Uint8Array[] = new Array<Uint8Array>(frameCount);

    for (let localIdx = 0; localIdx < frameCount; localIdx++) {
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
      if (slotPromises[slotIndex]) {
        await slotPromises[slotIndex];
        slotPromises[slotIndex] = null;
      }

      const activeSurface = ring[slotIndex];

      renderVisualizerFrame({
        ctx: activeSurface.ctx,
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

      renderLyricsOverlay(
        activeSurface.ctx,
        width,
        height,
        tSec,
        cues,
        metrics,
        config,
        palette
      );

      applyScreenWideBeatPulseOverlay(
        activeSurface.ctx,
        width,
        height,
        metrics,
        config,
        peakCaps
      );

      const targetIdx = localIdx;
      slotPromises[slotIndex] = activeSurface.surface
        .convertToBlob({ type: 'image/jpeg', quality: jpegQuality })
        .then((blob) => blob.arrayBuffer())
        .then((ab) => {
          jpegChunks[targetIdx] = new Uint8Array(ab);
        });

      if ((localIdx + 1) % reportInterval === 0 || localIdx === frameCount - 1) {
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
    }

    await Promise.all(slotPromises.filter((p): p is Promise<void> => p !== null));

    let totalBytes = 0;
    for (const chunk of jpegChunks) {
      totalBytes += chunk ? chunk.byteLength : 0;
    }
    const merged = new Uint8Array(new ArrayBuffer(totalBytes));
    let offset = 0;
    for (const chunk of jpegChunks) {
      if (!chunk) continue;
      merged.set(chunk, offset);
      offset += chunk.byteLength;
    }

    const response: ExportWorkerResponse = {
      type: 'done',
      segmentIndex,
      mode: 'mjpeg',
      buffer: merged.buffer,
    };
    self.postMessage(response, [merged.buffer]);
  } catch (err) {
    pipeline?.abort();
    const response: ExportWorkerResponse = {
      type: 'error',
      segmentIndex,
      message: err instanceof Error ? err.message : String(err),
    };
    self.postMessage(response);
  } finally {
    releaseVisualizerEffectBuffers(peakCaps);
    for (const slot of activeRing) {
      slot.surface.width = 1;
      slot.surface.height = 1;
    }
    activeRing = [];
    if (backgroundBitmap) {
      try {
        backgroundBitmap.close();
      } catch {
        // Ignore close error
      }
    }
  }
};
