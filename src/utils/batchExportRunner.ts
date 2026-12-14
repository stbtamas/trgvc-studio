import type { ExportFps, ExportResolutionId, VisualizerConfig } from '../types';
import { createBeatDetectorState, stepBeatDetector } from './beatDetector';
import { getResolutionDimensions } from './exportResolution';
import {
  createExportCanvasSurface,
  encodeSurfaceToJpegBlob,
  yieldToEventLoop,
} from './gpuAcceleration';
import {
  computeSpectrumFrameFromPcm,
  renderFilteredPcmForExport,
} from './offlineAudioSpectrum';
import { releaseCanvasSurface } from './gpuResourceOptimizer';
import {
  applyPostLyricsVideoFade,
  applyScreenWideBeatPulseOverlay,
  releaseVisualizerEffectBuffers,
  renderVisualizerFrame,
} from './visualizerRenderer';
import {
  buildBatchOutputFilename,
  clampBatchClipDuration,
  type BatchExportDurationMode,
  type BatchExportFormatId,
  type BatchExportJobItem,
} from './batchExportQueue';

export interface BatchJobRenderOptions {
  job: BatchExportJobItem;
  format: BatchExportFormatId;
  resolutionOverride: ExportResolutionId | 'match-template';
  fpsOverride: ExportFps | 'match-template';
  durationMode: BatchExportDurationMode;
  backgroundImage: HTMLImageElement | null;
  signal: AbortSignal;
  waitWhilePaused: () => Promise<void>;
  onProgress: (update: {
    status: 'decoding' | 'rendering' | 'encoding';
    progressPct: number;
    phaseLabel: string;
    durationSec?: number;
  }) => void;
}

export interface BatchJobRenderResult {
  blob: Blob;
  fileName: string;
  mimeType: string;
  durationSec: number;
  encoderLabel: string;
}

function throwIfAborted(signal: AbortSignal): void {
  if (signal.aborted) {
    throw new DOMException('Batch export job cancelled', 'AbortError');
  }
}

/**
 * Generates a compact, genuine musical RIFF/WAV Blob with distinct BPM, bassline,
 * and synth chords for the "Load Sample Folder (3 Tracks)" quick-test workflow.
 */
function buildSyntheticTrackWavBlob(opts: {
  durationSec: number;
  bpm: number;
  rootHz: number;
  seedInit: number;
  sampleRate?: number;
}): Blob {
  const sampleRate = opts.sampleRate ?? 22050;
  const numSamples = Math.max(1, Math.floor(opts.durationSec * sampleRate));
  const pcmData = new Int16Array(numSamples);
  const beatDur = 60 / opts.bpm;
  const sixteenthDur = beatDur / 4;
  let seed = opts.seedInit >>> 0;
  const nextNoise = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return (seed / 0xffffffff) * 2 - 1;
  };

  const intervals = [1, 1.1892, 1.4983, 1.7818];
  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const beatIndex = Math.floor(t / beatDur);
    const beatPos = t - beatIndex * beatDur;
    const sixteenthIndex = Math.floor(t / sixteenthDur);
    const sixteenthPos = t - sixteenthIndex * sixteenthDur;

    let kick = 0;
    if (beatPos < 0.22) {
      const env = Math.exp(-beatPos * 19);
      const freq = 46 + 90 * Math.exp(-beatPos * 30);
      kick = Math.sin(2 * Math.PI * freq * beatPos) * env * 0.72;
    }

    let snare = 0;
    if (beatIndex % 2 === 1 && beatPos < 0.16) {
      const env = Math.exp(-beatPos * 25);
      snare = (nextNoise() * 0.6 + Math.sin(2 * Math.PI * 210 * beatPos) * 0.4) * env * 0.36;
    }

    let hihat = 0;
    if (sixteenthIndex % 2 === 1 && sixteenthPos < 0.05) {
      hihat = nextNoise() * Math.exp(-sixteenthPos * 52) * 0.14;
    }

    const bassFreq = opts.rootHz * (beatIndex % 8 < 4 ? 0.5 : 0.667);
    const sidechain = Math.min(1, beatPos / 0.11);
    const bass = Math.sin(2 * Math.PI * bassFreq * t) * sidechain * 0.28;

    const arpFreq = opts.rootHz * 2 * intervals[sixteenthIndex % intervals.length];
    const arp = Math.sin(2 * Math.PI * arpFreq * t) * Math.exp(-sixteenthPos * 11) * 0.2;

    const fadeIn = Math.min(1, t / 0.15);
    const fadeOut = Math.min(1, Math.max(0, (opts.durationSec - t) / 0.25));
    const mixed = Math.tanh((kick + snare + hihat + bass + arp) * 0.95) * fadeIn * fadeOut;
    pcmData[i] = Math.max(-32767, Math.min(32767, Math.round(mixed * 32000)));
  }

  const buffer = new ArrayBuffer(44 + pcmData.byteLength);
  const view = new DataView(buffer);
  const writeStr = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i++) {
      view.setUint8(offset + i, value.charCodeAt(i));
    }
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + pcmData.byteLength, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, pcmData.byteLength, true);
  new Int16Array(buffer, 44).set(pcmData);

  return new Blob([buffer], { type: 'audio/wav' });
}

export interface BatchDiscoveredFile {
  file: File;
  relativePath: string;
}

/**
 * Creates a deterministic 3-track virtual folder so users can test full folder
 * batch queueing & background processing immediately without hunting for audio files.
 */
export function createSampleBatchAudioFolderFiles(): BatchDiscoveredFile[] {
  const specs = [
    {
      name: '01 - Midnight_Signal.wav',
      relativePath: 'TRGVC_Demo_Album/01 - Midnight_Signal.wav',
      durationSec: 4.5,
      bpm: 124,
      rootHz: 110,
      seedInit: 1001,
    },
    {
      name: '02 - Neon_Pulse_Horizon.wav',
      relativePath: 'TRGVC_Demo_Album/02 - Neon_Pulse_Horizon.wav',
      durationSec: 4.5,
      bpm: 132,
      rootHz: 130.81,
      seedInit: 2048,
    },
    {
      name: '03 - Velvet_Afterglow.wav',
      relativePath: 'TRGVC_Demo_Album/03 - Velvet_Afterglow.wav',
      durationSec: 4.5,
      bpm: 116,
      rootHz: 98,
      seedInit: 4099,
    },
  ];

  return specs.map((spec) => {
    const blob = buildSyntheticTrackWavBlob(spec);
    const file = new File([blob], spec.name, { type: 'audio/wav', lastModified: Date.now() });
    return {
      file,
      relativePath: spec.relativePath,
    };
  });
}

/**
 * Recursively collects files from a drag-and-drop DataTransfer (supporting dropped
 * directories via webkitGetAsEntry as well as plain FileLists).
 */
export async function collectDroppedAudioFiles(
  dataTransfer: DataTransfer
): Promise<BatchDiscoveredFile[]> {
  const results: BatchDiscoveredFile[] = [];

  type WebkitEntryLike = {
    isFile: boolean;
    isDirectory: boolean;
    name: string;
    fullPath?: string;
    file?: (cb: (f: File) => void, err?: (e: unknown) => void) => void;
    createReader?: () => {
      readEntries: (cb: (entries: WebkitEntryLike[]) => void, err?: (e: unknown) => void) => void;
    };
  };

  const traverseEntry = async (entry: WebkitEntryLike, parentPath = ''): Promise<void> => {
    if (entry.isFile && entry.file) {
      await new Promise<void>((resolve) => {
        entry.file!(
          (file) => {
            const rel = parentPath ? `${parentPath}/${file.name}` : file.name;
            results.push({ file, relativePath: rel });
            resolve();
          },
          () => resolve()
        );
      });
      return;
    }

    if (entry.isDirectory && entry.createReader) {
      const reader = entry.createReader();
      const dirPath = parentPath ? `${parentPath}/${entry.name}` : entry.name;
      const readAllEntries = async (): Promise<WebkitEntryLike[]> => {
        const all: WebkitEntryLike[] = [];
        for (;;) {
          const batch = await new Promise<WebkitEntryLike[]>((resolve) => {
            reader.readEntries(
              (entries) => resolve(entries),
              () => resolve([])
            );
          });
          if (batch.length === 0) break;
          all.push(...batch);
        }
        return all;
      };
      const children = await readAllEntries();
      for (const child of children) {
        await traverseEntry(child, dirPath);
      }
    }
  };

  const items = dataTransfer.items ? Array.from(dataTransfer.items) : [];
  const entries: WebkitEntryLike[] = [];
  for (const item of items) {
    const withEntry = item as unknown as {
      webkitGetAsEntry?: () => WebkitEntryLike | null;
    };
    const found = typeof withEntry.webkitGetAsEntry === 'function' ? withEntry.webkitGetAsEntry() : null;
    if (found) {
      entries.push(found);
    }
  }

  if (entries.length > 0) {
    for (const entry of entries) {
      await traverseEntry(entry);
    }
    return results;
  }

  for (const file of Array.from(dataTransfer.files)) {
    const withRel = file as File & { webkitRelativePath?: string };
    results.push({
      file,
      relativePath: withRel.webkitRelativePath || file.name,
    });
  }
  return results;
}

async function concatUint8Arrays(chunks: Uint8Array[]): Promise<ArrayBuffer> {
  const totalBytes = chunks.reduce((sum, c) => sum + c.byteLength, 0);
  const merged = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return merged.buffer;
}

/**
 * Fallback browser-local WebM capture using Canvas + MediaRecorder when the
 * server streaming FFmpeg endpoint is unavailable (e.g. offline PWA mode).
 */
async function renderJobViaLocalMediaRecorderFallback(
  opts: BatchJobRenderOptions,
  samples: Float32Array,
  sampleRate: number,
  clipDurationSec: number,
  width: number,
  height: number,
  fps: ExportFps,
  jobConfig: VisualizerConfig
): Promise<BatchJobRenderResult> {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize 2D canvas for batch render.');
  }

  const totalFrames = Math.max(1, Math.round(clipDurationSec * fps));
  const palette = opts.job.appliedTemplate.palette;
  const freqBuffer = new Uint8Array(512);
  const timeBuffer = new Uint8Array(512);
  const peakCaps = new Float32Array(256);
  const beatState = createBeatDetectorState();
  let prevMagnitudes: Float32Array | null = null;

  const canRecord =
    typeof MediaRecorder !== 'undefined' && typeof canvas.captureStream === 'function';
  if (!canRecord) {
    // Still render a representative visual frame as PNG fallback if MediaRecorder is missing
    const midSec = clipDurationSec * 0.35;
    computeSpectrumFrameFromPcm(samples, sampleRate, midSec, null, freqBuffer, timeBuffer);
    const metrics = stepBeatDetector(
      beatState,
      freqBuffer,
      midSec * 1000,
      jobConfig.beatSensitivity,
      jobConfig.motionSmoothing,
      jobConfig.bpmOverride,
      jobConfig.beatPhaseOffsetMs,
      midSec * 1000
    );
    renderVisualizerFrame({
      ctx,
      width,
      height,
      currentTime: midSec,
      duration: clipDurationSec,
      isPlaying: true,
      frequencyData: freqBuffer,
      timeDomainData: timeBuffer,
      metrics,
      config: jobConfig,
      palette,
      peakCaps,
      sampleRate,
      backgroundImage: opts.backgroundImage,
      cues: [],
    });
    const pngBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Canvas encode failed'))), 'image/png');
    });
    releaseVisualizerEffectBuffers(peakCaps);
    return {
      blob: pngBlob,
      fileName: buildBatchOutputFilename(opts.job.trackTitle, opts.job.appliedTemplate.templateId, 'png'),
      mimeType: 'image/png',
      durationSec: clipDurationSec,
      encoderLabel: 'Client Frame Snapshot',
    };
  }

  const preferredMime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
    ? 'video/webm;codecs=vp9'
    : MediaRecorder.isTypeSupported('video/webm;codecs=vp8')
      ? 'video/webm;codecs=vp8'
      : 'video/webm';

  const stream = canvas.captureStream(fps);
  const recorder = new MediaRecorder(stream, {
    mimeType: preferredMime,
    videoBitsPerSecond: 6_000_000,
  });
  const recordedChunks: Blob[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) recordedChunks.push(ev.data);
  };
  const stoppedPromise = new Promise<void>((resolve) => {
    recorder.onstop = () => resolve();
  });

  recorder.start(250);
  try {
    for (let frameIdx = 0; frameIdx < totalFrames; frameIdx++) {
      throwIfAborted(opts.signal);
      await opts.waitWhilePaused();
      throwIfAborted(opts.signal);

      const tSec = Math.min(clipDurationSec, frameIdx / fps);
      prevMagnitudes = computeSpectrumFrameFromPcm(
        samples,
        sampleRate,
        tSec,
        prevMagnitudes,
        freqBuffer,
        timeBuffer
      );
      const metrics = stepBeatDetector(
        beatState,
        freqBuffer,
        tSec * 1000,
        jobConfig.beatSensitivity,
        jobConfig.motionSmoothing,
        jobConfig.bpmOverride,
        jobConfig.beatPhaseOffsetMs,
        tSec * 1000
      );

      renderVisualizerFrame({
        ctx,
        width,
        height,
        currentTime: tSec,
        duration: clipDurationSec,
        isPlaying: true,
        frequencyData: freqBuffer,
        timeDomainData: timeBuffer,
        metrics,
        config: jobConfig,
        palette,
        peakCaps,
        sampleRate,
        backgroundImage: opts.backgroundImage,
        cues: [],
      });
      applyScreenWideBeatPulseOverlay(ctx, width, height, metrics, jobConfig, peakCaps);
      applyPostLyricsVideoFade(ctx, width, height, tSec, clipDurationSec, true, jobConfig);

      if (frameIdx % 4 === 0 || frameIdx === totalFrames - 1) {
        const pct = Math.min(94, 10 + Math.round(((frameIdx + 1) / totalFrames) * 84));
        opts.onProgress({
          status: 'rendering',
          progressPct: pct,
          phaseLabel: `Rendering frame ${frameIdx + 1}/${totalFrames} (local WebM)`,
          durationSec: clipDurationSec,
        });
        await yieldToEventLoop();
      }
    }
  } finally {
    if (recorder.state !== 'inactive') {
      recorder.stop();
    }
    stream.getTracks().forEach((t) => t.stop());
    releaseVisualizerEffectBuffers(peakCaps);
  }

  await stoppedPromise;
  opts.onProgress({
    status: 'encoding',
    progressPct: 98,
    phaseLabel: 'Finalizing WebM package...',
    durationSec: clipDurationSec,
  });

  const blob = new Blob(recordedChunks, { type: 'video/webm' });
  return {
    blob,
    fileName: buildBatchOutputFilename(
      opts.job.trackTitle,
      opts.job.appliedTemplate.templateId,
      'webm'
    ),
    mimeType: 'video/webm',
    durationSec: clipDurationSec,
    encoderLabel: 'Browser WebM',
  };
}

/**
 * Renders a single queued audio file with its stamped active template & palette
 * in the background. Uses the live server streaming FFmpeg pipeline (/api/export/stream/*)
 * for full audio+video muxed MP4/WebM output, with automatic client fallback.
 */
export async function renderBatchExportJob(
  opts: BatchJobRenderOptions
): Promise<BatchJobRenderResult> {
  throwIfAborted(opts.signal);
  await opts.waitWhilePaused();
  throwIfAborted(opts.signal);

  const snapshot = opts.job.appliedTemplate;
  const resolvedResolution: ExportResolutionId =
    opts.resolutionOverride === 'match-template'
      ? snapshot.exportResolution
      : opts.resolutionOverride;
  const resolvedFps: ExportFps =
    opts.fpsOverride === 'match-template' ? snapshot.exportFps : opts.fpsOverride;
  const dims = getResolutionDimensions(snapshot.aspectRatio, resolvedResolution);

  const jobConfig: VisualizerConfig = {
    ...snapshot.configSnapshot,
    trackTitle: opts.job.trackTitle,
    artistName: opts.job.artistName,
    syncWithAlbumArt: false,
    paletteId: snapshot.paletteId,
    customPalette: snapshot.palette,
    exportResolution: resolvedResolution,
    exportFps: resolvedFps,
  };

  opts.onProgress({
    status: 'decoding',
    progressPct: 4,
    phaseLabel: 'Decoding audio waveform & spectrum...',
  });

  const { samples, sampleRate } = await renderFilteredPcmForExport(
    opts.job.file,
    jobConfig.audioEffects
  );
  throwIfAborted(opts.signal);

  const rawDurationSec = Math.max(0.5, samples.length / Math.max(1, sampleRate));
  const clipDurationSec = clampBatchClipDuration(rawDurationSec, opts.durationMode);
  const totalFrames = Math.max(1, Math.round(clipDurationSec * resolvedFps));

  opts.onProgress({
    status: 'decoding',
    progressPct: 10,
    phaseLabel: `Prepared ${totalFrames.toLocaleString()} frames (${dims.width}×${dims.height} @ ${resolvedFps}fps)`,
    durationSec: rawDurationSec,
  });

  // Attempt live server FFmpeg streaming export so output contains full synced audio + crisp MP4/WebM
  let sessionId: string | null = null;
  try {
    const startForm = new FormData();
    startForm.append('audio', opts.job.file, opts.job.fileName);
    if (jobConfig.audioMaster) {
      startForm.append('audioMaster', JSON.stringify(jobConfig.audioMaster));
    }
    startForm.append('streamMode', 'both');
    startForm.append('videoFormat', opts.format);
    startForm.append('width', String(dims.width));
    startForm.append('height', String(dims.height));
    startForm.append('fps', String(resolvedFps));
    startForm.append('audioQuality', jobConfig.exportAudioQuality || 'high');
    startForm.append('gpuAcceleration', jobConfig.exportGpuAcceleration ? 'true' : 'false');
    startForm.append(
      'gpuUtilizationMode',
      jobConfig.exportGpuAcceleration ? 'max-gpu' : 'balanced'
    );
    startForm.append('clipStart', '0');
    startForm.append('clipDuration', String(clipDurationSec));
    startForm.append('filename', opts.job.trackTitle || 'trgvc-batch');
    startForm.append('inputKind', 'mjpeg');
    startForm.append('segmentCount', '1');

    const startRes = await fetch('/api/export/stream/start', {
      method: 'POST',
      body: startForm,
      signal: opts.signal,
    });

    if (!startRes.ok) {
      throw new Error(`Stream start rejected (${startRes.status})`);
    }
    const startMeta = (await startRes.json()) as {
      sessionId: string;
      gpuLabel?: string;
    };
    sessionId = startMeta.sessionId;

    const poolSize = jobConfig.exportGpuAcceleration ? 2 : 1;
    const surfaces = Array.from({ length: poolSize }, () =>
      createExportCanvasSurface(dims.width, dims.height, Boolean(jobConfig.exportGpuAcceleration))
    );
    const slotPromises: Array<Promise<void> | null> = new Array(poolSize).fill(null);

    const freqBuffer = new Uint8Array(512);
    const timeBuffer = new Uint8Array(512);
    const peakCaps = new Float32Array(256);
    const beatState = createBeatDetectorState();
    let prevMagnitudes: Float32Array | null = null;

    const chunkFrames =
      dims.width * dims.height >= 3_000_000
        ? jobConfig.exportGpuAcceleration
          ? 24
          : 16
        : jobConfig.exportGpuAcceleration
          ? 36
          : 24;
    let batchSlots: Array<Uint8Array | null> = new Array(chunkFrames).fill(null);
    let batchCount = 0;
    let chunkSeq = 0;
    let inFlightUpload: Promise<void> = Promise.resolve();

    const scheduleChunkFlush = async () => {
      if (batchCount === 0 || !sessionId) return;
      // Wait for all pending surface encode jobs filling this batch before concatenating
      await Promise.all(slotPromises.filter((p): p is Promise<void> => p !== null));
      slotPromises.fill(null);

      const readyFrames: Uint8Array[] = [];
      for (let i = 0; i < batchCount; i++) {
        const frameBytes = batchSlots[i];
        if (frameBytes) readyFrames.push(frameBytes);
      }
      batchSlots = new Array(chunkFrames).fill(null);
      batchCount = 0;
      if (readyFrames.length === 0) return;

      const payload = await concatUint8Arrays(readyFrames);
      const seq = chunkSeq++;
      const activeSessionId = sessionId;

      // Ensure at most one previous chunk upload is still in flight before queuing the next
      await inFlightUpload;
      inFlightUpload = (async () => {
        const res = await fetch(
          `/api/export/stream/${encodeURIComponent(activeSessionId)}/chunk?segment=0&seq=${seq}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/octet-stream' },
            body: payload,
            signal: opts.signal,
          }
        );
        if (!res.ok) {
          throw new Error(`Chunk ${seq} upload failed (${res.status})`);
        }
      })();
    };

    try {
      for (let frameIdx = 0; frameIdx < totalFrames; frameIdx++) {
        throwIfAborted(opts.signal);
        await opts.waitWhilePaused();
        throwIfAborted(opts.signal);

        const slotIdx = frameIdx % poolSize;
        if (slotPromises[slotIdx]) {
          await slotPromises[slotIdx];
          slotPromises[slotIdx] = null;
        }
        const { surface, ctx } = surfaces[slotIdx];

        const tSec = Math.min(clipDurationSec, frameIdx / resolvedFps);
        prevMagnitudes = computeSpectrumFrameFromPcm(
          samples,
          sampleRate,
          tSec,
          prevMagnitudes,
          freqBuffer,
          timeBuffer
        );
        const metrics = stepBeatDetector(
          beatState,
          freqBuffer,
          tSec * 1000,
          jobConfig.beatSensitivity,
          jobConfig.motionSmoothing,
          jobConfig.bpmOverride,
          jobConfig.beatPhaseOffsetMs,
          tSec * 1000
        );

        renderVisualizerFrame({
          ctx,
          width: dims.width,
          height: dims.height,
          currentTime: tSec,
          duration: clipDurationSec,
          isPlaying: true,
          frequencyData: freqBuffer,
          timeDomainData: timeBuffer,
          metrics,
          config: jobConfig,
          palette: snapshot.palette,
          peakCaps,
          sampleRate,
          backgroundImage: opts.backgroundImage,
          cues: [],
        });
        applyScreenWideBeatPulseOverlay(ctx, dims.width, dims.height, metrics, jobConfig, peakCaps);
        applyPostLyricsVideoFade(ctx, dims.width, dims.height, tSec, clipDurationSec, true, jobConfig);

        const targetBatchPos = batchCount++;
        const activeBatchSlots = batchSlots;
        slotPromises[slotIdx] = encodeSurfaceToJpegBlob(surface, 0.86)
          .then((jpegBlob) => jpegBlob.arrayBuffer())
          .then((ab) => {
            activeBatchSlots[targetBatchPos] = new Uint8Array(ab);
          });

        if (batchCount >= chunkFrames) {
          await scheduleChunkFlush();
        }

        const progressInterval = jobConfig.exportGpuAcceleration ? 12 : 4;
        if (frameIdx % progressInterval === 0 || frameIdx === totalFrames - 1) {
          const pct = Math.min(88, 10 + Math.round(((frameIdx + 1) / totalFrames) * 78));
          opts.onProgress({
            status: 'rendering',
            progressPct: pct,
            phaseLabel: `Rendering frame ${frameIdx + 1}/${totalFrames}`,
            durationSec: rawDurationSec,
          });
          if (!jobConfig.exportGpuAcceleration || frameIdx % 24 === 0) {
            await yieldToEventLoop();
          }
        }
      }

      await scheduleChunkFlush();
      await inFlightUpload;
    } finally {
      releaseVisualizerEffectBuffers(peakCaps);
      for (const item of surfaces) {
        releaseCanvasSurface(item.surface);
      }
    }

    throwIfAborted(opts.signal);
    opts.onProgress({
      status: 'encoding',
      progressPct: 91,
      phaseLabel: 'Muxing audio & encoding video master...',
      durationSec: rawDurationSec,
    });

    const segDoneRes = await fetch(
      `/api/export/stream/${encodeURIComponent(sessionId)}/segment-done?segment=0`,
      { method: 'POST', signal: opts.signal }
    );
    if (!segDoneRes.ok) {
      throw new Error(`Segment finalize failed (${segDoneRes.status})`);
    }

    const finishRes = await fetch(
      `/api/export/stream/${encodeURIComponent(sessionId)}/finish`,
      { method: 'POST', signal: opts.signal }
    );
    sessionId = null;

    if (!finishRes.ok) {
      throw new Error(`Video master finalize failed (${finishRes.status})`);
    }

    const outputBlob = await finishRes.blob();
    const ext = opts.format === 'webm-vp9' ? 'webm' : 'mp4';
    const mimeType =
      outputBlob.type || (ext === 'webm' ? 'video/webm' : 'video/mp4');
    const encoderLabel =
      finishRes.headers.get('X-Trgvc-Encoder') ||
      startMeta.gpuLabel ||
      (opts.format === 'mp4-hevc' ? 'HEVC H.265' : opts.format === 'webm-vp9' ? 'VP9 WebM' : 'H.264 MP4');

    return {
      blob: outputBlob,
      fileName: buildBatchOutputFilename(opts.job.trackTitle, snapshot.templateId, ext),
      mimeType,
      durationSec: rawDurationSec,
      encoderLabel,
    };
  } catch (err) {
    if (sessionId) {
      void fetch(`/api/export/stream/${encodeURIComponent(sessionId)}`, {
        method: 'DELETE',
      }).catch(() => undefined);
    }
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    if (opts.signal.aborted) {
      throw new DOMException('Batch export job cancelled', 'AbortError');
    }

    // Automatic client-side fallback when server FFmpeg is unreachable or busy
    return renderJobViaLocalMediaRecorderFallback(
      opts,
      samples,
      sampleRate,
      clipDurationSec,
      dims.width,
      dims.height,
      resolvedFps,
      jobConfig
    );
  }
}
