import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Cpu,
  Download,
  Eye,
  Film,
  Loader2,
  Pause,
  Play,
  Volume2,
  X,
} from 'lucide-react';
import { ASPECT_RATIOS, VISUALIZER_TEMPLATES } from '../constants/presets';
import type {
  ExportAudioQuality,
  ExportFps,
  ExportResolutionId,
  LyricCue,
  VisualizerConfig,
} from '../types';
import { resolveActivePalette } from '../utils/albumArtPalette';
import { resolveAudioTrimRange } from '../utils/audioTrim';
import { createBeatDetectorState, stepBeatDetector } from '../utils/beatDetector';
import {
  advanceFastPreviewTime,
  FAST_PREVIEW_SPEC,
  getFastPreviewDimensions,
} from '../utils/exportPreview';
import { EXPORT_RESOLUTIONS, getResolutionDimensions } from '../utils/exportResolution';
import {
  createExportCanvasSurface,
  detectClientGpuStatus,
  encodeSurfaceToJpegBlob,
} from '../utils/gpuAcceleration';
import {
  buildMp4DownloadFilename,
  EXPORT_FPS_OPTIONS,
  formatExportFileSize,
  HEVC_EXPORT_SPEC,
  type ExportCapabilities,
} from '../utils/hevcExport';
import { formatTimecode } from '../utils/lyrics';
import {
  computeSpectrumFrameFromPcm,
  renderFilteredPcmForExport,
} from '../utils/offlineAudioSpectrum';
import { renderLyricsOverlay, renderVisualizerFrame } from '../utils/visualizerRenderer';

interface ExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  duration: number;
  config: VisualizerConfig;
  cues: LyricCue[];
  audioBlob: Blob | null;
  audioFileName: string;
  backgroundImage: HTMLImageElement | null;
  onChangeResolution: (resolution: ExportResolutionId) => void;
  onChangeFps: (fps: ExportFps) => void;
  onChangeAudioQuality: (quality: ExportAudioQuality) => void;
  onChangeGpuAcceleration: (enabled: boolean) => void;
  onPausePlayback: () => void;
}

export function ExportModal({
  isOpen,
  onClose,
  duration,
  config,
  cues,
  audioBlob,
  audioFileName,
  backgroundImage,
  onChangeResolution,
  onChangeFps,
  onChangeAudioQuality,
  onChangeGpuAcceleration,
  onPausePlayback,
}: ExportModalProps) {
  const [rangeMode, setRangeMode] = useState<'full' | 'custom'>('full');
  const [startSec, setStartSec] = useState(0);
  const [endSec, setEndSec] = useState(Math.min(15, duration || 15));
  const [status, setStatus] = useState<'idle' | 'rendering' | 'encoding' | 'done' | 'error'>('idle');
  const [progress, setProgress] = useState(0);
  const [frameProgress, setFrameProgress] = useState<{ current: number; total: number }>({
    current: 0,
    total: 0,
  });
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [exportedBytes, setExportedBytes] = useState<number>(0);
  const [exportedSummary, setExportedSummary] = useState<{
    fps: number;
    encoder: string;
    gpuUsed: boolean;
    audioMode: string;
  } | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showFastPreview, setShowFastPreview] = useState<boolean>(false);
  const [isPreviewPlaying, setIsPreviewPlaying] = useState<boolean>(true);
  const [isPreviewPreparing, setIsPreviewPreparing] = useState<boolean>(false);
  const [previewTimeSec, setPreviewTimeSec] = useState<number>(0);
  const [previewProgress, setPreviewProgress] = useState<number>(0);
  const [capabilities, setCapabilities] = useState<ExportCapabilities | null>(null);
  const [clientGpu] = useState(() => detectClientGpuStatus());

  const abortControllerRef = useRef<AbortController | null>(null);
  const cancelledRef = useRef<boolean>(false);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const filteredPcmCacheRef = useRef<{
    blob: Blob;
    effectsKey: string;
    samples: Float32Array;
    sampleRate: number;
  } | null>(null);

  const resolvedTrim = resolveAudioTrimRange(config.audioTrim, duration);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    fetch('/api/export/capabilities')
      .then((r) => (r.ok ? (r.json() as Promise<ExportCapabilities>) : null))
      .then((caps) => {
        if (active && caps) setCapabilities(caps);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) {
      cancelledRef.current = false;
      setStartSec(resolvedTrim.startSec);
      setEndSec(resolvedTrim.endSec);
      setStatus('idle');
      setProgress(0);
      setFrameProgress({ current: 0, total: 0 });
      setExportedBytes(0);
      setExportedSummary(null);
      setErrorMessage(null);
      setShowFastPreview(false);
      setIsPreviewPlaying(true);
      setPreviewTimeSec(resolvedTrim.startSec);
      setPreviewProgress(0);
      setDownloadUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
    } else {
      cancelledRef.current = true;
      abortControllerRef.current?.abort();
    }
    return () => {
      abortControllerRef.current?.abort();
    };
  }, [isOpen, duration, resolvedTrim.startSec, resolvedTrim.endSec]);

  useEffect(() => {
    return () => {
      if (downloadUrl) {
        URL.revokeObjectURL(downloadUrl);
      }
    };
  }, [downloadUrl]);

  const {
    aspectRatio,
    exportResolution,
    exportFps,
    exportAudioQuality,
    exportGpuAcceleration,
    trackTitle,
  } = config;
  const ratioMeta = ASPECT_RATIOS.find((r) => r.id === aspectRatio) ?? ASPECT_RATIOS[0];
  const templateMeta =
    VISUALIZER_TEMPLATES.find((t) => t.id === config.template) ?? VISUALIZER_TEMPLATES[0];
  const dimensions = getResolutionDimensions(aspectRatio, exportResolution);
  const fastPreviewDims = getFastPreviewDimensions(aspectRatio);
  const minBound = resolvedTrim.startSec;
  const maxBound = resolvedTrim.endSec;
  const clipStart =
    rangeMode === 'full'
      ? minBound
      : Math.max(minBound, Math.min(startSec, Math.max(minBound, maxBound - 1)));
  const clipEnd =
    rangeMode === 'full'
      ? maxBound
      : Math.max(Math.min(maxBound, clipStart + 1), Math.min(endSec, maxBound));
  const clipDuration = Math.max(1, clipEnd - clipStart);
  const isBusy = status === 'rendering' || status === 'encoding';
  const downloadFilename = buildMp4DownloadFilename(trackTitle);

  const isPreviewPlayingRef = useRef(isPreviewPlaying);
  isPreviewPlayingRef.current = isPreviewPlaying;

  useEffect(() => {
    if (!isOpen || !showFastPreview || isBusy || !audioBlob) {
      return;
    }

    let disposed = false;
    let rafId = 0;

    const startFastPreview = async () => {
      const effectsKey = JSON.stringify(config.audioEffects);
      let cached = filteredPcmCacheRef.current;

      if (!cached || cached.blob !== audioBlob || cached.effectsKey !== effectsKey) {
        setIsPreviewPreparing(true);
        try {
          const rendered = await renderFilteredPcmForExport(audioBlob, config.audioEffects);
          if (disposed) return;
          cached = {
            blob: audioBlob,
            effectsKey,
            samples: rendered.samples,
            sampleRate: rendered.sampleRate,
          };
          filteredPcmCacheRef.current = cached;
        } catch {
          if (!disposed) setIsPreviewPreparing(false);
          return;
        }
      }

      if (disposed || !cached) return;
      setIsPreviewPreparing(false);

      const previewCanvas = previewCanvasRef.current;
      if (!previewCanvas) return;
      const ctx = previewCanvas.getContext('2d');
      if (!ctx) return;

      const palette = resolveActivePalette(config);
      const fps = FAST_PREVIEW_SPEC.fps;
      const frameIntervalMs = 1000 / fps;
      const freqBuffer = new Uint8Array(512);
      const timeBuffer = new Uint8Array(512);
      let beatState = createBeatDetectorState();
      let peakCaps = new Float32Array(64);
      let prevMagnitudes: Float32Array | null = null;

      const warmUpUpToStart = () => {
        beatState = createBeatDetectorState();
        peakCaps = new Float32Array(64);
        prevMagnitudes = null;
        if (clipStart <= 0.05) return;
        const warmStart = Math.max(0, clipStart - 1.5);
        const warmFrames = Math.round((clipStart - warmStart) * fps);
        for (let w = 0; w < warmFrames; w++) {
          const tSec = warmStart + w / fps;
          prevMagnitudes = computeSpectrumFrameFromPcm(
            cached!.samples,
            cached!.sampleRate,
            tSec,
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
      };

      const drawPreviewFrame = (tSec: number, progressRatio: number) => {
        prevMagnitudes = computeSpectrumFrameFromPcm(
          cached!.samples,
          cached!.sampleRate,
          tSec,
          prevMagnitudes,
          freqBuffer,
          timeBuffer
        );
        const metrics = stepBeatDetector(
          beatState,
          freqBuffer,
          tSec * 1000,
          config.beatSensitivity,
          config.motionSmoothing,
          config.bpmOverride,
          config.beatPhaseOffsetMs,
          tSec * 1000
        );

        renderVisualizerFrame({
          ctx,
          width: fastPreviewDims.width,
          height: fastPreviewDims.height,
          currentTime: tSec,
          duration,
          isPlaying: true,
          frequencyData: freqBuffer,
          timeDomainData: timeBuffer,
          metrics,
          config,
          palette,
          peakCaps,
          sampleRate: cached!.sampleRate,
          backgroundImage,
        });

        renderLyricsOverlay(
          ctx,
          fastPreviewDims.width,
          fastPreviewDims.height,
          tSec,
          cues,
          metrics,
          config,
          palette
        );

        setPreviewTimeSec(tSec);
        setPreviewProgress(progressRatio);
      };

      warmUpUpToStart();
      drawPreviewFrame(clipStart, 0);

      let prevTickMs = performance.now();
      let lastDrawMs = prevTickMs;
      let elapsedSec = 0;
      let lastLoopIdx = 0;
      const span = Math.max(0.1, clipEnd - clipStart);

      const tick = (nowMs: number) => {
        if (disposed) return;
        const deltaSec = Math.min(0.1, Math.max(0, (nowMs - prevTickMs) / 1000));
        prevTickMs = nowMs;

        if (isPreviewPlayingRef.current) {
          elapsedSec += deltaSec;
          if (nowMs - lastDrawMs >= frameIntervalMs) {
            lastDrawMs = nowMs;
            const loopIdx = Math.floor(elapsedSec / span);
            if (loopIdx !== lastLoopIdx) {
              lastLoopIdx = loopIdx;
              warmUpUpToStart();
            }
            const next = advanceFastPreviewTime({ elapsedSec, clipStart, clipEnd });
            drawPreviewFrame(next.currentTimeSec, next.progressRatio);
          }
        }
        rafId = requestAnimationFrame(tick);
      };

      rafId = requestAnimationFrame(tick);
    };

    void startFastPreview();

    return () => {
      disposed = true;
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [
    isOpen,
    showFastPreview,
    isBusy,
    audioBlob,
    clipStart,
    clipEnd,
    duration,
    config,
    cues,
    backgroundImage,
    fastPreviewDims.width,
    fastPreviewDims.height,
  ]);

  if (!isOpen) return null;

  const cancelActiveExport = () => {
    cancelledRef.current = true;
    abortControllerRef.current?.abort();
  };

  const handleStartExport = async () => {
    if (!audioBlob) {
      setStatus('error');
      setErrorMessage('Audio track is not loaded yet.');
      return;
    }

    onPausePlayback();
    cancelledRef.current = false;
    setStatus('rendering');
    setProgress(0);
    setExportedBytes(0);
    setExportedSummary(null);
    setErrorMessage(null);
    setDownloadUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });

    try {
      const fps = exportFps;
      const totalFrames = Math.max(1, Math.round(clipDuration * fps));
      setFrameProgress({ current: 0, total: totalFrames });

      // 1. Decode and apply user's High-Pass / Low-Pass / Gain Audio Effects offline for visualizer analysis
      const { samples, sampleRate } = await renderFilteredPcmForExport(
        audioBlob,
        config.audioEffects
      );
      if (cancelledRef.current) return;

      // 2. Render deterministic visualizer + lyrics frames using GPU-backed double-buffered surfaces
      const surfaceA = createExportCanvasSurface(
        dimensions.width,
        dimensions.height,
        exportGpuAcceleration
      );
      const surfaceB = exportGpuAcceleration
        ? createExportCanvasSurface(dimensions.width, dimensions.height, true)
        : null;
      const surfaces = surfaceB ? [surfaceA, surfaceB] : [surfaceA];

      const palette = resolveActivePalette(config);
      const beatState = createBeatDetectorState();
      const peakCaps = new Float32Array(64);
      const freqBuffer = new Uint8Array(512);
      const timeBuffer = new Uint8Array(512);
      let prevMagnitudes: Float32Array | null = null;
      const jpegFrames: Blob[] = new Array<Blob>(totalFrames);

      // Warm up beat detector up to clipStart when exporting a custom mid-track window
      const warmUpStart = Math.max(0, clipStart - 2.0);
      if (clipStart > 0.05) {
        const warmFrames = Math.round((clipStart - warmUpStart) * fps);
        for (let w = 0; w < warmFrames; w++) {
          const tSec = warmUpStart + w / fps;
          prevMagnitudes = computeSpectrumFrameFromPcm(
            samples,
            sampleRate,
            tSec,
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

      // Pipeline up to 2 async JPEG encodes across double-buffered GPU OffscreenCanvases
      let pendingEncode: Promise<void> | null = null;

      for (let frameIdx = 0; frameIdx < totalFrames; frameIdx++) {
        if (cancelledRef.current) return;

        const tSec = clipStart + frameIdx / fps;
        const tMs = tSec * 1000;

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
          tMs,
          config.beatSensitivity,
          config.motionSmoothing,
          config.bpmOverride,
          config.beatPhaseOffsetMs,
          tMs
        );

        const activeSurface = surfaces[frameIdx % surfaces.length];

        renderVisualizerFrame({
          ctx: activeSurface.ctx,
          width: dimensions.width,
          height: dimensions.height,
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
          backgroundImage,
        });

        renderLyricsOverlay(
          activeSurface.ctx,
          dimensions.width,
          dimensions.height,
          tSec,
          cues,
          metrics,
          config,
          palette
        );

        if (pendingEncode) {
          await pendingEncode;
        }

        const targetIdx = frameIdx;
        pendingEncode = encodeSurfaceToJpegBlob(activeSurface.surface, 0.92).then((blob) => {
          jpegFrames[targetIdx] = blob;
        });

        if (frameIdx % (fps === 60 ? 8 : 4) === 0 || frameIdx === totalFrames - 1) {
          const doneCount = frameIdx + 1;
          setFrameProgress({ current: doneCount, total: totalFrames });
          setProgress(Math.round((doneCount / totalFrames) * 100));
          await new Promise((r) => window.setTimeout(r, 0));
        }
      }

      if (pendingEncode) {
        await pendingEncode;
      }

      if (cancelledRef.current) return;

      // 3. Transcode concatenated MJPEG frames + pristine original audio window into .mp4 H.265 (HEVC)
      setStatus('encoding');
      const controller = new AbortController();
      abortControllerRef.current = controller;

      const mjpegStreamBlob = new Blob(jpegFrames, { type: 'application/octet-stream' });
      const formData = new FormData();
      formData.append('frames', mjpegStreamBlob, 'frames.mjpeg');
      formData.append('audio', audioBlob, audioFileName || 'audio.wav');
      formData.append('width', String(dimensions.width));
      formData.append('height', String(dimensions.height));
      formData.append('fps', String(fps));
      formData.append('audioQuality', exportAudioQuality);
      formData.append('gpuAcceleration', exportGpuAcceleration ? 'true' : 'false');
      formData.append('clipStart', String(clipStart));
      formData.append('clipDuration', String(clipDuration));
      formData.append('filename', trackTitle || 'trgvc-clip');

      const response = await fetch('/api/export/mp4', {
        method: 'POST',
        body: formData,
        signal: controller.signal,
      });

      if (!response.ok) {
        let message = `MP4 H.265 export failed (${response.status}).`;
        try {
          const payload = (await response.json()) as { error?: string };
          if (payload.error) message = payload.error;
        } catch {
          // Keep status fallback message
        }
        throw new Error(message);
      }

      const encoderUsed = response.headers.get('X-Video-Encoder') ?? 'libx265';
      const gpuUsed = response.headers.get('X-Gpu-Accelerated') === 'true';
      const audioMode = response.headers.get('X-Audio-Mode') ?? exportAudioQuality;
      const exportedFps = Number(response.headers.get('X-Export-Fps')) || fps;

      const mp4Blob = await response.blob();
      if (cancelledRef.current) return;

      const typedMp4Blob =
        mp4Blob.type === HEVC_EXPORT_SPEC.containerMimeType
          ? mp4Blob
          : new Blob([mp4Blob], { type: HEVC_EXPORT_SPEC.containerMimeType });

      const url = URL.createObjectURL(typedMp4Blob);
      setExportedBytes(typedMp4Blob.size);
      setExportedSummary({
        fps: exportedFps,
        encoder: encoderUsed,
        gpuUsed,
        audioMode,
      });
      setDownloadUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return url;
      });
      setStatus('done');
    } catch (err) {
      if (cancelledRef.current || (err instanceof DOMException && err.name === 'AbortError')) {
        return;
      }
      setStatus('error');
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to export clip as .mp4 H.265 (HEVC).'
      );
    } finally {
      abortControllerRef.current = null;
    }
  };

  const audioModeText =
    exportAudioQuality === 'original' ? 'Original Audio (Lossless)' : 'AAC 320 kbps';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
      className="fixed inset-0 z-50 bg-[#020408]/85 backdrop-blur-md flex items-center justify-center p-4"
    >
      <div className="w-full max-w-lg max-h-[90vh] flex flex-col rounded-xl bg-[#10131b] border border-[rgba(234,241,255,0.14)] shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[rgba(234,241,255,0.11)] bg-[#0b0d13] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <Film className="w-4 h-4 text-[#00d8ff]" aria-hidden="true" />
            <h2 id="export-modal-title" className="text-sm font-semibold text-[#f5f5f8]">
              Export Visualizer Clip
            </h2>
          </div>
          <button
            type="button"
            onClick={() => {
              cancelActiveExport();
              onClose();
            }}
            aria-label="Close export modal"
            className="p-1 text-[#a0a5b4] hover:text-[#f5f5f8] rounded-md hover:bg-white/8 transition-colors"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto studio-scroll">
          {/* Resolution */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-3 text-xs text-[#a0a5b4]">
              <span className="font-medium text-[#f5f5f8] whitespace-nowrap">Export Resolution</span>
              <span
                data-testid="export-modal-resolution"
                className="font-mono tabular-nums text-[#f5f5f8] text-right whitespace-nowrap"
              >
                {dimensions.width} × {dimensions.height} ({ratioMeta.label}) · {exportFps} fps · {HEVC_EXPORT_SPEC.displayLabel}
              </span>
            </div>
            <div className="grid grid-cols-4 gap-1.5 bg-[#07090e] p-1 rounded-lg border border-[rgba(234,241,255,0.11)]">
              {EXPORT_RESOLUTIONS.map((res) => {
                const active = exportResolution === res.id;
                const tierDims = getResolutionDimensions(aspectRatio, res.id);
                return (
                  <button
                    key={res.id}
                    type="button"
                    disabled={isBusy}
                    data-testid={`export-res-${res.id}`}
                    title={`${res.label} (${res.qualityTag}) · ${tierDims.width} × ${tierDims.height}`}
                    aria-pressed={active}
                    onClick={() => onChangeResolution(res.id)}
                    className={`py-1.5 px-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-[#181e2c] text-[#f5f5f8] border border-[#00d8ff]/40'
                        : 'text-[#a0a5b4] hover:text-[#f5f5f8] border border-transparent'
                    }`}
                  >
                    {res.label}
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] font-mono tabular-nums text-[#a0a5b4]">
              {dimensions.label} ({dimensions.qualityTag}) · {dimensions.totalPixels.toLocaleString()} px ({dimensions.megapixelsLabel}) · {audioModeText}
            </p>
          </div>

          {/* Frame Rate (30 / 60 FPS) & Audio Quality */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-[#f5f5f8]">Frame Rate</span>
              <div className="grid grid-cols-2 gap-1 bg-[#07090e] p-1 rounded-lg border border-[rgba(234,241,255,0.11)]">
                {EXPORT_FPS_OPTIONS.map((fpsOption) => {
                  const active = exportFps === fpsOption;
                  return (
                    <button
                      key={fpsOption}
                      type="button"
                      disabled={isBusy}
                      data-testid={`export-fps-${fpsOption}`}
                      aria-pressed={active}
                      onClick={() => onChangeFps(fpsOption)}
                      className={`py-1.5 px-2 rounded-md text-xs font-mono tabular-nums font-medium transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-[#181e2c] text-[#f5f5f8] border border-[#00d8ff]/40'
                          : 'text-[#a0a5b4] hover:text-[#f5f5f8] border border-transparent'
                      }`}
                    >
                      {fpsOption} FPS
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#f5f5f8]">
                <Volume2 className="w-3.5 h-3.5 text-[#00d8ff]" aria-hidden="true" />
                <span>Audio Quality</span>
              </span>
              <div className="grid grid-cols-2 gap-1 bg-[#07090e] p-1 rounded-lg border border-[rgba(234,241,255,0.11)]">
                {(
                  [
                    {
                      id: 'original',
                      label: 'Original',
                      title: 'Preserve original audio quality (direct stream copy or bit-exact lossless ALAC)',
                    },
                    {
                      id: 'aac-320',
                      label: 'AAC 320k',
                      title: 'High-bitrate AAC 320 kbps for maximum social/mobile compatibility',
                    },
                  ] as const
                ).map((opt) => {
                  const active = exportAudioQuality === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={isBusy}
                      data-testid={`export-audio-${opt.id}`}
                      title={opt.title}
                      aria-pressed={active}
                      onClick={() => onChangeAudioQuality(opt.id)}
                      className={`py-1.5 px-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-[#181e2c] text-[#f5f5f8] border border-[#00d8ff]/40'
                          : 'text-[#a0a5b4] hover:text-[#f5f5f8] border border-transparent'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* GPU Acceleration */}
          <div className="p-2.5 rounded-lg bg-[#07090e] border border-[rgba(234,241,255,0.11)] space-y-1.5">
            <div className="flex items-center justify-between gap-3">
              <label
                htmlFor="export-gpu-switch"
                className="inline-flex items-center gap-2 text-xs font-medium text-[#f5f5f8] cursor-pointer select-none"
              >
                <Cpu
                  className={`w-3.5 h-3.5 shrink-0 ${
                    exportGpuAcceleration ? 'text-[#00d8ff]' : 'text-[#a0a5b4]'
                  }`}
                  aria-hidden="true"
                />
                <span>GPU Acceleration</span>
              </label>

              <button
                id="export-gpu-switch"
                type="button"
                role="switch"
                aria-checked={exportGpuAcceleration}
                data-testid="export-gpu-toggle"
                disabled={isBusy}
                onClick={() => onChangeGpuAcceleration(!exportGpuAcceleration)}
                className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00d8ff] disabled:opacity-40 ${
                  exportGpuAcceleration
                    ? 'bg-[#00d8ff]/25 border-[#00d8ff]'
                    : 'bg-[#141821] border-[rgba(234,241,255,0.18)]'
                }`}
              >
                <span
                  className={`inline-block h-3.5 w-3.5 rounded-full transition-transform ${
                    exportGpuAcceleration
                      ? 'translate-x-4 bg-[#00d8ff]'
                      : 'translate-x-0.5 bg-[#a0a5b4]'
                  }`}
                />
              </button>
            </div>
            <p
              data-testid="export-gpu-status"
              className="text-[11px] text-[#a0a5b4] leading-snug"
            >
              {exportGpuAcceleration
                ? `${
                    clientGpu.hasOffscreenCanvas ? 'GPU OffscreenCanvas' : 'GPU 2D Canvas'
                  } · Encoder: ${
                    capabilities
                      ? capabilities.label
                      : 'Detecting hardware encoder...'
                  }`
                : 'CPU rendering & multi-core libx265 software encoding.'}
            </p>
          </div>

          <div className="space-y-2">
            <span className="block text-xs font-medium text-[#f5f5f8]">Clip Range</span>
            <div className="grid grid-cols-2 gap-1.5 bg-[#07090e] p-1 rounded-lg border border-[rgba(234,241,255,0.11)]">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => setRangeMode('full')}
                className={`py-1.5 text-xs font-medium rounded-md transition-colors ${
                  rangeMode === 'full'
                    ? 'bg-[#181e2c] text-[#f5f5f8] border border-[#00d8ff]/40'
                    : 'text-[#a0a5b4] border border-transparent'
                }`}
              >
                {resolvedTrim.isTrimmed
                  ? `Trimmed Range (${formatTimecode(resolvedTrim.trimmedDuration)})`
                  : `Full Track (${formatTimecode(duration)})`}
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => setRangeMode('custom')}
                className={`py-1.5 text-xs font-medium rounded-md transition-colors ${
                  rangeMode === 'custom'
                    ? 'bg-[#181e2c] text-[#f5f5f8] border border-[#00d8ff]/40'
                    : 'text-[#a0a5b4] border border-transparent'
                }`}
              >
                Custom Window
              </button>
            </div>
          </div>

          {rangeMode === 'custom' && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="export-start" className="block text-[11px] text-[#a0a5b4] mb-1">
                  Start (sec)
                </label>
                <input
                  id="export-start"
                  type="number"
                  min={minBound}
                  max={Math.max(minBound, maxBound - 1)}
                  step={0.5}
                  disabled={isBusy}
                  value={startSec}
                  onChange={(e) => setStartSec(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-[#07090e] border border-[rgba(234,241,255,0.12)] rounded-md text-[#f5f5f8] focus:outline-none focus:border-[#00d8ff]"
                />
              </div>
              <div>
                <label htmlFor="export-end" className="block text-[11px] text-[#a0a5b4] mb-1">
                  End (sec)
                </label>
                <input
                  id="export-end"
                  type="number"
                  min={Math.min(maxBound, minBound + 1)}
                  max={maxBound}
                  step={0.5}
                  disabled={isBusy}
                  value={endSec}
                  onChange={(e) => setEndSec(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-[#07090e] border border-[rgba(234,241,255,0.12)] rounded-md text-[#f5f5f8] focus:outline-none focus:border-[#00d8ff]"
                />
              </div>
            </div>
          )}

          {/* Fast Render Preview Toggle & Low-Res Proxy Canvas */}
          <div className="space-y-2.5 pt-1 border-t border-[rgba(234,241,255,0.09)]">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <span className="block text-xs font-medium text-[#f5f5f8]">
                  Fast Render Preview
                </span>
                <span className="block text-[11px] text-[#a0a5b4] truncate">
                  Low-res ({fastPreviewDims.width}×{fastPreviewDims.height}) · {templateMeta.name} ·{' '}
                  {formatTimecode(clipStart)}–{formatTimecode(clipEnd)}
                </span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={showFastPreview}
                aria-label="Toggle fast render preview"
                data-testid="export-preview-toggle"
                disabled={isBusy || !audioBlob}
                onClick={() => {
                  onPausePlayback();
                  setIsPreviewPlaying(true);
                  setShowFastPreview((prev) => !prev);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[5px] text-xs font-medium border transition-colors whitespace-nowrap shrink-0 disabled:opacity-40 disabled:pointer-events-none focus-visible:outline-2 focus-visible:outline-[#00d8ff] ${
                  showFastPreview
                    ? 'bg-[#00d8ff]/15 border-[#00d8ff] text-[#00d8ff]'
                    : 'bg-[#07090e] border-[rgba(234,241,255,0.12)] text-[#a0a5b4] hover:text-[#f5f5f8]'
                }`}
              >
                <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{showFastPreview ? 'Hide Preview' : 'Show Preview'}</span>
              </button>
            </div>

            {showFastPreview && (
              <div
                data-testid="export-preview-panel"
                className="rounded-lg bg-[#07090e] border border-[rgba(234,241,255,0.12)] p-2.5 space-y-2"
              >
                <div className="flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-[#a0a5b4]">
                  <span className="truncate text-[#f5f5f8]">
                    {templateMeta.name} · {fastPreviewDims.width}×{fastPreviewDims.height} ·{' '}
                    {FAST_PREVIEW_SPEC.fps} fps
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    <span>
                      {formatTimecode(previewTimeSec)} / {formatTimecode(clipEnd)}
                    </span>
                    <button
                      type="button"
                      data-testid="export-preview-play-toggle"
                      aria-label={isPreviewPlaying ? 'Pause fast preview' : 'Play fast preview'}
                      onClick={() => setIsPreviewPlaying((v) => !v)}
                      className="p-1 rounded bg-[#141821] hover:bg-[#1b2130] text-[#f5f5f8] border border-[rgba(234,241,255,0.12)] transition-colors"
                    >
                      {isPreviewPlaying ? (
                        <Pause className="w-3 h-3" aria-hidden="true" />
                      ) : (
                        <Play className="w-3 h-3" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>

                <div className="relative flex items-center justify-center rounded bg-[#040508] border border-[rgba(234,241,255,0.08)] overflow-hidden min-h-[120px]">
                  <canvas
                    ref={previewCanvasRef}
                    data-testid="export-fast-preview-canvas"
                    width={fastPreviewDims.width}
                    height={fastPreviewDims.height}
                    className="block max-h-48 w-auto max-w-full"
                    style={{
                      aspectRatio: `${fastPreviewDims.width} / ${fastPreviewDims.height}`,
                    }}
                  />
                  {isPreviewPreparing && (
                    <div className="absolute inset-0 flex items-center justify-center bg-[#07090e]/80 text-xs text-[#a0a5b4] gap-2">
                      <Loader2 className="w-3.5 h-3.5 text-[#00d8ff] animate-spin" aria-hidden="true" />
                      <span>Preparing fast render...</span>
                    </div>
                  )}
                </div>

                <div className="h-1 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full bg-[#00d8ff] transition-[width] duration-75"
                    style={{ width: `${Math.round(previewProgress * 100)}%` }}
                  />
                </div>
              </div>
            )}
          </div>

          {status === 'rendering' && (
            <div className="space-y-2 pt-1" data-testid="rendering-status">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#a0a5b4]">
                  Rendering {exportFps} fps frames ({frameProgress.current} / {frameProgress.total})...
                </span>
                <span className="font-mono tabular-nums text-[#00d8ff]">
                  {Math.round(progress)}%
                </span>
              </div>
              <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-[#00d8ff] transition-all duration-150"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          )}

          {status === 'encoding' && (
            <div className="space-y-2 pt-1" data-testid="encoding-status">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 text-[#f5f5f8]">
                  <Loader2 className="w-3.5 h-3.5 text-[#00d8ff] animate-spin" aria-hidden="true" />
                  Encoding .mp4 (H.265 / HEVC · {exportFps} fps)...
                </span>
                <span className="font-mono tabular-nums text-[#00d8ff]">HEVC</span>
              </div>
              <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                <div className="h-full w-full bg-gradient-to-r from-[#00d8ff] via-[#e273ee] to-[#00d8ff] animate-pulse" />
              </div>
            </div>
          )}

          {status === 'error' && errorMessage && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-200 flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0" aria-hidden="true" />
              <span>{errorMessage}</span>
            </div>
          )}

          {status === 'done' && downloadUrl && (
            <div
              data-testid="export-done-banner"
              className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-200 flex items-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
              <span>
                Encoded .mp4 H.265 ({exportedSummary?.fps ?? exportFps} fps · {exportedSummary?.encoder ?? 'hevc'}
                {exportedSummary?.gpuUsed ? ' GPU' : ''} ·{' '}
                {exportedSummary?.audioMode === 'stream-copy'
                  ? 'Original Copy Audio'
                  : exportedSummary?.audioMode === 'lossless-alac'
                    ? 'Lossless ALAC Audio'
                    : 'AAC 320k'}{' '}
                · {clipDuration.toFixed(1)}s · {formatExportFileSize(exportedBytes)}). Ready to download.
              </span>
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-[rgba(234,241,255,0.11)] bg-[#0b0d13] flex items-center justify-end gap-2">
          {isBusy ? (
            <button
              type="button"
              onClick={() => {
                cancelActiveExport();
                setStatus('idle');
              }}
              className="px-4 py-2 text-xs font-medium text-[#a0a5b4] hover:text-[#f5f5f8] transition-colors"
            >
              Cancel Export
            </button>
          ) : status === 'done' && downloadUrl ? (
            <>
              <button
                type="button"
                onClick={handleStartExport}
                className="px-3.5 py-2 text-xs font-medium text-[#a0a5b4] hover:text-[#f5f5f8] transition-colors"
              >
                Re-Render
              </button>
              <a
                href={downloadUrl}
                download={downloadFilename}
                data-testid="download-export-link"
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-bold text-[#07141d] bg-[#00d8ff] hover:bg-[#82e5ff] rounded-[5px] transition-colors"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Download .MP4 (H.265)</span>
              </a>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-2 text-xs font-medium text-[#a0a5b4] hover:text-[#f5f5f8] transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleStartExport}
                data-testid="start-export-btn"
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-bold text-[#07141d] bg-[#00d8ff] hover:bg-[#82e5ff] rounded-[5px] transition-colors"
              >
                <Film className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Export {exportFps} FPS .MP4 ({clipDuration.toFixed(0)}s)</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
