import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Cpu,
  Download,
  Eye,
  Film,
  Headphones,
  Loader2,
  Pause,
  Play,
  Sliders,
  Video,
  Volume2,
  X,
} from 'lucide-react';
import { ASPECT_RATIOS, VISUALIZER_TEMPLATES } from '../constants/presets';
import type {
  ExportAudioFormatId,
  ExportAudioQuality,
  ExportFps,
  ExportResolutionId,
  ExportStreamMode,
  ExportVideoFormatId,
  LyricCue,
  VisualizerConfig,
} from '../types';
import { resolveActivePalette } from '../utils/albumArtPalette';
import {
  hasActiveAudioMasterProcessing,
  summarizeAudioMaster,
} from '../utils/audioMaster';
import { resolveAudioTrimRange } from '../utils/audioTrim';
import { createBeatDetectorState, stepBeatDetector } from '../utils/beatDetector';
import {
  advanceFastPreviewTime,
  FAST_PREVIEW_SPEC,
  getFastPreviewDimensions,
} from '../utils/exportPreview';
import {
  computeLiveExportProgress,
  estimateExportTiming,
  formatElapsedClock,
  formatEtaDuration,
  formatMinutesHoursDuration,
} from '../utils/exportEta';
import {
  buildMediaExportFilename,
  EXPORT_AUDIO_FORMATS,
  EXPORT_VIDEO_FORMATS,
  getAudioFormatSpec,
  getVideoFormatSpec,
} from '../utils/exportFormats';
import {
  EXPORT_RESOLUTIONS,
  formatBitrateMbps,
  getResolutionDimensions,
} from '../utils/exportResolution';
import {
  createBackgroundExportKeepalive,
  formatBackgroundExportTitle,
} from '../utils/backgroundExportKeepalive';
import {
  createExportCanvasSurface,
  createWebCodecsFramePipeline,
  detectClientGpuStatus,
  encodeSurfaceToJpegBlob,
  getExportMjpegQuality,
  getRecommendedGpuWorkerCount,
  planParallelGpuExportSegments,
  probeClientWebCodecsEncoder,
  selectExportGpuPipelineMode,
  yieldToEventLoop,
  type ExportGpuPipelinePreference,
  type WebCodecsProbeResult,
} from '../utils/gpuAcceleration';
import {
  EXPORT_FPS_OPTIONS,
  EXPORT_MAX_UPLOAD_GB,
  formatExportFileSize,
  type ExportCapabilities,
} from '../utils/hevcExport';
import { formatTimecode } from '../utils/lyrics';
import {
  computeSpectrumFrameFromPcm,
  renderFilteredPcmForExport,
} from '../utils/offlineAudioSpectrum';
import {
  releaseVisualizerEffectBuffers,
  renderLyricsOverlay,
  renderVisualizerFrame,
} from '../utils/visualizerRenderer';
import type { ExportWorkerRequest, ExportWorkerResponse } from '../workers/exportRenderWorker';

interface ExportModalProps {
  isOpen: boolean;
  initialStreamMode?: ExportStreamMode;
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
  onExportingChange?: (isExporting: boolean) => void;
}

export function ExportModal({
  isOpen,
  initialStreamMode = 'both',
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
  onExportingChange,
}: ExportModalProps) {
  const [streamMode, setStreamMode] = useState<ExportStreamMode>(initialStreamMode);
  const [videoFormat, setVideoFormat] = useState<ExportVideoFormatId>('mp4-hevc');
  const [audioFormat, setAudioFormat] = useState<ExportAudioFormatId>('wav');
  const [rangeMode, setRangeMode] = useState<'full' | 'custom'>('full');
  const [startSec, setStartSec] = useState(0);
  const [endSec, setEndSec] = useState(Math.min(15, duration || 15));
  const [status, setStatus] = useState<'idle' | 'rendering' | 'encoding' | 'done' | 'error'>('idle');
  const [totalElapsedSec, setTotalElapsedSec] = useState(0);
  const [elapsedRenderSec, setElapsedRenderSec] = useState(0);
  const [elapsedEncodeSec, setElapsedEncodeSec] = useState(0);
  const [frameProgress, setFrameProgress] = useState<{ current: number; total: number }>({
    current: 0,
    total: 0,
  });
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [exportedBytes, setExportedBytes] = useState<number>(0);
  const [exportedSummary, setExportedSummary] = useState<{
    streamMode: ExportStreamMode;
    formatLabel: string;
    extension: string;
    fps?: number;
    codec?: string;
    encoder?: string;
    gpuUsed?: boolean;
    audioMode?: string;
    audioMastered?: boolean;
    bitrateMbps?: number;
  } | null>(null);
  const [activeEncodeCodec, setActiveEncodeCodec] = useState<'hevc' | 'h264'>('hevc');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showFastPreview, setShowFastPreview] = useState<boolean>(false);
  const [isPreviewPlaying, setIsPreviewPlaying] = useState<boolean>(true);
  const [isPreviewPreparing, setIsPreviewPreparing] = useState<boolean>(false);
  const [previewTimeSec, setPreviewTimeSec] = useState<number>(0);
  const [previewProgress, setPreviewProgress] = useState<number>(0);
  const [capabilities, setCapabilities] = useState<ExportCapabilities | null>(null);
  const [clientGpu] = useState(() => detectClientGpuStatus());
  const [webCodecsProbe, setWebCodecsProbe] = useState<WebCodecsProbeResult | null>(null);
  const [gpuPipelinePreference, setGpuPipelinePreference] =
    useState<ExportGpuPipelinePreference>('auto');
  const [activeWorkerCount, setActiveWorkerCount] = useState<number>(0);

  const abortControllerRef = useRef<AbortController | null>(null);
  const activeWorkersRef = useRef<Worker[]>([]);
  const cancelledRef = useRef<boolean>(false);
  const keepaliveRef = useRef<ReturnType<typeof createBackgroundExportKeepalive> | null>(null);
  const originalDocTitleRef = useRef<string>('');
  const exportStartMsRef = useRef<number>(0);
  const renderStartMsRef = useRef<number>(0);
  const encodeStartMsRef = useRef<number>(0);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const filteredPcmCacheRef = useRef<{
    blob: Blob;
    effectsKey: string;
    samples: Float32Array;
    sampleRate: number;
  } | null>(null);

  const terminateActiveWorkers = () => {
    for (const worker of activeWorkersRef.current) {
      try {
        worker.terminate();
      } catch {
        // Ignore termination errors
      }
    }
    activeWorkersRef.current = [];
    setActiveWorkerCount(0);
  };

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
      setStreamMode(initialStreamMode);
      setStartSec(resolvedTrim.startSec);
      setEndSec(resolvedTrim.endSec);
      setStatus('idle');
      exportStartMsRef.current = 0;
      renderStartMsRef.current = 0;
      encodeStartMsRef.current = 0;
      setTotalElapsedSec(0);
      setElapsedRenderSec(0);
      setElapsedEncodeSec(0);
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
      terminateActiveWorkers();
      abortControllerRef.current?.abort();
      keepaliveRef.current?.release();
    }
    return () => {
      terminateActiveWorkers();
      abortControllerRef.current?.abort();
      keepaliveRef.current?.release();
    };
  }, [isOpen, initialStreamMode, duration, resolvedTrim.startSec, resolvedTrim.endSec]);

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
  const activeVideoSpec = getVideoFormatSpec(videoFormat);
  const activeAudioSpec = getAudioFormatSpec(audioFormat);
  const isAudioOnly = streamMode === 'audio-only';
  const isVideoOnly = streamMode === 'video-only';
  const hasAudioMastering = !isVideoOnly && hasActiveAudioMasterProcessing(config.audioMaster);
  const plannedTotalFrames = isAudioOnly ? 0 : Math.max(1, Math.round(clipDuration * exportFps));
  const activeTotalFrames = frameProgress.total > 0 ? frameProgress.total : plannedTotalFrames;
  const recommendedWorkers = getRecommendedGpuWorkerCount();
  const maxUploadGb = capabilities?.maxUploadMb
    ? Math.round(capabilities.maxUploadMb / 1024)
    : EXPORT_MAX_UPLOAD_GB;
  const webCodecsCompatibleWithFormat =
    !isAudioOnly &&
    videoFormat !== 'webm-vp9' &&
    Boolean(webCodecsProbe) &&
    (videoFormat === 'mp4-hevc' || webCodecsProbe?.codec === 'h264');
  const resolvedPipelineMode = selectExportGpuPipelineMode({
    gpuAccelerated: exportGpuAcceleration && videoFormat !== 'webm-vp9',
    hasWebCodecs: webCodecsCompatibleWithFormat,
    serverBackend: videoFormat === 'webm-vp9' ? null : (capabilities?.activeBackend ?? null),
    preference: gpuPipelinePreference,
  });
  const useWebCodecsEstimate = resolvedPipelineMode === 'webcodecs-parallel';
  const exportEstimate = estimateExportTiming({
    totalFrames: activeTotalFrames,
    width: dimensions.width,
    height: dimensions.height,
    gpuAccelerated: exportGpuAcceleration,
    hasWebCodecs: useWebCodecsEstimate,
    hasServerGpu: Boolean(capabilities?.gpuAvailable),
    streamMode,
    videoFormat,
    audioFormat,
    clipDurationSec: clipDuration,
    hasAudioMastering,
  });
  const liveProgress = computeLiveExportProgress({
    status,
    currentFrame: frameProgress.current,
    totalFrames: activeTotalFrames,
    elapsedRenderSec,
    elapsedEncodeSec,
    estimate: exportEstimate,
  });
  const downloadFilename = isAudioOnly
    ? buildMediaExportFilename(
        trackTitle,
        activeAudioSpec.extension,
        hasAudioMastering ? 'master' : undefined
      )
    : buildMediaExportFilename(
        trackTitle,
        activeVideoSpec.extension,
        isVideoOnly ? 'video-only' : undefined
      );

  const targetBitrateLabel = `${formatBitrateMbps(dimensions.videoBitsPerSecond)} CBR`;

  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (isBusy) {
      if (!originalDocTitleRef.current) {
        originalDocTitleRef.current = document.title;
      }
      document.title = formatBackgroundExportTitle({
        baseTitle: originalDocTitleRef.current,
        isBusy: true,
        progressPct: liveProgress.progressPct,
        resolutionLabel: dimensions.label,
        isAudioOnly,
      });
    } else if (originalDocTitleRef.current) {
      document.title = originalDocTitleRef.current;
      originalDocTitleRef.current = '';
    }
    return () => {
      if (!isBusy && originalDocTitleRef.current) {
        document.title = originalDocTitleRef.current;
        originalDocTitleRef.current = '';
      }
    };
  }, [isBusy, liveProgress.progressPct, dimensions.label, isAudioOnly]);

  useEffect(() => {
    return () => {
      if (typeof document !== 'undefined' && originalDocTitleRef.current) {
        document.title = originalDocTitleRef.current;
        originalDocTitleRef.current = '';
      }
    };
  }, []);

  useEffect(() => {
    onExportingChange?.(isOpen && isBusy);
    return () => {
      onExportingChange?.(false);
    };
  }, [isOpen, isBusy, onExportingChange]);

  useEffect(() => {
    if (!isBusy) return;
    const intervalId = window.setInterval(() => {
      const now = performance.now();
      if (exportStartMsRef.current > 0) {
        setTotalElapsedSec(Math.max(0, (now - exportStartMsRef.current) / 1000));
      }
      if (status === 'rendering' && renderStartMsRef.current > 0) {
        setElapsedRenderSec(Math.max(0, (now - renderStartMsRef.current) / 1000));
      } else if (status === 'encoding' && encodeStartMsRef.current > 0) {
        setElapsedEncodeSec(Math.max(0, (now - encodeStartMsRef.current) / 1000));
      }
    }, 250);
    return () => {
      window.clearInterval(intervalId);
    };
  }, [isBusy, status]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isBusy) {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isBusy, onClose]);

  useEffect(() => {
    if (!isOpen || !exportGpuAcceleration || isAudioOnly || videoFormat === 'webm-vp9') {
      setWebCodecsProbe(null);
      return;
    }
    let active = true;
    void probeClientWebCodecsEncoder({
      width: dimensions.width,
      height: dimensions.height,
      fps: exportFps,
      preferHevc: videoFormat === 'mp4-hevc',
      isHardwareGpu: clientGpu.isHardwareGpu,
    })
      .then((res) => {
        if (active) setWebCodecsProbe(res);
      })
      .catch(() => {
        if (active) setWebCodecsProbe(null);
      });
    return () => {
      active = false;
    };
  }, [
    isOpen,
    isAudioOnly,
    videoFormat,
    exportGpuAcceleration,
    dimensions.width,
    dimensions.height,
    exportFps,
    clientGpu.isHardwareGpu,
  ]);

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
    terminateActiveWorkers();
    abortControllerRef.current?.abort();
    keepaliveRef.current?.release();
  };

  const handleStartExport = async () => {
    if (!audioBlob) {
      setStatus('error');
      setErrorMessage('Audio track is not loaded yet.');
      return;
    }

    onPausePlayback();
    cancelledRef.current = false;
    if (!keepaliveRef.current) {
      keepaliveRef.current = createBackgroundExportKeepalive();
    }
    // Keep GPU workers, WebCodecs, and server upload running at full speed when tab is hidden or minimized
    void keepaliveRef.current.acquire();

    exportStartMsRef.current = performance.now();
    renderStartMsRef.current = 0;
    encodeStartMsRef.current = 0;
    setTotalElapsedSec(0);
    setElapsedRenderSec(0);
    setElapsedEncodeSec(0);
    setExportedBytes(0);
    setExportedSummary(null);
    setErrorMessage(null);
    setDownloadUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });

    // Fast path: Audio Master Only export (/api/export/audio) skips all video frame rendering
    if (isAudioOnly) {
      setFrameProgress({ current: 0, total: 0 });
      encodeStartMsRef.current = performance.now();
      setStatus('encoding');
      const controller = new AbortController();
      abortControllerRef.current = controller;
      try {
        const formData = new FormData();
        formData.append('audio', audioBlob, audioFileName || 'audio.wav');
        formData.append('audioFormat', audioFormat);
        formData.append('clipStart', String(clipStart));
        formData.append('clipDuration', String(clipDuration));
        formData.append('filename', trackTitle || 'trgvc-master');
        formData.append('audioMaster', JSON.stringify(config.audioMaster));

        const response = await fetch('/api/export/audio', {
          method: 'POST',
          body: formData,
          signal: controller.signal,
        });

        if (!response.ok) {
          let message = `Audio export failed (${response.status}).`;
          try {
            const payload = (await response.json()) as { error?: string };
            if (payload.error) message = payload.error;
          } catch {
            // Keep status fallback message
          }
          throw new Error(message);
        }

        const audioMastered = response.headers.get('X-Audio-Mastered') === 'true';
        const outBlob = await response.blob();
        if (cancelledRef.current) return;

        const typedBlob =
          outBlob.type === activeAudioSpec.mimeType
            ? outBlob
            : new Blob([outBlob], { type: activeAudioSpec.mimeType });
        const url = URL.createObjectURL(typedBlob);
        setExportedBytes(typedBlob.size);
        setExportedSummary({
          streamMode: 'audio-only',
          formatLabel: activeAudioSpec.label,
          extension: activeAudioSpec.extension,
          audioMastered,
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
          err instanceof Error
            ? err.message
            : `Failed to export audio as .${activeAudioSpec.extension}.`
        );
      } finally {
        abortControllerRef.current = null;
        keepaliveRef.current?.release();
      }
      return;
    }

    setStatus('rendering');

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

      // Start frame render timer only after one-time offline audio prep completes
      renderStartMsRef.current = performance.now();

      const palette = resolveActivePalette(config);

      // Warm up beat detector helper (reused if WebCodecs fallback occurs)
      const createInitializedTracker = () => {
        const beatState = createBeatDetectorState();
        const peakCaps = new Float32Array(64);
        const freqBuffer = new Uint8Array(512);
        const timeBuffer = new Uint8Array(512);
        let prevMagnitudes: Float32Array | null = null;

        if (clipStart > 0.05) {
          const warmUpStart = Math.max(0, clipStart - 2.0);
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

        return { beatState, peakCaps, freqBuffer, timeBuffer, prevMagnitudes };
      };

      let uploadField:
        | { kind: 'bitstream'; blob: Blob; codec: 'hevc' | 'h264' }
        | { kind: 'frames'; blob: Blob }
        | null = null;

      // Helper to run parallel GPU Web Workers (both WebCodecs multi-session NVENC and parallel MJPEG for server NVENC)
      const runParallelGpuWorkers = async (
        workerMode: 'webcodecs' | 'mjpeg',
        probeForWorkers?: WebCodecsProbeResult
      ): Promise<
        | { kind: 'bitstream'; blob: Blob; codec: 'hevc' | 'h264' }
        | { kind: 'frames'; blob: Blob }
      > => {
        if (typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined') {
          throw new Error('Parallel GPU Web Workers are unavailable in this browser.');
        }

        const segments = planParallelGpuExportSegments(totalFrames, fps, recommendedWorkers);
        const progressBySegment = new Array<number>(segments.length).fill(0);
        const buffersBySegment = new Array<ArrayBuffer | null>(segments.length).fill(null);
        let resolvedCodec: 'hevc' | 'h264' = probeForWorkers?.codec ?? 'hevc';

        const hasLoadedBg = Boolean(
          backgroundImage && backgroundImage.complete && backgroundImage.naturalWidth > 0
        );

        const createdWorkers: Worker[] = [];
        activeWorkersRef.current = createdWorkers;
        setActiveWorkerCount(segments.length);

        let lastProgressUiMs = 0;

        try {
          await Promise.all(
            segments.map(async (segment, idx) => {
              const segStartSec = clipStart + segment.startFrame / fps;
              const segEndSec = clipStart + segment.endFrame / fps;
              const pcmStartSec = Math.max(0, segStartSec - 2.15);
              const pcmEndSec = segEndSec + 0.15;
              const startSampleIdx = Math.max(0, Math.floor(pcmStartSec * sampleRate));
              const endSampleIdx = Math.min(samples.length, Math.ceil(pcmEndSec * sampleRate));
              const pcmSlice = samples.slice(startSampleIdx, endSampleIdx);
              const exactPcmStartSec = startSampleIdx / sampleRate;

              let bgBitmap: ImageBitmap | null = null;
              if (hasLoadedBg && backgroundImage && typeof createImageBitmap === 'function') {
                bgBitmap = await createImageBitmap(backgroundImage);
              }

              if (cancelledRef.current) {
                bgBitmap?.close();
                return;
              }

              await new Promise<void>((resolve, reject) => {
                const worker = new Worker(
                  new URL('../workers/exportRenderWorker.ts', import.meta.url),
                  { type: 'module' }
                );
                createdWorkers.push(worker);

                worker.onmessage = (ev: MessageEvent<ExportWorkerResponse>) => {
                  const msg = ev.data;
                  if (msg.type === 'progress') {
                    progressBySegment[idx] = msg.completedFrames;
                    const nowMs = performance.now();
                    if (nowMs - lastProgressUiMs >= 100) {
                      lastProgressUiMs = nowMs;
                      const sumDone = progressBySegment.reduce((acc, n) => acc + n, 0);
                      setFrameProgress({ current: Math.min(totalFrames, sumDone), total: totalFrames });
                      setElapsedRenderSec(Math.max(0, (nowMs - renderStartMsRef.current) / 1000));
                    }
                  } else if (msg.type === 'done') {
                    progressBySegment[idx] = segment.frameCount;
                    buffersBySegment[idx] = msg.buffer;
                    if (msg.codec) resolvedCodec = msg.codec;
                    const sumDone = progressBySegment.reduce((acc, n) => acc + n, 0);
                    setFrameProgress({ current: Math.min(totalFrames, sumDone), total: totalFrames });
                    worker.terminate();
                    resolve();
                  } else if (msg.type === 'error') {
                    worker.terminate();
                    reject(new Error(msg.message));
                  }
                };

                worker.onerror = (err) => {
                  worker.terminate();
                  reject(new Error(err.message || 'GPU export worker encountered an error.'));
                };

                const payload: ExportWorkerRequest = {
                  mode: workerMode,
                  segmentIndex: idx,
                  startFrame: segment.startFrame,
                  endFrame: segment.endFrame,
                  fps,
                  clipStart,
                  duration,
                  width: dimensions.width,
                  height: dimensions.height,
                  sampleRate,
                  samples: pcmSlice,
                  pcmStartSec: exactPcmStartSec,
                  config,
                  palette,
                  cues,
                  probe: probeForWorkers,
                  backgroundBitmap: bgBitmap,
                };

                const transferables: Transferable[] = [pcmSlice.buffer];
                if (bgBitmap) transferables.push(bgBitmap);
                worker.postMessage(payload, transferables);
              });
            })
          );
        } finally {
          terminateActiveWorkers();
        }

        if (cancelledRef.current) {
          throw new DOMException('Export cancelled', 'AbortError');
        }

        const orderedBuffers = buffersBySegment.filter((b): b is ArrayBuffer => b !== null);
        if (orderedBuffers.length !== segments.length) {
          throw new Error('One or more parallel GPU worker segments did not complete.');
        }

        const mergedBlob = new Blob(orderedBuffers, { type: 'application/octet-stream' });
        if (workerMode === 'webcodecs') {
          return { kind: 'bitstream', blob: mergedBlob, codec: resolvedCodec };
        }
        return { kind: 'frames', blob: mergedBlob };
      };

      const activeProbe =
        exportGpuAcceleration && videoFormat !== 'webm-vp9'
          ? webCodecsProbe ??
            (await probeClientWebCodecsEncoder({
              width: dimensions.width,
              height: dimensions.height,
              fps,
              preferHevc: videoFormat === 'mp4-hevc',
              isHardwareGpu: clientGpu.isHardwareGpu,
            }))
          : null;

      const probeMatchesFormat =
        Boolean(activeProbe) &&
        (videoFormat === 'mp4-hevc' || activeProbe?.codec === 'h264');

      const selectedPipeline = selectExportGpuPipelineMode({
        gpuAccelerated: exportGpuAcceleration && videoFormat !== 'webm-vp9',
        hasWebCodecs: probeMatchesFormat,
        serverBackend: videoFormat === 'webm-vp9' ? null : (capabilities?.activeBackend ?? null),
        preference: gpuPipelinePreference,
      });

      // 2A. Preferred Path: Parallel Multi-Worker Hardware WebCodecs GPU VideoEncoder
      // Saturates RTX 40-series dual NVENC engines + GPU rasterization with up to 4 concurrent sessions
      if (selectedPipeline === 'webcodecs-parallel' && activeProbe && !cancelledRef.current) {
        setActiveEncodeCodec(activeProbe.codec);
        try {
          uploadField = await runParallelGpuWorkers('webcodecs', activeProbe);
        } catch (workerErr) {
          if (cancelledRef.current) return;
          console.warn(
            'Parallel WebCodecs GPU workers fell back to main-thread multi-surface GPU pipeline:',
            workerErr
          );
          let pipeline: ReturnType<typeof createWebCodecsFramePipeline> | null = null;
          try {
            pipeline = createWebCodecsFramePipeline({ probe: activeProbe, fps });
            const gpuRing = Array.from({ length: 4 }, () =>
              createExportCanvasSurface(dimensions.width, dimensions.height, true)
            );
            const tracker = createInitializedTracker();
            const yieldInterval = fps === 60 ? 12 : 6;

            for (let frameIdx = 0; frameIdx < totalFrames; frameIdx++) {
              if (cancelledRef.current) {
                pipeline.abort();
                return;
              }

              const tSec = clipStart + frameIdx / fps;
              const tMs = tSec * 1000;

              tracker.prevMagnitudes = computeSpectrumFrameFromPcm(
                samples,
                sampleRate,
                tSec,
                tracker.prevMagnitudes,
                tracker.freqBuffer,
                tracker.timeBuffer
              );

              const metrics = stepBeatDetector(
                tracker.beatState,
                tracker.freqBuffer,
                tMs,
                config.beatSensitivity,
                config.motionSmoothing,
                config.bpmOverride,
                config.beatPhaseOffsetMs,
                tMs
              );

              const gpuSurface = gpuRing[frameIdx % gpuRing.length];

              renderVisualizerFrame({
                ctx: gpuSurface.ctx,
                width: dimensions.width,
                height: dimensions.height,
                currentTime: tSec,
                duration,
                isPlaying: true,
                frequencyData: tracker.freqBuffer,
                timeDomainData: tracker.timeBuffer,
                metrics,
                config,
                palette,
                peakCaps: tracker.peakCaps,
                sampleRate,
                backgroundImage,
              });

              renderLyricsOverlay(
                gpuSurface.ctx,
                dimensions.width,
                dimensions.height,
                tSec,
                cues,
                metrics,
                config,
                palette
              );

              await pipeline.encodeFrame(gpuSurface.surface, frameIdx, frameIdx === 0);

              if (frameIdx % yieldInterval === 0 || frameIdx === totalFrames - 1) {
                const doneCount = frameIdx + 1;
                setFrameProgress({ current: doneCount, total: totalFrames });
                setElapsedRenderSec(Math.max(0, (performance.now() - renderStartMsRef.current) / 1000));
                await yieldToEventLoop();
              }
            }

            if (cancelledRef.current) {
              pipeline.abort();
              return;
            }

            const encoded = await pipeline.finish();
            releaseVisualizerEffectBuffers(tracker.peakCaps);
            uploadField = { kind: 'bitstream', blob: encoded.blob, codec: encoded.codec };
          } catch (webCodecsErr) {
            pipeline?.abort();
            if (cancelledRef.current) return;
            console.warn('Hardware WebCodecs GPU pipeline fell back to FFmpeg frame stream:', webCodecsErr);
            uploadField = null;
          }
        }
      }

      // 2B. Parallel GPU OffscreenCanvas Workers -> Server NVENC (hevc_nvenc) / HW Encoder
      if (!uploadField && exportGpuAcceleration && !cancelledRef.current) {
        setActiveEncodeCodec('hevc');
        try {
          uploadField = await runParallelGpuWorkers('mjpeg');
        } catch (mjpegWorkerErr) {
          if (cancelledRef.current) return;
          console.warn(
            'Parallel GPU frame workers fell back to main-thread quad-buffered renderer:',
            mjpegWorkerErr
          );
          uploadField = null;
        }
      }

      // 2C. Main-Thread Quad-Buffered Renderer Fallback (CPU mode or browsers without Worker OffscreenCanvas)
      if (!uploadField) {
        setActiveEncodeCodec('hevc');
        const poolSize = exportGpuAcceleration ? 4 : 2;
        const surfaces = Array.from({ length: poolSize }, () =>
          createExportCanvasSurface(dimensions.width, dimensions.height, exportGpuAcceleration)
        );
        const slotPromises: Array<Promise<void> | null> = new Array(poolSize).fill(null);
        const jpegFrames: Blob[] = new Array<Blob>(totalFrames);
        const tracker = createInitializedTracker();
        const yieldInterval = fps === 60 ? 12 : 6;

        for (let frameIdx = 0; frameIdx < totalFrames; frameIdx++) {
          if (cancelledRef.current) return;

          const tSec = clipStart + frameIdx / fps;
          const tMs = tSec * 1000;

          tracker.prevMagnitudes = computeSpectrumFrameFromPcm(
            samples,
            sampleRate,
            tSec,
            tracker.prevMagnitudes,
            tracker.freqBuffer,
            tracker.timeBuffer
          );

          const metrics = stepBeatDetector(
            tracker.beatState,
            tracker.freqBuffer,
            tMs,
            config.beatSensitivity,
            config.motionSmoothing,
            config.bpmOverride,
            config.beatPhaseOffsetMs,
            tMs
          );

          const slot = frameIdx % poolSize;
          if (slotPromises[slot]) {
            await slotPromises[slot];
            slotPromises[slot] = null;
          }

          const activeSurface = surfaces[slot];

          renderVisualizerFrame({
            ctx: activeSurface.ctx,
            width: dimensions.width,
            height: dimensions.height,
            currentTime: tSec,
            duration,
            isPlaying: true,
            frequencyData: tracker.freqBuffer,
            timeDomainData: tracker.timeBuffer,
            metrics,
            config,
            palette,
            peakCaps: tracker.peakCaps,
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

          const targetIdx = frameIdx;
          const fallbackJpegQuality = getExportMjpegQuality(dimensions.width, dimensions.height);
          slotPromises[slot] = encodeSurfaceToJpegBlob(
            activeSurface.surface,
            fallbackJpegQuality
          ).then((blob) => {
            jpegFrames[targetIdx] = blob;
          });

          if (frameIdx % yieldInterval === 0 || frameIdx === totalFrames - 1) {
            const doneCount = frameIdx + 1;
            setFrameProgress({ current: doneCount, total: totalFrames });
            setElapsedRenderSec(Math.max(0, (performance.now() - renderStartMsRef.current) / 1000));
            await yieldToEventLoop();
          }
        }

        await Promise.all(slotPromises.filter((p): p is Promise<void> => p !== null));
        releaseVisualizerEffectBuffers(tracker.peakCaps);
        if (cancelledRef.current) return;

        uploadField = {
          kind: 'frames',
          blob: new Blob(jpegFrames, { type: 'application/octet-stream' }),
        };
      }

      if (cancelledRef.current) return;

      // 3. Mux hardware GPU bitstream (-c:v copy) or transcode frames + pristine audio into .mp4
      setElapsedRenderSec(Math.max(0, (performance.now() - renderStartMsRef.current) / 1000));
      encodeStartMsRef.current = performance.now();
      setElapsedEncodeSec(0);
      setStatus('encoding');
      const controller = new AbortController();
      abortControllerRef.current = controller;

      const formData = new FormData();
      if (uploadField.kind === 'bitstream') {
        formData.append(
          'bitstream',
          uploadField.blob,
          uploadField.codec === 'hevc' ? 'video.h265' : 'video.h264'
        );
        formData.append('bitstreamCodec', uploadField.codec);
      } else {
        formData.append('frames', uploadField.blob, 'frames.mjpeg');
      }
      if (!isVideoOnly) {
        formData.append('audio', audioBlob, audioFileName || 'audio.wav');
        formData.append('audioMaster', JSON.stringify(config.audioMaster));
      }
      formData.append('streamMode', streamMode);
      formData.append('videoFormat', videoFormat);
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
        let message = `Video export failed (${response.status}).`;
        try {
          const payload = (await response.json()) as { error?: string };
          if (payload.error) message = payload.error;
        } catch {
          // Keep status fallback message
        }
        throw new Error(message);
      }

      const codecHeader = response.headers.get('X-Video-Codec') ?? 'hevc';
      const encoderUsed = response.headers.get('X-Video-Encoder') ?? 'libx265';
      const gpuUsed = response.headers.get('X-Gpu-Accelerated') === 'true';
      const audioMode = response.headers.get('X-Audio-Mode') ?? (isVideoOnly ? 'none' : exportAudioQuality);
      const audioMastered = response.headers.get('X-Audio-Mastered') === 'true';
      const exportedFps = Number(response.headers.get('X-Export-Fps')) || fps;
      const exportedBitrateMbps =
        Number(response.headers.get('X-Video-Bitrate-Mbps')) ||
        Math.round(dimensions.videoBitsPerSecond / 1_000_000);

      const outBlob = await response.blob();
      if (cancelledRef.current) return;

      const typedOutBlob =
        outBlob.type === activeVideoSpec.mimeType
          ? outBlob
          : new Blob([outBlob], { type: activeVideoSpec.mimeType });

      const url = URL.createObjectURL(typedOutBlob);
      setExportedBytes(typedOutBlob.size);
      setExportedSummary({
        streamMode,
        formatLabel: activeVideoSpec.label,
        extension: activeVideoSpec.extension,
        fps: exportedFps,
        codec: codecHeader,
        encoder: encoderUsed,
        gpuUsed,
        audioMode,
        audioMastered,
        bitrateMbps: exportedBitrateMbps,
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
        err instanceof Error
          ? err.message
          : `Failed to export clip as .${activeVideoSpec.extension}.`
      );
    } finally {
      abortControllerRef.current = null;
      keepaliveRef.current?.release();
    }
  };

  const audioModeText = isVideoOnly
    ? 'Muted (Video Only)'
    : videoFormat === 'webm-vp9'
      ? 'Opus 256 kbps'
      : videoFormat === 'mov-studio'
        ? '24-bit Uncompressed PCM'
        : exportAudioQuality === 'original'
          ? 'Original Audio (Lossless)'
          : 'AAC 320 kbps';

  const outputRuntimeClock = formatElapsedClock(clipDuration);
  const outputRuntimeVerbose = formatMinutesHoursDuration(clipDuration);
  const estimatedRunVerbose = formatMinutesHoursDuration(exportEstimate.estimatedTotalSec);
  const elapsedClock = formatElapsedClock(totalElapsedSec);
  const elapsedVerbose = formatMinutesHoursDuration(totalElapsedSec);
  const projectedTotalSec = Math.max(totalElapsedSec, totalElapsedSec + liveProgress.remainingSec);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
      data-testid="export-modal"
      className="fixed inset-0 z-50 bg-[#020408]/85 backdrop-blur-md flex items-center justify-center p-4"
    >
      <div className="w-full max-w-2xl max-h-[92vh] flex flex-col rounded-xl bg-[#10131b] border border-[rgba(234,241,255,0.14)] shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[rgba(234,241,255,0.11)] bg-[#0b0d13] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            {isAudioOnly ? (
              <Headphones className="w-4 h-4 text-[#00d8ff]" aria-hidden="true" />
            ) : (
              <Film className="w-4 h-4 text-[#00d8ff]" aria-hidden="true" />
            )}
            <div>
              <h2 id="export-modal-title" className="text-sm font-semibold text-[#f5f5f8]">
                Export Media Studio
              </h2>
              <p className="text-[11px] text-[#8d96aa]">
                Export synchronized video + audio, silent video only, or mastered audio stems
              </p>
            </div>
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
          {/* 1. Export Stream Mode: Video + Audio | Video Only | Audio Only */}
          <div className="space-y-1.5">
            <span className="block text-xs font-semibold text-[#f5f5f8]">Export Content</span>
            <div className="grid grid-cols-3 gap-1.5 bg-[#07090e] p-1 rounded-lg border border-[rgba(234,241,255,0.11)]">
              {(
                [
                  { id: 'both', label: 'Video + Audio', icon: Film },
                  { id: 'video-only', label: 'Video Only', icon: Video },
                  { id: 'audio-only', label: 'Audio Only', icon: Headphones },
                ] as const
              ).map((mode) => {
                const Icon = mode.icon;
                const active = streamMode === mode.id;
                return (
                  <button
                    key={mode.id}
                    type="button"
                    disabled={isBusy}
                    data-testid={`export-mode-${mode.id}`}
                    aria-pressed={active}
                    onClick={() => setStreamMode(mode.id)}
                    className={`inline-flex items-center justify-center gap-1.5 py-2 px-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#181e2c] text-[#f5f5f8] border border-[#00d8ff]/55'
                        : 'text-[#a0a5b4] hover:text-[#f5f5f8] border border-transparent'
                    }`}
                  >
                    <Icon
                      className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-[#00d8ff]' : ''}`}
                      aria-hidden="true"
                    />
                    <span>{mode.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Output Duration & Estimated Export Time Summary */}
          <div
            data-testid="export-timing-summary"
            className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 p-3 rounded-lg bg-[#07090e] border border-[rgba(234,241,255,0.12)]"
          >
            <div className="space-y-0.5">
              <span className="block text-[10px] font-mono uppercase tracking-wider text-[#8d96aa]">
                Output Length
              </span>
              <span
                data-testid="export-output-length"
                className="block text-sm font-mono tabular-nums font-semibold text-[#f5f5f8]"
              >
                {outputRuntimeClock}
              </span>
              <span className="block text-[11px] text-[#8d96aa]">
                {outputRuntimeVerbose}
              </span>
            </div>

            <div className="space-y-0.5 sm:border-l sm:border-[rgba(234,241,255,0.09)] sm:pl-3">
              <span className="inline-flex items-center gap-1 text-[10px] font-mono uppercase tracking-wider text-[#00d8ff]">
                <Clock className="w-3 h-3" aria-hidden="true" />
                <span>Est. Export Time</span>
              </span>
              <span
                data-testid="export-estimated-duration"
                className="block text-sm font-mono tabular-nums font-semibold text-[#00d8ff]"
              >
                {estimatedRunVerbose}
              </span>
              <span className="block text-[11px] text-[#8d96aa] truncate" title={exportEstimate.pipelineLabel}>
                {exportEstimate.pipelineLabel}
              </span>
            </div>

            <div className="space-y-0.5 sm:border-l sm:border-[rgba(234,241,255,0.09)] sm:pl-3">
              <span className="block text-[10px] font-mono uppercase tracking-wider text-[#8d96aa]">
                Format &amp; Limit
              </span>
              <span className="block text-sm font-mono tabular-nums font-semibold text-[#f5f5f8] truncate">
                {isAudioOnly ? activeAudioSpec.shortLabel : activeVideoSpec.shortLabel}
              </span>
              <span
                data-testid="export-max-limit"
                className="block text-[11px] font-mono tabular-nums text-[#8d96aa] truncate"
              >
                {isAudioOnly
                  ? `Max ${maxUploadGb} GB · ${activeAudioSpec.qualityLabel}`
                  : `${targetBitrateLabel} · Max ${maxUploadGb} GB`}
              </span>
            </div>
          </div>

          {/* Active Pro Audio Mastering Notice */}
          {hasAudioMastering && (
            <div
              data-testid="export-mastering-notice"
              className="px-3 py-2 rounded-lg bg-[#00d8ff]/8 border border-[#00d8ff]/30 flex items-center justify-between gap-2 text-xs"
            >
              <span className="inline-flex items-center gap-2 text-[#d6dce8] min-w-0">
                <Sliders className="w-3.5 h-3.5 text-[#00d8ff] shrink-0" aria-hidden="true" />
                <span className="truncate">
                  Pro Audio Editor mastering will be applied:{' '}
                  <strong className="text-[#f5f5f8] font-medium">
                    {summarizeAudioMaster(config.audioMaster)}
                  </strong>
                </span>
              </span>
            </div>
          )}

          {/* 3. Format Selector (Video Formats or Audio Formats) with Per-Format Time Estimates */}
          {isAudioOnly ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#f5f5f8]">Audio Export Format</span>
                <span className="text-[11px] text-[#8d96aa]">
                  Estimated encode time shown per format
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {EXPORT_AUDIO_FORMATS.map((fmt) => {
                  const active = audioFormat === fmt.id;
                  const fmtEst = estimateExportTiming({
                    totalFrames: 0,
                    width: dimensions.width,
                    height: dimensions.height,
                    gpuAccelerated: exportGpuAcceleration,
                    streamMode: 'audio-only',
                    audioFormat: fmt.id,
                    clipDurationSec: clipDuration,
                    hasAudioMastering,
                  });
                  return (
                    <button
                      key={fmt.id}
                      type="button"
                      disabled={isBusy}
                      data-testid={`export-audio-format-${fmt.id}`}
                      aria-pressed={active}
                      onClick={() => setAudioFormat(fmt.id)}
                      className={`p-2.5 rounded-lg border text-left transition-colors ${
                        active
                          ? 'bg-[#151c2b] border-[#00d8ff] text-[#f5f5f8]'
                          : 'bg-[#07090e] border-[rgba(234,241,255,0.11)] text-[#a0a5b4] hover:border-[rgba(234,241,255,0.24)] hover:text-[#f5f5f8]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#f5f5f8]">{fmt.label}</span>
                        <span className="text-[10px] font-mono tabular-nums text-[#00d8ff] shrink-0">
                          {formatEtaDuration(fmtEst.estimatedTotalSec)}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#8d96aa] mt-0.5 leading-snug">
                        {fmt.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#f5f5f8]">Video Format &amp; Codec</span>
                <span className="text-[11px] text-[#8d96aa]">
                  Estimated render + encode time per format
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {EXPORT_VIDEO_FORMATS.map((fmt) => {
                  const active = videoFormat === fmt.id;
                  const fmtEst = estimateExportTiming({
                    totalFrames: plannedTotalFrames,
                    width: dimensions.width,
                    height: dimensions.height,
                    gpuAccelerated: exportGpuAcceleration,
                    hasWebCodecs:
                      fmt.id !== 'webm-vp9' &&
                      Boolean(webCodecsProbe) &&
                      (fmt.id === 'mp4-hevc' || webCodecsProbe?.codec === 'h264'),
                    hasServerGpu: Boolean(capabilities?.gpuAvailable),
                    streamMode,
                    videoFormat: fmt.id,
                    clipDurationSec: clipDuration,
                    hasAudioMastering,
                  });
                  return (
                    <button
                      key={fmt.id}
                      type="button"
                      disabled={isBusy}
                      data-testid={`export-video-format-${fmt.id}`}
                      aria-pressed={active}
                      onClick={() => setVideoFormat(fmt.id)}
                      className={`p-2.5 rounded-lg border text-left transition-colors ${
                        active
                          ? 'bg-[#151c2b] border-[#00d8ff] text-[#f5f5f8]'
                          : 'bg-[#07090e] border-[rgba(234,241,255,0.11)] text-[#a0a5b4] hover:border-[rgba(234,241,255,0.24)] hover:text-[#f5f5f8]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#f5f5f8]">{fmt.label}</span>
                        <span className="text-[10px] font-mono tabular-nums text-[#00d8ff] shrink-0">
                          {formatMinutesHoursDuration(fmtEst.estimatedTotalSec)}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#8d96aa] mt-0.5 leading-snug">
                        {fmt.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Video-Only Settings (Resolution, FPS, Audio Track Quality, GPU Acceleration) */}
          {!isAudioOnly && (
            <>
              {/* Resolution */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-3 text-xs text-[#a0a5b4]">
                  <span className="font-medium text-[#f5f5f8] whitespace-nowrap">
                    Export Resolution
                  </span>
                  <span
                    data-testid="export-modal-resolution"
                    className="font-mono tabular-nums text-[#f5f5f8] text-right whitespace-nowrap"
                  >
                    {dimensions.width} × {dimensions.height} ({ratioMeta.label}) · {exportFps} fps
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
                <p
                  data-testid="export-target-bitrate"
                  className="text-[11px] font-mono tabular-nums text-[#a0a5b4]"
                >
                  {dimensions.label} ({dimensions.qualityTag}) · {targetBitrateLabel} ·{' '}
                  {dimensions.totalPixels.toLocaleString()} px ({dimensions.megapixelsLabel}) ·{' '}
                  {audioModeText}
                </p>
              </div>

              {/* Frame Rate & Embedded Audio Quality */}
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

                {!isVideoOnly && (videoFormat === 'mp4-hevc' || videoFormat === 'mp4-h264') && (
                  <div className="space-y-1.5">
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#f5f5f8]">
                      <Volume2 className="w-3.5 h-3.5 text-[#00d8ff]" aria-hidden="true" />
                      <span>Embedded Audio</span>
                    </span>
                    <div className="grid grid-cols-2 gap-1 bg-[#07090e] p-1 rounded-lg border border-[rgba(234,241,255,0.11)]">
                      {(
                        [
                          {
                            id: 'original',
                            label: 'Original',
                            title: 'Preserve original audio quality (stream copy or lossless ALAC)',
                          },
                          {
                            id: 'aac-320',
                            label: 'AAC 320k',
                            title: 'High-bitrate AAC 320 kbps for social/mobile compatibility',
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
                )}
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
                        exportGpuAcceleration && videoFormat !== 'webm-vp9'
                          ? 'text-[#00d8ff]'
                          : 'text-[#a0a5b4]'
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
                    disabled={isBusy || videoFormat === 'webm-vp9'}
                    onClick={() => onChangeGpuAcceleration(!exportGpuAcceleration)}
                    className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00d8ff] disabled:opacity-40 ${
                      exportGpuAcceleration && videoFormat !== 'webm-vp9'
                        ? 'bg-[#00d8ff]/25 border-[#00d8ff]'
                        : 'bg-[#141821] border-[rgba(234,241,255,0.18)]'
                    }`}
                  >
                    <span
                      className={`inline-block h-3.5 w-3.5 rounded-full transition-transform ${
                        exportGpuAcceleration && videoFormat !== 'webm-vp9'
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
                  {videoFormat === 'webm-vp9'
                    ? 'WebM VP9 uses multi-threaded CPU libvpx-vp9 encoding with BT.709 color calibration.'
                    : exportGpuAcceleration
                      ? `${
                          clientGpu.isHardwareGpu && clientGpu.adapterName
                            ? clientGpu.adapterName
                            : clientGpu.hasOffscreenCanvas
                              ? 'GPU OffscreenCanvas'
                              : 'GPU 2D Canvas'
                        } · ${recommendedWorkers}× Parallel GPU Workers · ${
                          resolvedPipelineMode === 'webcodecs-parallel' && webCodecsProbe
                            ? `WebCodecs GPU (${webCodecsProbe.codec === 'hevc' ? 'HEVC' : 'H.264'}) + Copy Mux`
                            : capabilities
                              ? `Encoder: ${capabilities.label}`
                              : 'Detecting hardware encoder...'
                        }`
                      : 'CPU rendering & multi-core software encoding.'}
                </p>
                {exportGpuAcceleration && videoFormat !== 'webm-vp9' && (
                  <div className="space-y-1.5 pt-1">
                    <div
                      data-testid="export-gpu-engine-selector"
                      className="flex items-center justify-between gap-2"
                    >
                      <span className="text-[10px] text-[#8d96aa] shrink-0">GPU Engine</span>
                      <div className="grid grid-cols-3 gap-1 bg-[#0b0e16] p-0.5 rounded-md border border-[rgba(234,241,255,0.09)]">
                        {(
                          [
                            {
                              id: 'auto',
                              label: 'Auto',
                              available: true,
                              title: 'Automatically pick the fastest available GPU pipeline (WebCodecs GPU or Server NVENC)',
                            },
                            {
                              id: 'webcodecs',
                              label: 'WebCodecs',
                              available: Boolean(webCodecsProbe),
                              title: webCodecsProbe
                                ? `Direct browser hardware ${webCodecsProbe.codec === 'hevc' ? 'HEVC' : 'H.264'} VideoEncoder (${webCodecsProbe.codecString})`
                                : `Hardware WebCodecs unavailable at ${dimensions.width}×${dimensions.height} in this browser — falls back to Server GPU`,
                            },
                            {
                              id: 'server-nvenc',
                              label: 'Server GPU',
                              available: Boolean(capabilities?.gpuAvailable),
                              title: capabilities?.gpuAvailable
                                ? `Parallel GPU OffscreenCanvas workers feeding ${capabilities.label}`
                                : 'No server FFmpeg hardware GPU encoder detected — uses parallel GPU canvas + multi-core server encode',
                            },
                          ] as const
                        ).map((opt) => {
                          const active = gpuPipelinePreference === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              disabled={isBusy}
                              data-testid={`export-gpu-engine-${opt.id}`}
                              aria-pressed={active}
                              title={opt.title}
                              onClick={() => setGpuPipelinePreference(opt.id)}
                              className={`px-2 py-0.5 rounded text-[10px] font-medium transition-colors whitespace-nowrap ${
                                active
                                  ? 'bg-[#181e2c] text-[#00d8ff] border border-[#00d8ff]/40'
                                  : opt.available
                                    ? 'text-[#a0a5b4] hover:text-[#f5f5f8] border border-transparent'
                                    : 'text-[#6a7284] hover:text-[#a0a5b4] border border-transparent'
                              }`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                    <p className="text-[10px] text-[#7b8394] leading-snug">
                      {gpuPipelinePreference === 'webcodecs' && !webCodecsProbe
                        ? `WebCodecs hardware encoder not reported for ${dimensions.width}×${dimensions.height} @ ${exportFps}fps in this browser; export will use Server GPU workers.`
                        : 'Background-safe: runs at full GPU speed even when minimized or in another tab (NVENC shows under GPU → Video Encode).'}
                    </p>
                  </div>
                )}
              </div>
            </>
          )}

          {/* 4. Clip Range */}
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

          {/* Fast Render Preview Toggle & Low-Res Proxy Canvas (Video modes only) */}
          {!isAudioOnly && (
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
          )}

          {/* 5. Live Progress & Running Clock (Minutes / Hours) */}
          {isBusy && (
            <div
              className="space-y-2.5 pt-2.5 border-t border-[rgba(234,241,255,0.09)]"
              data-testid={status === 'rendering' ? 'rendering-status' : 'encoding-status'}
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 text-[#f5f5f8] min-w-0">
                  {status === 'encoding' && (
                    <Loader2 className="w-3.5 h-3.5 text-[#00d8ff] animate-spin shrink-0" aria-hidden="true" />
                  )}
                  <span className="truncate">
                    {isAudioOnly
                      ? `Mastering & encoding ${activeAudioSpec.label}...`
                      : status === 'rendering'
                        ? `Rendering ${exportFps} fps${activeWorkerCount > 1 ? ` · ${activeWorkerCount}× GPU` : ''} (${frameProgress.current} / ${activeTotalFrames})...`
                        : resolvedPipelineMode === 'webcodecs-parallel' && webCodecsProbe && exportGpuAcceleration
                          ? `Muxing GPU .${activeVideoSpec.extension} (${activeEncodeCodec === 'hevc' ? 'H.265' : 'H.264'} · ${exportFps} fps)...`
                          : `Encoding ${activeVideoSpec.label} (${exportFps} fps)...`}
                  </span>
                </span>
                <div className="flex items-center gap-2 shrink-0 font-mono tabular-nums">
                  <span
                    data-testid="export-eta-remaining"
                    className="text-[11px] text-[#a0a5b4]"
                  >
                    {liveProgress.remainingSec > 0
                      ? `${formatMinutesHoursDuration(liveProgress.remainingSec)} left`
                      : liveProgress.etaLabel}
                  </span>
                  <span
                    data-testid="export-progress-percent"
                    className="text-[#00d8ff] font-semibold"
                  >
                    {liveProgress.progressPct}%
                  </span>
                </div>
              </div>
              <div
                role="progressbar"
                aria-label="Export progress"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={liveProgress.progressPct}
                data-testid="export-progress-bar"
                className="h-2 rounded-full bg-white/10 overflow-hidden"
              >
                <div
                  className="h-full bg-gradient-to-r from-[#00d8ff] to-[#63e6ff] transition-[width] duration-200"
                  style={{ width: `${liveProgress.progressPct}%` }}
                />
              </div>
              <div className="grid grid-cols-3 gap-2 text-[11px] font-mono tabular-nums text-[#a0a5b4] bg-[#07090e] px-2.5 py-1.5 rounded-md border border-[rgba(234,241,255,0.08)]">
                <div>
                  <span className="text-[#7b8394]">Running: </span>
                  <span data-testid="export-running-clock" className="text-[#f5f5f8]">
                    {elapsedClock} ({elapsedVerbose})
                  </span>
                </div>
                <div className="text-center">
                  <span className="text-[#7b8394]">Remaining: </span>
                  <span className="text-[#00d8ff]">
                    {liveProgress.remainingSec > 0
                      ? formatMinutesHoursDuration(liveProgress.remainingSec)
                      : 'Finalizing'}
                  </span>
                </div>
                <div className="text-right">
                  <span className="text-[#7b8394]">Est. Total: </span>
                  <span className="text-[#f5f5f8]">
                    {formatMinutesHoursDuration(projectedTotalSec)}
                  </span>
                </div>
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

          {status === 'done' && downloadUrl && exportedSummary && (
            <div
              data-testid="export-done-banner"
              className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-200 flex items-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
              <span>
                {exportedSummary.streamMode === 'audio-only' ? (
                  <>
                    Exported {exportedSummary.formatLabel}
                    {exportedSummary.audioMastered ? ' · Pro Audio Mastered' : ''} ·{' '}
                    {outputRuntimeVerbose} · {formatExportFileSize(exportedBytes)} (completed in{' '}
                    {formatMinutesHoursDuration(Math.max(1, totalElapsedSec))}). Ready to download.
                  </>
                ) : (
                  <>
                    Exported {exportedSummary.formatLabel} ({exportedSummary.fps ?? exportFps} fps ·{' '}
                    {exportedSummary.bitrateMbps ? `${exportedSummary.bitrateMbps} Mbps CBR · ` : ''}
                    {exportedSummary.encoder ?? 'hevc'}
                    {exportedSummary.gpuUsed ? ' GPU' : ''} ·{' '}
                    {exportedSummary.streamMode === 'video-only'
                      ? 'Video Only'
                      : exportedSummary.audioMastered
                        ? 'Mastered Audio'
                        : exportedSummary.audioMode === 'stream-copy'
                          ? 'Original Audio'
                          : exportedSummary.audioMode === 'lossless-alac'
                            ? 'Lossless Audio'
                            : 'AAC/Opus Audio'}{' '}
                    · {outputRuntimeVerbose} · {formatExportFileSize(exportedBytes)} · ran{' '}
                    {formatMinutesHoursDuration(Math.max(1, totalElapsedSec))}). Ready to download.
                  </>
                )}
              </span>
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-[rgba(234,241,255,0.11)] bg-[#0b0d13] flex items-center justify-between gap-3 shrink-0">
          <div className="hidden sm:flex items-center gap-1.5 text-[11px] font-mono tabular-nums text-[#8d96aa] min-w-0">
            <span className="truncate" title={downloadFilename}>
              {downloadFilename}
            </span>
            <span className="text-[#566075] shrink-0" aria-hidden="true">·</span>
            <span className="text-[#c5cde0] whitespace-nowrap shrink-0">
              Est. {estimatedRunVerbose}
            </span>
          </div>
          <div className="flex items-center justify-end gap-2 ml-auto shrink-0">
            {isBusy ? (
              <button
                type="button"
                onClick={() => {
                  cancelActiveExport();
                  setStatus('idle');
                }}
                className="px-4 py-2 text-xs font-medium text-[#a0a5b4] hover:text-[#f5f5f8] transition-colors whitespace-nowrap shrink-0"
              >
                Cancel Export
              </button>
            ) : status === 'done' && downloadUrl ? (
              <>
                <button
                  type="button"
                  onClick={handleStartExport}
                  className="px-3.5 py-2 text-xs font-medium text-[#a0a5b4] hover:text-[#f5f5f8] transition-colors whitespace-nowrap shrink-0"
                >
                  Re-Export
                </button>
                <a
                  href={downloadUrl}
                  download={downloadFilename}
                  data-testid="download-export-link"
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-bold text-[#07141d] bg-[#00d8ff] hover:bg-[#82e5ff] rounded-[5px] transition-colors whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    Download .{(exportedSummary?.extension ?? (isAudioOnly ? activeAudioSpec.extension : activeVideoSpec.extension)).toUpperCase()}
                  </span>
                </a>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3.5 py-2 text-xs font-medium text-[#a0a5b4] hover:text-[#f5f5f8] transition-colors whitespace-nowrap shrink-0"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleStartExport}
                  data-testid="start-export-btn"
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-bold text-[#07141d] bg-[#00d8ff] hover:bg-[#82e5ff] rounded-[5px] transition-colors whitespace-nowrap shrink-0"
                >
                  {isAudioOnly ? (
                    <Headphones className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <Film className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>
                    {isAudioOnly
                      ? `Export ${activeAudioSpec.shortLabel} (${outputRuntimeClock})`
                      : isVideoOnly
                        ? `Export Video Only (${activeVideoSpec.shortLabel})`
                        : `Export ${activeVideoSpec.shortLabel} (${outputRuntimeClock})`}
                  </span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
