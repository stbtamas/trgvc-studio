import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Cpu,
  Download,
  Eye,
  Film,
  Flame,
  Headphones,
  KeyRound,
  Layers,
  Loader2,
  Pause,
  Play,
  PlayCircle,
  ShieldCheck,
  Sliders,
  Sparkles,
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
  detectClientGpuStatus,
  encodeSurfaceToJpegBlob,
  getExportMjpegQuality,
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
  computeLosslessExportBudget,
  detectSystemMemoryTelemetry,
  fetchServerMemorySnapshot,
  loadSavedGpuUtilizationMode,
  loadSavedGuardSensitivity,
  MEMORY_GUARD_SENSITIVITY_ORDER,
  MEMORY_GUARD_SENSITIVITY_PROFILES,
  paceExportMemoryBetweenChunks,
  planBoundedWorkerBatches,
  saveGpuUtilizationMode,
  saveGuardSensitivity,
  type GpuUtilizationMode,
  type MemoryGuardSensitivity,
  type ServerSystemMemorySnapshot,
} from '../utils/exportResourceGuard';
import {
  estimateExportVramMb,
  releaseCanvasSurface,
} from '../utils/gpuResourceOptimizer';
import {
  clearExportInProgress,
  markExportInProgress,
} from '../utils/projectRecoveryStore';
import {
  flushAllRenderPerfCaches,
  getOffscreenTextureRegistryStats,
} from '../utils/renderPerfCache';
import {
  prepareSafeExportGpuMemory,
  type SafeExportGcReport,
} from '../utils/safeExportGc';
import {
  applyScreenWideBeatPulseOverlay,
  clearVisualizerWrapTextCache,
  releaseVisualizerEffectBuffers,
  renderLyricsOverlay,
  renderVisualizerFrame,
} from '../utils/visualizerRenderer';
import {
  appendDiagnosticEntry,
  computeFrameAudioSyncDeltaMs,
  evaluateRenderPipelineStall,
  INITIAL_PIPELINE_STALL_STATE,
  resolveRenderStallThresholdSec,
  type ExportDiagnosticEntry,
  type ExportDiagnosticLevel,
  type ExportDiagnosticPhase,
  type PipelineStallState,
} from '../utils/exportDiagnostics';
import {
  computePreviewSyncAudit,
  PREVIEW_EXPORT_BUFFER_SEC,
  resolveFirstLyricAnchorInRange,
  resolvePreviewExportWindow,
  type ExportRangeMode,
} from '../utils/exportPreviewBuffer';
import type {
  ExportWorkerChunkAck,
  ExportWorkerRequest,
  ExportWorkerResponse,
} from '../workers/exportRenderWorker';
import {
  computeBitrateForTargetFileSizeMb,
  planHardwareEncodingOptimization,
  VIDEO_DELIVERY_PROFILES,
} from '../utils/audioVideoProEngine';
import {
  buildKeyframeUpscalePrompt,
  compositeUpscaledKeyframePlate,
  DEFAULT_AI_KEYFRAME_UPSCALE_SETTINGS,
  estimateAiUpscaleOverheadSec,
  getAiUpscaleModelSpec,
  getKeyframeCaptureDimensions,
  selectVisualizerKeyframeTimestamps,
  type AiKeyframeUpscaleSettings,
  type AiUpscaleModelId,
  type UpscaledKeyframePlate,
} from '../utils/aiKeyframeUpscaler';
import {
  ExportAiUpscaleSection,
  type AiUpscaleKeyframeProgressItem,
  type AiUpscalePreviewComparison,
} from './ExportAiUpscaleSection';
import { ExportDiagnosticPanel } from './ExportDiagnosticPanel';
import { PreviewExportResultCard } from './PreviewExportResultCard';
import { VideoSequenceExportView } from './VideoSequenceExportView';
import type { VideoEditorExportJob } from '../utils/videoEditorExportBridge';

interface ExportModalProps {
  isOpen: boolean;
  initialStreamMode?: ExportStreamMode;
  recoveredFromExportCrash?: boolean;
  videoExportJob?: VideoEditorExportJob | null;
  onClearVideoExportJob?: () => void;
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
  onOpenApiKeySettings?: () => void;
  onBeforeExportStart?: () => Promise<void> | void;
}

function revokeBlobUrlIfNeeded(url: string | null): void {
  if (url && url.startsWith('blob:')) {
    URL.revokeObjectURL(url);
  }
}

export function ExportModal({
  isOpen,
  initialStreamMode = 'both',
  recoveredFromExportCrash = false,
  videoExportJob = null,
  onClearVideoExportJob,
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
  onOpenApiKeySettings,
  onBeforeExportStart,
}: ExportModalProps) {
  const [streamMode, setStreamMode] = useState<ExportStreamMode>(initialStreamMode);
  const [videoFormat, setVideoFormat] = useState<ExportVideoFormatId>('mp4-hevc');
  const [audioFormat, setAudioFormat] = useState<ExportAudioFormatId>('wav');
  const [rangeMode, setRangeMode] = useState<ExportRangeMode>('full');
  const [startSec, setStartSec] = useState(0);
  const [endSec, setEndSec] = useState(Math.min(15, duration || 15));
  const [previewBufferStartSec, setPreviewBufferStartSec] = useState<number>(0);
  const [activeRunMode, setActiveRunMode] = useState<'full' | 'preview'>('full');
  const [status, setStatus] = useState<
    'idle' | 'upscaling' | 'rendering' | 'encoding' | 'done' | 'error'
  >('idle');
  const [totalElapsedSec, setTotalElapsedSec] = useState(0);
  const [elapsedRenderSec, setElapsedRenderSec] = useState(0);
  const [elapsedEncodeSec, setElapsedEncodeSec] = useState(0);
  const [frameProgress, setFrameProgress] = useState<{ current: number; total: number }>({
    current: 0,
    total: 0,
  });
  const [aiUpscaleSettings, setAiUpscaleSettings] = useState<AiKeyframeUpscaleSettings>(
    DEFAULT_AI_KEYFRAME_UPSCALE_SETTINGS
  );
  const [upscaleProgress, setUpscaleProgress] = useState<{ completed: number; total: number }>({
    completed: 0,
    total: 0,
  });
  const [keyframeProgressItems, setKeyframeProgressItems] = useState<
    AiUpscaleKeyframeProgressItem[]
  >([]);
  const [isPreviewingKeyframe, setIsPreviewingKeyframe] = useState<boolean>(false);
  const [previewComparison, setPreviewComparison] = useState<AiUpscalePreviewComparison | null>(
    null
  );
  const [previewKeyframeError, setPreviewKeyframeError] = useState<string | null>(null);
  const [lastGcReport, setLastGcReport] = useState<SafeExportGcReport | null>(null);
  const [isPurgingGpuCache, setIsPurgingGpuCache] = useState<boolean>(false);
  const [guardSensitivity, setGuardSensitivity] = useState<MemoryGuardSensitivity>(() =>
    recoveredFromExportCrash ? 'aggressive' : loadSavedGuardSensitivity()
  );
  const [gpuUtilizationMode, setGpuUtilizationMode] = useState<GpuUtilizationMode>(() =>
    loadSavedGpuUtilizationMode()
  );
  const [serverMemory, setServerMemory] = useState<ServerSystemMemorySnapshot | null>(null);
  const [workerRecycleCount, setWorkerRecycleCount] = useState<number>(0);
  const [memoryPauseCount, setMemoryPauseCount] = useState<number>(0);
  const serverMemoryRef = useRef<ServerSystemMemorySnapshot | null>(null);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [previewMediaUrl, setPreviewMediaUrl] = useState<string | null>(null);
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
    isPreviewExport?: boolean;
    windowStartSec?: number;
    windowEndSec?: number;
    aiUpscaledKeyframes?: number;
    aiUpscaleModel?: string;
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
    useState<ExportGpuPipelinePreference>(recoveredFromExportCrash ? 'server-nvenc' : 'auto');
  const [activeWorkerCount, setActiveWorkerCount] = useState<number>(0);
  const [diagnosticEntries, setDiagnosticEntries] = useState<ExportDiagnosticEntry[]>([]);
  const [stallState, setStallState] = useState<PipelineStallState>(INITIAL_PIPELINE_STALL_STATE);
  const [liveSyncMetrics, setLiveSyncMetrics] = useState<{
    frameTimestampSec: number | null;
    audioPlayheadSec: number | null;
    driftMs: number | null;
    renderFps: number | null;
  }>({
    frameTimestampSec: null,
    audioPlayheadSec: null,
    driftMs: null,
    renderFps: null,
  });
  const [isWebCodecsStageActive, setIsWebCodecsStageActive] = useState<boolean>(false);
  const [showAvOptimizer, setShowAvOptimizer] = useState<boolean>(false);
  const [exportTargetMb, setExportTargetMb] = useState<number>(10);

  const abortControllerRef = useRef<AbortController | null>(null);
  const activeStreamSessionIdRef = useRef<string | null>(null);
  const activeWorkersRef = useRef<Worker[]>([]);
  const cancelledRef = useRef<boolean>(false);
  const keepaliveRef = useRef<ReturnType<typeof createBackgroundExportKeepalive> | null>(null);
  const originalDocTitleRef = useRef<string>('');
  const exportStartMsRef = useRef<number>(0);
  const renderStartMsRef = useRef<number>(0);
  const encodeStartMsRef = useRef<number>(0);
  const lastProgressMsRef = useRef<number>(0);
  const lastProgressFrameRef = useRef<number>(0);
  const lastFrameTimestampSecRef = useRef<number | null>(null);
  const lastAudioPlayheadSecRef = useRef<number | null>(null);
  const lastDiagSampleMsRef = useRef<number>(0);
  const stallLoggedSeverityRef = useRef<'none' | 'warning' | 'critical'>('none');
  const stallStartedAtMsRef = useRef<number>(0);
  const stallFallbackRejectRef = useRef<((err: Error) => void) | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const filteredPcmCacheRef = useRef<{
    blob: Blob;
    effectsKey: string;
    samples: Float32Array;
    sampleRate: number;
  } | null>(null);

  const abortActiveStreamSession = () => {
    const sid = activeStreamSessionIdRef.current;
    if (!sid) return;
    activeStreamSessionIdRef.current = null;
    void fetch(`/api/export/stream/${encodeURIComponent(sid)}`, {
      method: 'DELETE',
      keepalive: true,
    }).catch(() => undefined);
  };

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
      const initialAnchor = resolveFirstLyricAnchorInRange(
        cues,
        resolvedTrim.startSec,
        resolvedTrim.endSec
      );
      setPreviewBufferStartSec(initialAnchor ? initialAnchor.startSec : resolvedTrim.startSec);
      setActiveRunMode('full');
      setStatus('idle');
      exportStartMsRef.current = 0;
      renderStartMsRef.current = 0;
      encodeStartMsRef.current = 0;
      setTotalElapsedSec(0);
      setElapsedRenderSec(0);
      setElapsedEncodeSec(0);
      setFrameProgress({ current: 0, total: 0 });
      setUpscaleProgress({ completed: 0, total: 0 });
      setKeyframeProgressItems([]);
      setIsPreviewingKeyframe(false);
      setPreviewComparison(null);
      setPreviewKeyframeError(null);
      setExportedBytes(0);
      setExportedSummary(null);
      setErrorMessage(null);
      setShowFastPreview(false);
      setIsPreviewPlaying(true);
      setPreviewTimeSec(resolvedTrim.startSec);
      setPreviewProgress(0);
      setDiagnosticEntries([]);
      setStallState(INITIAL_PIPELINE_STALL_STATE);
      setLiveSyncMetrics({
        frameTimestampSec: null,
        audioPlayheadSec: null,
        driftMs: null,
        renderFps: null,
      });
      setIsWebCodecsStageActive(false);
      lastProgressMsRef.current = 0;
      lastProgressFrameRef.current = 0;
      lastFrameTimestampSecRef.current = null;
      lastAudioPlayheadSecRef.current = null;
      lastDiagSampleMsRef.current = 0;
      stallLoggedSeverityRef.current = 'none';
      stallStartedAtMsRef.current = 0;
      stallFallbackRejectRef.current = null;
      setDownloadUrl((prev) => {
        revokeBlobUrlIfNeeded(prev);
        return null;
      });
      setPreviewMediaUrl((prev) => {
        revokeBlobUrlIfNeeded(prev);
        return null;
      });
    } else {
      cancelledRef.current = true;
      terminateActiveWorkers();
      abortControllerRef.current?.abort();
      abortActiveStreamSession();
      keepaliveRef.current?.release();
    }
    return () => {
      terminateActiveWorkers();
      abortControllerRef.current?.abort();
      abortActiveStreamSession();
      keepaliveRef.current?.release();
    };
  }, [isOpen, initialStreamMode, duration, resolvedTrim.startSec, resolvedTrim.endSec]);

  // Automatically engage Aggressive Memory Guard + Server GPU/FFmpeg pipeline after a graphics/OOM recovery
  useEffect(() => {
    if (!recoveredFromExportCrash) return;
    setGuardSensitivity('aggressive');
    setGpuPipelinePreference('server-nvenc');
  }, [recoveredFromExportCrash]);

  // Poll real PC system RAM telemetry while Export Media Studio is open so the Memory Guard
  // displays live RAM headroom and enforces hard ceilings even before chunk ACKs arrive.
  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    const poll = async () => {
      const snap = await fetchServerMemorySnapshot();
      if (active && snap) {
        serverMemoryRef.current = snap;
        setServerMemory(snap);
      }
    };
    void poll();
    const intervalId = window.setInterval(() => {
      void poll();
    }, 2500);
    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, [isOpen]);

  useEffect(() => {
    return () => {
      revokeBlobUrlIfNeeded(downloadUrl);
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
  // Always honor 100% of the user's exact requested resolution, format, FPS, and visual effects.
  const dimensions = getResolutionDimensions(aspectRatio, exportResolution);
  const effectiveExportConfig = config;
  const fastPreviewDims = getFastPreviewDimensions(aspectRatio);
  const minBound = resolvedTrim.startSec;
  const maxBound = resolvedTrim.endSec;
  const fullClipStart =
    rangeMode === 'custom'
      ? Math.max(minBound, Math.min(startSec, Math.max(minBound, maxBound - 1)))
      : minBound;
  const fullClipEnd =
    rangeMode === 'custom'
      ? Math.max(Math.min(maxBound, fullClipStart + 1), Math.min(endSec, maxBound))
      : maxBound;
  const fullClipDuration = Math.max(1, fullClipEnd - fullClipStart);

  const previewBoundMin = rangeMode === 'custom' ? fullClipStart : minBound;
  const previewBoundMax = rangeMode === 'custom' ? fullClipEnd : maxBound;
  const firstLyricAnchor = resolveFirstLyricAnchorInRange(cues, previewBoundMin, previewBoundMax);
  const previewWindow = resolvePreviewExportWindow({
    minBound: previewBoundMin,
    maxBound: previewBoundMax,
    requestedStartSec: previewBufferStartSec,
    bufferDurationSec: PREVIEW_EXPORT_BUFFER_SEC,
    cues,
  });

  const isBusy = status === 'upscaling' || status === 'rendering' || status === 'encoding';
  const isPreviewWindowActive = isBusy ? activeRunMode === 'preview' : rangeMode === 'preview';
  const clipStart = isPreviewWindowActive ? previewWindow.startSec : fullClipStart;
  const clipEnd = isPreviewWindowActive ? previewWindow.endSec : fullClipEnd;
  const clipDuration = isPreviewWindowActive ? previewWindow.durationSec : fullClipDuration;
  const activeVideoSpec = getVideoFormatSpec(videoFormat);
  const activeAudioSpec = getAudioFormatSpec(audioFormat);
  const isAudioOnly = streamMode === 'audio-only';
  const isVideoOnly = streamMode === 'video-only';
  const hasAudioMastering = !isVideoOnly && hasActiveAudioMasterProcessing(config.audioMaster);
  const aiUpscaleActive = !isAudioOnly && aiUpscaleSettings.enabled;
  const aiUpscaleOverheadSec = aiUpscaleActive
    ? estimateAiUpscaleOverheadSec(aiUpscaleSettings)
    : 0;
  const cachedPcmForPlan =
    filteredPcmCacheRef.current && filteredPcmCacheRef.current.blob === audioBlob
      ? filteredPcmCacheRef.current
      : null;
  const plannedKeyframes = selectVisualizerKeyframeTimestamps({
    clipStart,
    clipEnd,
    count: aiUpscaleSettings.keyframeCount,
    samples: cachedPcmForPlan?.samples ?? null,
    sampleRate: cachedPcmForPlan?.sampleRate,
  });
  const plannedTotalFrames = isAudioOnly ? 0 : Math.max(1, Math.round(clipDuration * exportFps));
  const activeTotalFrames = frameProgress.total > 0 ? frameProgress.total : plannedTotalFrames;
  const maxUploadGb = capabilities?.maxUploadMb
    ? Math.round(capabilities.maxUploadMb / 1024)
    : EXPORT_MAX_UPLOAD_GB;
  const isCpuOnlyVideoFormat =
    videoFormat === 'webm-vp9' ||
    videoFormat === 'mov-prores' ||
    videoFormat === 'gif-hq';
  const webCodecsCompatibleWithFormat =
    !isAudioOnly &&
    activeVideoSpec.supportsWebCodecsCopy &&
    Boolean(webCodecsProbe) &&
    (videoFormat === 'mp4-hevc' || webCodecsProbe?.codec === 'h264');
  const resolvedPipelineMode = selectExportGpuPipelineMode({
    gpuAccelerated: exportGpuAcceleration && !isCpuOnlyVideoFormat,
    hasWebCodecs: webCodecsCompatibleWithFormat,
    serverBackend: isCpuOnlyVideoFormat ? null : (capabilities?.activeBackend ?? null),
    preference: gpuPipelinePreference,
  });
  const useWebCodecsEstimate = resolvedPipelineMode === 'webcodecs-parallel';
  const memoryTelemetry = detectSystemMemoryTelemetry();
  const resourceBudget = computeLosslessExportBudget({
    width: dimensions.width,
    height: dimensions.height,
    fps: exportFps,
    workerMode: useWebCodecsEstimate ? 'webcodecs' : 'mjpeg',
    sensitivity: guardSensitivity,
    recoveredFromCrash: recoveredFromExportCrash,
    deviceMemoryGb: memoryTelemetry.deviceMemoryGb,
    cpuCores: memoryTelemetry.cpuCores,
    usedHeapMb: memoryTelemetry.usedHeapMb,
    heapLimitMb: memoryTelemetry.heapLimitMb,
    serverMemory,
    isHardwareGpu: clientGpu.isHardwareGpu,
    gpuUtilizationMode,
  });
  const activeGuardProfile = MEMORY_GUARD_SENSITIVITY_PROFILES[guardSensitivity];
  const recommendedWorkers = resourceBudget.maxWorkers;
  const estimatedVramMb = estimateExportVramMb({
    width: dimensions.width,
    height: dimensions.height,
    workerCount: exportGpuAcceleration ? recommendedWorkers : 1,
    ringBufferSize: resourceBudget.ringBufferSize,
    glowBloomEnabled: effectiveExportConfig.glowBloomEnabled,
    motionBlurEnabled: effectiveExportConfig.motionBlurEnabled,
    chromaticAberrationEnabled: effectiveExportConfig.chromaticAberrationEnabled,
    safeMode: false,
  });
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
    aiUpscaleExtraSec: aiUpscaleOverheadSec,
  });
  const liveProgress = computeLiveExportProgress({
    status,
    currentFrame: frameProgress.current,
    totalFrames: activeTotalFrames,
    elapsedRenderSec,
    elapsedEncodeSec,
    estimate: exportEstimate,
    upscaleCompleted: upscaleProgress.completed,
    upscaleTotal: upscaleProgress.total,
  });
  const isPreviewFilename = Boolean(
    exportedSummary?.isPreviewExport || isPreviewWindowActive
  );
  const downloadFilename = isAudioOnly
    ? buildMediaExportFilename(
        trackTitle,
        activeAudioSpec.extension,
        isPreviewFilename ? 'preview-5s' : hasAudioMastering ? 'master' : undefined
      )
    : buildMediaExportFilename(
        trackTitle,
        activeVideoSpec.extension,
        isPreviewFilename ? 'preview-5s' : isVideoOnly ? 'video-only' : undefined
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

  const stallThresholdSec = resolveRenderStallThresholdSec({
    width: dimensions.width,
    height: dimensions.height,
    gpuAccelerated: exportGpuAcceleration && !isCpuOnlyVideoFormat,
    workerCount: activeWorkerCount,
  });

  useEffect(() => {
    if (!isBusy) {
      setStallState((prev) => (prev.isStalled ? INITIAL_PIPELINE_STALL_STATE : prev));
      stallLoggedSeverityRef.current = 'none';
      stallStartedAtMsRef.current = 0;
      return;
    }
    const intervalId = window.setInterval(() => {
      const now = performance.now();
      if (exportStartMsRef.current > 0) {
        setTotalElapsedSec(Math.max(0, (now - exportStartMsRef.current) / 1000));
      }
      if (status === 'rendering' && renderStartMsRef.current > 0) {
        setElapsedRenderSec(Math.max(0, (now - renderStartMsRef.current) / 1000));

        const nextStall = evaluateRenderPipelineStall({
          status,
          nowMs: now,
          renderStartMs: renderStartMsRef.current,
          lastProgressMs: lastProgressMsRef.current,
          lastFrameIndex: lastProgressFrameRef.current,
          totalFrames: activeTotalFrames,
          lastFrameTimestampSec: lastFrameTimestampSecRef.current,
          lastAudioPlayheadSec: lastAudioPlayheadSecRef.current,
          thresholdSec: stallThresholdSec,
        });

        setStallState((prev) => {
          if (!nextStall.isStalled && !prev.isStalled) return prev;
          if (
            prev.isStalled === nextStall.isStalled &&
            prev.severity === nextStall.severity &&
            Math.floor(prev.stalledForSec * 2) === Math.floor(nextStall.stalledForSec * 2)
          ) {
            return prev;
          }
          return nextStall;
        });

        if (nextStall.isStalled) {
          if (stallStartedAtMsRef.current === 0) {
            stallStartedAtMsRef.current = lastProgressMsRef.current || renderStartMsRef.current;
          }
          if (stallLoggedSeverityRef.current !== nextStall.severity) {
            stallLoggedSeverityRef.current = nextStall.severity;
            const wallElapsed =
              exportStartMsRef.current > 0
                ? Math.max(0, (now - exportStartMsRef.current) / 1000)
                : 0;
            const driftMs = computeFrameAudioSyncDeltaMs(
              lastFrameTimestampSecRef.current,
              lastAudioPlayheadSecRef.current
            );
            setDiagnosticEntries((prev) =>
              appendDiagnosticEntry(prev, {
                wallElapsedSec: wallElapsed,
                level: 'stall',
                phase: 'render',
                frameIndex: lastProgressFrameRef.current,
                totalFrames: activeTotalFrames,
                frameTimestampSec: lastFrameTimestampSecRef.current,
                audioPlayheadSec: lastAudioPlayheadSecRef.current,
                driftMs,
                renderFps: 0,
                message: nextStall.message,
              })
            );
          }
        }
      } else if (status === 'encoding' && encodeStartMsRef.current > 0) {
        setElapsedEncodeSec(Math.max(0, (now - encodeStartMsRef.current) / 1000));
        setStallState((prev) => (prev.isStalled ? INITIAL_PIPELINE_STALL_STATE : prev));
      }
    }, 250);
    return () => {
      window.clearInterval(intervalId);
    };
  }, [isBusy, status, activeTotalFrames, stallThresholdSec]);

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
    if (!isOpen || !exportGpuAcceleration || isAudioOnly || !activeVideoSpec.supportsWebCodecsCopy) {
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
          cues,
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

        applyScreenWideBeatPulseOverlay(
          ctx,
          fastPreviewDims.width,
          fastPreviewDims.height,
          metrics,
          config,
          peakCaps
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
    stallFallbackRejectRef.current = null;
    terminateActiveWorkers();
    abortControllerRef.current?.abort();
    abortActiveStreamSession();
    keepaliveRef.current?.release();
    setStallState(INITIAL_PIPELINE_STALL_STATE);
    setIsWebCodecsStageActive(false);
    clearExportInProgress();
  };

  const triggerManualServerFallback = () => {
    if (stallFallbackRejectRef.current) {
      const rejectFn = stallFallbackRejectRef.current;
      stallFallbackRejectRef.current = null;
      terminateActiveWorkers();
      rejectFn(new Error('WEBCODECS_STALL_SWITCH: User switched stalled WebCodecs render to Server pipeline.'));
    }
  };

  const pushDiagnostic = (input: {
    level: ExportDiagnosticLevel;
    phase: ExportDiagnosticPhase;
    frameIndex?: number | null;
    totalFrames?: number | null;
    frameTimestampSec?: number | null;
    audioPlayheadSec?: number | null;
    renderFps?: number | null;
    workerLabel?: string;
    message: string;
  }) => {
    const now = performance.now();
    const wallElapsedSec =
      exportStartMsRef.current > 0 ? Math.max(0, (now - exportStartMsRef.current) / 1000) : 0;
    const fts = input.frameTimestampSec ?? null;
    const ats = input.audioPlayheadSec ?? null;
    const driftMs = computeFrameAudioSyncDeltaMs(fts, ats);
    setDiagnosticEntries((prev) =>
      appendDiagnosticEntry(prev, {
        wallElapsedSec,
        level: input.level,
        phase: input.phase,
        frameIndex: input.frameIndex ?? null,
        totalFrames: input.totalFrames ?? null,
        frameTimestampSec: fts,
        audioPlayheadSec: ats,
        driftMs,
        renderFps: input.renderFps ?? null,
        workerLabel: input.workerLabel,
        message: input.message,
      })
    );
  };

  const recordFrameDiagnosticSample = (sample: {
    completedTotal: number;
    totalFrames: number;
    frameIndex: number;
    frameTimestampSec: number;
    audioPlayheadSec: number;
    workerLabel?: string;
    forceLog?: boolean;
  }) => {
    const now = performance.now();
    const elapsedSec =
      renderStartMsRef.current > 0 ? Math.max(0.05, (now - renderStartMsRef.current) / 1000) : 0.05;
    const renderFps = sample.completedTotal > 0 ? sample.completedTotal / elapsedSec : 0;
    const driftMs = computeFrameAudioSyncDeltaMs(
      sample.frameTimestampSec,
      sample.audioPlayheadSec
    );

    // If pipeline had stalled and now resumed, log recovery cleanly and clear alert
    if (stallLoggedSeverityRef.current !== 'none') {
      const pauseSec =
        stallStartedAtMsRef.current > 0
          ? Math.max(0, (now - stallStartedAtMsRef.current) / 1000)
          : 0;
      stallLoggedSeverityRef.current = 'none';
      stallStartedAtMsRef.current = 0;
      setStallState(INITIAL_PIPELINE_STALL_STATE);
      pushDiagnostic({
        level: 'info',
        phase: 'render',
        frameIndex: sample.completedTotal,
        totalFrames: sample.totalFrames,
        frameTimestampSec: sample.frameTimestampSec,
        audioPlayheadSec: sample.audioPlayheadSec,
        renderFps,
        workerLabel: sample.workerLabel,
        message: `Render pipeline resumed after ${pauseSec.toFixed(1)}s stall`,
      });
    }

    lastProgressMsRef.current = now;
    lastProgressFrameRef.current = sample.completedTotal;
    lastFrameTimestampSecRef.current = sample.frameTimestampSec;
    lastAudioPlayheadSecRef.current = sample.audioPlayheadSec;

    setLiveSyncMetrics({
      frameTimestampSec: sample.frameTimestampSec,
      audioPlayheadSec: sample.audioPlayheadSec,
      driftMs,
      renderFps,
    });

    const significantDrift = driftMs !== null && Math.abs(driftMs) >= 80;
    if (
      sample.forceLog ||
      significantDrift ||
      lastDiagSampleMsRef.current === 0 ||
      now - lastDiagSampleMsRef.current >= 700
    ) {
      lastDiagSampleMsRef.current = now;
      pushDiagnostic({
        level: significantDrift ? 'warn' : 'info',
        phase: 'render',
        frameIndex: sample.completedTotal,
        totalFrames: sample.totalFrames,
        frameTimestampSec: sample.frameTimestampSec,
        audioPlayheadSec: sample.audioPlayheadSec,
        renderFps,
        workerLabel: sample.workerLabel,
        message: significantDrift
          ? `Frame #${sample.frameIndex} sync drift detected (${sample.completedTotal}/${sample.totalFrames} @ ${renderFps.toFixed(1)} fps)`
          : `Rendered frame #${sample.frameIndex} (${sample.completedTotal}/${sample.totalFrames} · ${renderFps.toFixed(1)} fps)`,
      });
    }
  };

  const handleToggleAiUpscale = (enabled: boolean) => {
    setPreviewKeyframeError(null);
    setAiUpscaleSettings((prev) => ({ ...prev, enabled }));
    if (enabled && exportResolution !== '4k') {
      onChangeResolution('4k');
    }
  };

  const loadImageFromDataUrl = (dataUrl: string): Promise<HTMLImageElement> =>
    new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Failed to decode upscaled 4K keyframe image.'));
      img.src = dataUrl;
    });

  const captureAndUpscaleSingleKeyframe = async (opts: {
    targetTimeSec: number;
    samples: Float32Array;
    sampleRate: number;
    palette: ReturnType<typeof resolveActivePalette>;
    signal?: AbortSignal;
  }): Promise<{
    beforeDataUrl: string;
    afterDataUrl: string;
    imageEl: HTMLImageElement;
    model: AiUpscaleModelId;
    imageSize: string;
    durationMs: number;
  }> => {
    const captureDims = getKeyframeCaptureDimensions(aspectRatio);
    const captureCanvas = document.createElement('canvas');
    captureCanvas.width = captureDims.width;
    captureCanvas.height = captureDims.height;
    const captureCtx = captureCanvas.getContext('2d');
    if (!captureCtx) {
      throw new Error('Could not allocate 2D canvas to capture visualizer keyframe.');
    }

    const warmFps = 24;
    const beatState = createBeatDetectorState();
    const peakCaps = new Float32Array(64);
    const freqBuffer = new Uint8Array(512);
    const timeBuffer = new Uint8Array(512);
    let prevMagnitudes: Float32Array | null = null;

    const warmStart = Math.max(0, opts.targetTimeSec - 1.5);
    const warmSteps = Math.max(1, Math.round((opts.targetTimeSec - warmStart) * warmFps));
    for (let w = 0; w < warmSteps; w++) {
      const tSec = warmStart + w / warmFps;
      prevMagnitudes = computeSpectrumFrameFromPcm(
        opts.samples,
        opts.sampleRate,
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

    prevMagnitudes = computeSpectrumFrameFromPcm(
      opts.samples,
      opts.sampleRate,
      opts.targetTimeSec,
      prevMagnitudes,
      freqBuffer,
      timeBuffer
    );
    const metrics = stepBeatDetector(
      beatState,
      freqBuffer,
      opts.targetTimeSec * 1000,
      config.beatSensitivity,
      config.motionSmoothing,
      config.bpmOverride,
      config.beatPhaseOffsetMs,
      opts.targetTimeSec * 1000
    );

    renderVisualizerFrame({
      ctx: captureCtx,
      width: captureDims.width,
      height: captureDims.height,
      currentTime: opts.targetTimeSec,
      duration,
      isPlaying: true,
      frequencyData: freqBuffer,
      timeDomainData: timeBuffer,
      metrics,
      config: effectiveExportConfig,
      palette: opts.palette,
      peakCaps,
      sampleRate: opts.sampleRate,
      backgroundImage,
      cues,
    });

    const beforeDataUrl = captureCanvas.toDataURL('image/jpeg', 0.9);
    releaseVisualizerEffectBuffers(peakCaps);
    releaseCanvasSurface(captureCanvas);

    const commaIdx = beforeDataUrl.indexOf(',');
    const sourceImageBase64 = commaIdx >= 0 ? beforeDataUrl.slice(commaIdx + 1) : beforeDataUrl;

    const prompt = buildKeyframeUpscalePrompt({
      templateName: templateMeta.name,
      paletteName: opts.palette.name,
      trackTitle,
      stylePresetId: aiUpscaleSettings.stylePresetId,
      compositeMode: aiUpscaleSettings.compositeMode,
      customDirective: aiUpscaleSettings.customDirective,
      targetWidth: dimensions.width,
      targetHeight: dimensions.height,
    });

    const response = await fetch('/api/ai/upscale-keyframe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sourceImageBase64,
        sourceMimeType: 'image/jpeg',
        prompt,
        model: aiUpscaleSettings.model,
        aspectRatio,
      }),
      signal: opts.signal,
    });

    if (!response.ok) {
      let errMsg = `AI 4K keyframe upscale failed (${response.status}).`;
      try {
        const errPayload = (await response.json()) as { error?: string };
        if (errPayload.error) errMsg = errPayload.error;
      } catch {
        // Keep status fallback
      }
      throw new Error(errMsg);
    }

    const payload = (await response.json()) as {
      imageBase64: string;
      mimeType?: string;
      model: AiUpscaleModelId;
      imageSize?: string;
      durationMs?: number;
    };

    const mime = payload.mimeType || 'image/png';
    const afterDataUrl = `data:${mime};base64,${payload.imageBase64}`;
    const imageEl = await loadImageFromDataUrl(afterDataUrl);

    return {
      beforeDataUrl,
      afterDataUrl,
      imageEl,
      model: payload.model,
      imageSize: payload.imageSize || '4K',
      durationMs: payload.durationMs ?? 0,
    };
  };

  const handlePreviewSingleKeyframe = async () => {
    if (!audioBlob || isBusy || isPreviewingKeyframe) return;
    setIsPreviewingKeyframe(true);
    setPreviewKeyframeError(null);

    try {
      const effectsKey = JSON.stringify(config.audioEffects);
      let cached = filteredPcmCacheRef.current;
      if (!cached || cached.blob !== audioBlob || cached.effectsKey !== effectsKey) {
        const rendered = await renderFilteredPcmForExport(audioBlob, config.audioEffects);
        cached = {
          blob: audioBlob,
          effectsKey,
          samples: rendered.samples,
          sampleRate: rendered.sampleRate,
        };
        filteredPcmCacheRef.current = cached;
      }

      const peakPlan = selectVisualizerKeyframeTimestamps({
        clipStart,
        clipEnd,
        count: aiUpscaleSettings.keyframeCount,
        samples: cached.samples,
        sampleRate: cached.sampleRate,
      });
      const targetKf = peakPlan[Math.floor(peakPlan.length / 2)] ?? peakPlan[0];
      const targetTimeSec = targetKf ? targetKf.timeSec : clipStart + clipDuration * 0.5;
      const palette = resolveActivePalette(config);

      const result = await captureAndUpscaleSingleKeyframe({
        targetTimeSec,
        samples: cached.samples,
        sampleRate: cached.sampleRate,
        palette,
      });

      setPreviewComparison({
        timeSec: targetTimeSec,
        beforeDataUrl: result.beforeDataUrl,
        afterDataUrl: result.afterDataUrl,
        model: result.model,
        durationMs: result.durationMs,
        imageSize: result.imageSize,
      });
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Failed to preview AI 4K keyframe upscale.';
      setPreviewKeyframeError(msg);
    } finally {
      setIsPreviewingKeyframe(false);
    }
  };

  const handleStartExport = async (modeOverride?: 'full' | 'preview') => {
    if (!audioBlob) {
      setStatus('error');
      setErrorMessage('Audio track is not loaded yet.');
      return;
    }

    const effectiveRunMode: 'full' | 'preview' =
      modeOverride ?? (rangeMode === 'preview' ? 'preview' : 'full');
    const isPreviewRun = effectiveRunMode === 'preview';
    const runClipStart = isPreviewRun ? previewWindow.startSec : fullClipStart;
    const runClipEnd = isPreviewRun ? previewWindow.endSec : fullClipEnd;
    const runClipDuration = isPreviewRun ? previewWindow.durationSec : fullClipDuration;
    const runTag = isPreviewRun ? '[5s Preview] ' : '';

    setActiveRunMode(effectiveRunMode);
    onPausePlayback();
    // Suspend live StagePreview OffscreenCanvas worker FIRST before pre-flight GPU GC
    onExportingChange?.(true);
    // Flush full IndexedDB project checkpoint BEFORE allocating export workers or GPU surfaces
    try {
      await onBeforeExportStart?.();
    } catch {
      // Never block export if IndexedDB is unavailable
    }

    // Safe Export Pre-Flight GC: deterministically release offscreen canvas textures
    // and render-perf-cache entries before allocating GPU export canvases/workers.
    let preflightGcReport: SafeExportGcReport | null = null;
    if (!isAudioOnly) {
      try {
        preflightGcReport = await prepareSafeExportGpuMemory({
          yieldTicks: 2,
        });
        setLastGcReport(preflightGcReport);
      } catch {
        // Never block export if GC helper encounters a restricted environment
      }
    }

    markExportInProgress({
      resolution: config.exportResolution,
      fps: config.exportFps,
      videoFormat,
      trackTitle: config.trackTitle || audioFileName || 'Untitled Project',
    });
    cancelledRef.current = false;
    if (!keepaliveRef.current) {
      keepaliveRef.current = createBackgroundExportKeepalive();
    }
    // Keep GPU workers, WebCodecs, and server upload running at full speed when tab is hidden or minimized
    void keepaliveRef.current.acquire();

    exportStartMsRef.current = performance.now();
    renderStartMsRef.current = 0;
    encodeStartMsRef.current = 0;
    lastProgressMsRef.current = 0;
    lastProgressFrameRef.current = 0;
    lastFrameTimestampSecRef.current = null;
    lastAudioPlayheadSecRef.current = null;
    lastDiagSampleMsRef.current = 0;
    stallLoggedSeverityRef.current = 'none';
    stallStartedAtMsRef.current = 0;
    stallFallbackRejectRef.current = null;
    setDiagnosticEntries([]);
    setStallState(INITIAL_PIPELINE_STALL_STATE);
    setLiveSyncMetrics({
      frameTimestampSec: null,
      audioPlayheadSec: null,
      driftMs: null,
      renderFps: null,
    });
    setIsWebCodecsStageActive(false);
    setTotalElapsedSec(0);
    setElapsedRenderSec(0);
    setElapsedEncodeSec(0);
    setExportedBytes(0);
    setExportedSummary(null);
    setErrorMessage(null);
    setDownloadUrl((prev) => {
      revokeBlobUrlIfNeeded(prev);
      return null;
    });
    setPreviewMediaUrl((prev) => {
      revokeBlobUrlIfNeeded(prev);
      return null;
    });

    if (preflightGcReport) {
      pushDiagnostic({
        level: 'info',
        phase: 'prep',
        frameTimestampSec: runClipStart,
        audioPlayheadSec: runClipStart,
        message: preflightGcReport.summary,
      });
    }

    pushDiagnostic({
      level: 'info',
      phase: 'prep',
      frameTimestampSec: isAudioOnly ? null : runClipStart,
      audioPlayheadSec: runClipStart,
      message: isAudioOnly
        ? `${runTag}Started audio export (${activeAudioSpec.label}) · window ${formatTimecode(runClipStart)}–${formatTimecode(runClipEnd)}`
        : `${runTag}Started ${dimensions.width}×${dimensions.height} (${ratioMeta.label}) @ ${exportFps} fps · window ${formatTimecode(runClipStart)}–${formatTimecode(runClipEnd)} (${runClipDuration.toFixed(1)}s)`,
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
        formData.append('clipStart', String(runClipStart));
        formData.append('clipDuration', String(runClipDuration));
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
          isPreviewExport: isPreviewRun,
          windowStartSec: runClipStart,
          windowEndSec: runClipEnd,
        });
        setDownloadUrl((prev) => {
          revokeBlobUrlIfNeeded(prev);
          return url;
        });
        setPreviewMediaUrl(url);
        pushDiagnostic({
          level: 'success',
          phase: 'done',
          audioPlayheadSec: runClipEnd,
          workerLabel: 'Server',
          message: `${runTag}Exported ${activeAudioSpec.label} (${formatExportFileSize(typedBlob.size)})`,
        });
        setStatus('done');
      } catch (err) {
        if (cancelledRef.current || (err instanceof DOMException && err.name === 'AbortError')) {
          return;
        }
        const message =
          err instanceof Error
            ? err.message
            : `Failed to export audio as .${activeAudioSpec.extension}.`;
        pushDiagnostic({
          level: 'error',
          phase: 'error',
          audioPlayheadSec: runClipStart,
          workerLabel: 'Server',
          message,
        });
        setStatus('error');
        setErrorMessage(message);
      } finally {
        abortControllerRef.current = null;
        keepaliveRef.current?.release();
        clearExportInProgress();
      }
      return;
    }

    setStatus(aiUpscaleSettings.enabled ? 'upscaling' : 'rendering');

    try {
      const fps = exportFps;
      const totalFrames = Math.max(1, Math.round(runClipDuration * fps));
      setFrameProgress({ current: 0, total: totalFrames });
      setUpscaleProgress({ completed: 0, total: 0 });
      setKeyframeProgressItems([]);

      // 1. Decode and apply user's High-Pass / Low-Pass / Gain Audio Effects offline for visualizer analysis
      const { samples, sampleRate } = await renderFilteredPcmForExport(
        audioBlob,
        config.audioEffects
      );
      if (cancelledRef.current) return;

      filteredPcmCacheRef.current = {
        blob: audioBlob,
        effectsKey: JSON.stringify(config.audioEffects),
        samples,
        sampleRate,
      };

      const decodedAudioDurationSec = sampleRate > 0 ? samples.length / sampleRate : 0;
      const palette = resolveActivePalette(config);

      // 1B. Automated 4K AI Keyframe Upscaling Pre-Pass (runs AI Image Lab model on peak keyframes)
      const upscaledKeyframeAssets: Array<{ timeSec: number; image: HTMLImageElement }> = [];
      let upscaledModelUsed: string | undefined;

      if (aiUpscaleSettings.enabled && !isAudioOnly) {
        const keyframesToUpscale = selectVisualizerKeyframeTimestamps({
          clipStart: runClipStart,
          clipEnd: runClipEnd,
          count: aiUpscaleSettings.keyframeCount,
          samples,
          sampleRate,
        });
        const activeModelSpec = getAiUpscaleModelSpec(aiUpscaleSettings.model);
        setStatus('upscaling');
        setUpscaleProgress({ completed: 0, total: keyframesToUpscale.length });
        setKeyframeProgressItems(
          keyframesToUpscale.map((kf) => ({
            index: kf.index,
            label: kf.label,
            timeSec: kf.timeSec,
            status: 'queued',
          }))
        );

        pushDiagnostic({
          level: 'info',
          phase: 'upscale',
          frameIndex: 0,
          totalFrames,
          frameTimestampSec: runClipStart,
          audioPlayheadSec: Math.min(runClipStart, decodedAudioDurationSec),
          workerLabel: activeModelSpec.shortLabel,
          message: `${runTag}Starting AI 4K post-processing for ${keyframesToUpscale.length} peak visualizer keyframe${keyframesToUpscale.length === 1 ? '' : 's'} using ${aiUpscaleSettings.model}`,
        });

        const upscaleController = new AbortController();
        abortControllerRef.current = upscaleController;

        for (let k = 0; k < keyframesToUpscale.length; k++) {
          if (cancelledRef.current) return;
          const kf = keyframesToUpscale[k];
          setKeyframeProgressItems((prev) =>
            prev.map((item) =>
              item.index === kf.index ? { ...item, status: 'upscaling', error: undefined } : item
            )
          );

          try {
            const upscaled = await captureAndUpscaleSingleKeyframe({
              targetTimeSec: kf.timeSec,
              samples,
              sampleRate,
              palette,
              signal: upscaleController.signal,
            });
            if (cancelledRef.current) return;

            upscaledKeyframeAssets.push({ timeSec: kf.timeSec, image: upscaled.imageEl });
            upscaledModelUsed = upscaled.model;

            setUpscaleProgress({ completed: k + 1, total: keyframesToUpscale.length });
            setKeyframeProgressItems((prev) =>
              prev.map((item) =>
                item.index === kf.index
                  ? {
                      ...item,
                      status: 'done',
                      thumbnailUrl: upscaled.afterDataUrl,
                      durationMs: upscaled.durationMs,
                      imageSize: upscaled.imageSize,
                    }
                  : item
              )
            );
            pushDiagnostic({
              level: 'info',
              phase: 'upscale',
              frameIndex: 0,
              totalFrames,
              frameTimestampSec: kf.timeSec,
              audioPlayheadSec: Math.min(kf.timeSec, decodedAudioDurationSec),
              workerLabel: activeModelSpec.shortLabel,
              message: `${runTag}Upscaled keyframe #${k + 1}/${keyframesToUpscale.length} (${kf.label} @ ${formatTimecode(kf.timeSec)}) to ${upscaled.imageSize} in ${(upscaled.durationMs / 1000).toFixed(1)}s`,
            });
          } catch (kfErr) {
            if (
              cancelledRef.current ||
              (kfErr instanceof DOMException && kfErr.name === 'AbortError')
            ) {
              return;
            }
            const errMsg =
              kfErr instanceof Error ? kfErr.message : 'AI 4K keyframe upscaling failed.';
            setKeyframeProgressItems((prev) =>
              prev.map((item) =>
                item.index === kf.index ? { ...item, status: 'error', error: errMsg } : item
              )
            );
            throw new Error(
              `AI 4K Keyframe #${k + 1} (${kf.label}) failed: ${errMsg}`
            );
          }
        }

        if (cancelledRef.current) return;
        setStatus('rendering');
      }

      const upscaledPlatesForMainThread: UpscaledKeyframePlate[] = upscaledKeyframeAssets.map(
        (kf) => ({
          timeSec: kf.timeSec,
          source: kf.image,
        })
      );

      // Start frame render timer only after one-time offline audio & AI keyframe prep completes
      renderStartMsRef.current = performance.now();
      lastProgressMsRef.current = renderStartMsRef.current;

      pushDiagnostic({
        level: decodedAudioDurationSec + 0.25 < runClipEnd ? 'warn' : 'info',
        phase: 'prep',
        frameIndex: 0,
        totalFrames,
        frameTimestampSec: runClipStart,
        audioPlayheadSec: Math.min(runClipStart, decodedAudioDurationSec),
        message: `${runTag}Audio PCM ready (${(sampleRate / 1000).toFixed(1)} kHz · ${decodedAudioDurationSec.toFixed(2)}s decoded · ${totalFrames} video frames scheduled${upscaledKeyframeAssets.length > 0 ? ` · ${upscaledKeyframeAssets.length} AI 4K plates active` : ''})`,
      });

      // Warm up beat detector helper (reused if WebCodecs fallback occurs)
      const createInitializedTracker = () => {
        const beatState = createBeatDetectorState();
        const peakCaps = new Float32Array(64);
        const freqBuffer = new Uint8Array(512);
        const timeBuffer = new Uint8Array(512);
        let prevMagnitudes: Float32Array | null = null;

        if (runClipStart > 0.05) {
          const warmUpStart = Math.max(0, runClipStart - 2.0);
          const warmFrames = Math.round((runClipStart - warmUpStart) * fps);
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

      type ExportUploadPayload =
        | {
            kind: 'stream-session';
            sessionId: string;
            inputKind: 'mjpeg' | 'bitstream';
            codec?: 'hevc' | 'h264';
            liveEncoderCount: number;
            encoder: string;
            uploadedBytes: number;
          }
        | { kind: 'bitstream'; blob: Blob; codec: 'hevc' | 'h264' }
        | { kind: 'frames'; blob: Blob };

      let uploadField: ExportUploadPayload | null = null;

      interface StreamSessionStartMeta {
        sessionId: string;
        backend: string;
        encoder: string;
        liveEncoderCount: number;
        maxConcurrentEncoders: number;
      }

      const startStreamSession = async (opts: {
        inputKind: 'mjpeg' | 'bitstream';
        bitstreamCodec?: 'hevc' | 'h264';
        segmentCount: number;
        signal: AbortSignal;
      }): Promise<StreamSessionStartMeta> => {
        const formData = new FormData();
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
        formData.append('clipStart', String(runClipStart));
        formData.append('clipDuration', String(runClipDuration));
        formData.append('filename', trackTitle || 'trgvc-clip');
        formData.append('inputKind', opts.inputKind);
        formData.append('segmentCount', String(opts.segmentCount));
        formData.append('guardSensitivity', guardSensitivity);
        formData.append('gpuUtilizationMode', gpuUtilizationMode);
        if (opts.bitstreamCodec) {
          formData.append('bitstreamCodec', opts.bitstreamCodec);
        }

        const res = await fetch('/api/export/stream/start', {
          method: 'POST',
          body: formData,
          signal: opts.signal,
        });
        if (!res.ok) {
          let message = `Failed to initialize live GPU export session (${res.status}).`;
          try {
            const payload = (await res.json()) as { error?: string };
            if (payload.error) message = payload.error;
          } catch {
            // Keep fallback message
          }
          throw new Error(message);
        }
        const meta = (await res.json()) as StreamSessionStartMeta;
        activeStreamSessionIdRef.current = meta.sessionId;
        return meta;
      };

      const uploadStreamChunk = async (opts: {
        sessionId: string;
        segmentIndex: number;
        chunkSeq: number;
        buffer: ArrayBuffer;
        signal: AbortSignal;
      }): Promise<ServerSystemMemorySnapshot | null> => {
        const res = await fetch(
          `/api/export/stream/${encodeURIComponent(opts.sessionId)}/chunk?segment=${opts.segmentIndex}&seq=${opts.chunkSeq}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/octet-stream' },
            body: opts.buffer,
            signal: opts.signal,
          }
        );
        if (!res.ok) {
          let message = `Live export chunk upload failed (${res.status}).`;
          try {
            const payload = (await res.json()) as { error?: string };
            if (payload.error) message = payload.error;
          } catch {
            // Keep fallback message
          }
          throw new Error(message);
        }
        try {
          const payload = (await res.json()) as { memory?: ServerSystemMemorySnapshot };
          if (payload.memory && typeof payload.memory.totalMb === 'number') {
            const snap: ServerSystemMemorySnapshot = {
              ...payload.memory,
              timestampMs: Date.now(),
            };
            serverMemoryRef.current = snap;
            setServerMemory(snap);
            return snap;
          }
        } catch {
          // Ignore non-JSON ack
        }
        return serverMemoryRef.current;
      };

      const markStreamSegmentDone = async (opts: {
        sessionId: string;
        segmentIndex: number;
        signal: AbortSignal;
      }): Promise<void> => {
        const res = await fetch(
          `/api/export/stream/${encodeURIComponent(opts.sessionId)}/segment-done?segment=${opts.segmentIndex}`,
          {
            method: 'POST',
            signal: opts.signal,
          }
        );
        if (!res.ok) {
          let message = `Failed to finalize live export segment #${opts.segmentIndex + 1} (${res.status}).`;
          try {
            const payload = (await res.json()) as { error?: string };
            if (payload.error) message = payload.error;
          } catch {
            // Keep fallback message
          }
          throw new Error(message);
        }
      };

      const finishStreamSession = async (opts: {
        sessionId: string;
        signal: AbortSignal;
      }): Promise<Response> => {
        try {
          // Request zero-RAM disk-backed download URL so multi-GB 4K outputs never load into renderer RAM
          return await fetch(
            `/api/export/stream/${encodeURIComponent(opts.sessionId)}/finish?delivery=file-url`,
            {
              method: 'POST',
              headers: {
                'X-Export-Delivery': 'file-url',
              },
              signal: opts.signal,
            }
          );
        } finally {
          if (activeStreamSessionIdRef.current === opts.sessionId) {
            activeStreamSessionIdRef.current = null;
          }
        }
      };

      // Helper to run parallel GPU Web Workers with live server-piped streaming (bounded RAM + live NVENC from frame #1)
      const runParallelGpuWorkers = async (
        workerMode: 'webcodecs' | 'mjpeg',
        probeForWorkers?: WebCodecsProbeResult
      ): Promise<ExportUploadPayload> => {
        if (typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined') {
          throw new Error('Parallel GPU Web Workers are unavailable in this browser.');
        }

        const liveTelemetry = detectSystemMemoryTelemetry();
        const workerBudget = computeLosslessExportBudget({
          width: dimensions.width,
          height: dimensions.height,
          fps,
          workerMode,
          sensitivity: guardSensitivity,
          recoveredFromCrash: recoveredFromExportCrash,
          deviceMemoryGb: liveTelemetry.deviceMemoryGb,
          cpuCores: liveTelemetry.cpuCores,
          usedHeapMb: liveTelemetry.usedHeapMb,
          heapLimitMb: liveTelemetry.heapLimitMb,
          serverMemory: serverMemoryRef.current,
          isHardwareGpu: clientGpu.isHardwareGpu,
          gpuUtilizationMode,
        });
        const workerCount = workerBudget.maxWorkers;
        const segments = planParallelGpuExportSegments(totalFrames, fps, workerCount);
        const chunkFrameCount = workerBudget.chunkFrameCount;
        const progressBySegment = new Array<number>(segments.length).fill(0);
        let resolvedCodec: 'hevc' | 'h264' = probeForWorkers?.codec ?? 'hevc';
        let totalStreamedBytes = 0;
        setWorkerRecycleCount(0);
        setMemoryPauseCount(0);

        const streamAbortController = new AbortController();
        abortControllerRef.current = streamAbortController;

        const streamMeta = await startStreamSession({
          inputKind: workerMode === 'webcodecs' ? 'bitstream' : 'mjpeg',
          bitstreamCodec: workerMode === 'webcodecs' ? resolvedCodec : undefined,
          segmentCount: segments.length,
          signal: streamAbortController.signal,
        });

        const hasLoadedBg = Boolean(
          backgroundImage && backgroundImage.complete && backgroundImage.naturalWidth > 0
        );

        const createdWorkers: Worker[] = [];
        activeWorkersRef.current = createdWorkers;
        setActiveWorkerCount(segments.length);

        let lastProgressUiMs = 0;
        let rejectManualSwitch: ((err: Error) => void) | null = null;
        const manualSwitchPromise =
          workerMode === 'webcodecs'
            ? new Promise<never>((_resolve, reject) => {
                rejectManualSwitch = reject;
                stallFallbackRejectRef.current = reject;
              })
            : null;

        pushDiagnostic({
          level: 'info',
          phase: 'render',
          frameIndex: 0,
          totalFrames,
          frameTimestampSec: runClipStart,
          audioPlayheadSec: runClipStart,
          workerLabel: `${segments.length}× GPU`,
          message:
            workerMode === 'webcodecs'
              ? `${runTag}Launched ${segments.length} WebCodecs GPU worker${segments.length === 1 ? '' : 's'} (${(probeForWorkers?.codec ?? 'hevc').toUpperCase()} · ${workerBudget.sensitivity} guard · recycle every ${workerBudget.workerRecycleFrames}f)`
              : `${runTag}Launched ${segments.length} GPU Canvas worker${segments.length === 1 ? '' : 's'} → ${streamMeta.liveEncoderCount} live ${streamMeta.encoder} (${chunkFrameCount}f bursts · ${workerBudget.sensitivity} guard · recycle every ${workerBudget.workerRecycleFrames}f · RAM ceiling ${workerBudget.systemRamCeilingPct}%)`,
        });

        let succeeded = false;
        try {
          const allWorkersPromise = Promise.all(
            segments.map(async (segment, idx) => {
              // Slice this segment into memory-bounded sequential worker batches.
              // After each batch finishes, the Worker is terminated cleanly so Chromium/Windows
              // deterministically reclaims 100% of Skia/OffscreenCanvas/Blob/PartitionAlloc native RAM.
              const batches = planBoundedWorkerBatches(
                segment.startFrame,
                segment.endFrame,
                workerBudget.workerRecycleFrames
              );
              let nextSegmentChunkSeq = 0;
              let segmentCompletedBase = 0;

              for (let batchIdx = 0; batchIdx < batches.length; batchIdx++) {
                if (cancelledRef.current) return;
                const batch = batches[batchIdx];
                const isFinalBatch = batchIdx === batches.length - 1;

                const batchStartSec = runClipStart + batch.startFrame / fps;
                const batchEndSec = runClipStart + batch.endFrame / fps;
                const pcmStartSec = Math.max(0, batchStartSec - 2.15);
                const pcmEndSec = batchEndSec + 0.15;
                const startSampleIdx = Math.max(0, Math.floor(pcmStartSec * sampleRate));
                const endSampleIdx = Math.min(samples.length, Math.ceil(pcmEndSec * sampleRate));
                const pcmSlice = samples.slice(startSampleIdx, endSampleIdx);
                const exactPcmStartSec = startSampleIdx / sampleRate;

                let bgBitmap: ImageBitmap | null = null;
                if (hasLoadedBg && backgroundImage && typeof createImageBitmap === 'function') {
                  bgBitmap = await createImageBitmap(backgroundImage);
                }

                const upscaledBitmaps: Array<{ timeSec: number; bitmap: ImageBitmap }> = [];
                if (upscaledKeyframeAssets.length > 0 && typeof createImageBitmap === 'function') {
                  for (const kfAsset of upscaledKeyframeAssets) {
                    const bm = await createImageBitmap(kfAsset.image);
                    upscaledBitmaps.push({ timeSec: kfAsset.timeSec, bitmap: bm });
                  }
                }

                if (cancelledRef.current) {
                  bgBitmap?.close();
                  for (const item of upscaledBitmaps) {
                    item.bitmap.close();
                  }
                  return;
                }

                await new Promise<void>((resolve, reject) => {
                  const worker = new Worker(
                    new URL('../workers/exportRenderWorker.ts', import.meta.url),
                    { type: 'module' }
                  );
                  createdWorkers.push(worker);

                  let settled = false;
                  let uploadChain: Promise<void> = Promise.resolve();
                  let lastWorkerActivityMs = Date.now();

                  const removeWorkerRef = () => {
                    const pos = createdWorkers.indexOf(worker);
                    if (pos >= 0) createdWorkers.splice(pos, 1);
                  };

                  const watchdogTimer = window.setInterval(() => {
                    if (settled || cancelledRef.current) {
                      window.clearInterval(watchdogTimer);
                      return;
                    }
                    if (Date.now() - lastWorkerActivityMs > 45_000) {
                      window.clearInterval(watchdogTimer);
                      failWorker(
                        new Error(
                          `GPU worker #${idx + 1} stopped responding for 45s — switching to low-VRAM recovery renderer.`
                        )
                      );
                    }
                  }, 5000);

                  const failWorker = (err: Error) => {
                    if (settled) return;
                    settled = true;
                    window.clearInterval(watchdogTimer);
                    removeWorkerRef();
                    worker.terminate();
                    reject(err);
                  };

                  worker.onmessage = (ev: MessageEvent<ExportWorkerResponse>) => {
                    if (settled) return;
                    lastWorkerActivityMs = Date.now();
                    const msg = ev.data;
                    if (msg.type === 'progress') {
                      progressBySegment[idx] = segmentCompletedBase + msg.completedFrames;
                      const nowMs = performance.now();
                      const sumDone = Math.min(
                        totalFrames,
                        progressBySegment.reduce((acc, n) => acc + n, 0)
                      );
                      recordFrameDiagnosticSample({
                        completedTotal: sumDone,
                        totalFrames,
                        frameIndex: msg.frameIndex,
                        frameTimestampSec: msg.frameTimestampSec,
                        audioPlayheadSec: msg.audioPlayheadSec,
                        workerLabel: `GPU #${idx + 1}`,
                        forceLog: sumDone === totalFrames,
                      });
                      if (nowMs - lastProgressUiMs >= 100) {
                        lastProgressUiMs = nowMs;
                        setFrameProgress({ current: sumDone, total: totalFrames });
                        setElapsedRenderSec(Math.max(0, (nowMs - renderStartMsRef.current) / 1000));
                      }
                    } else if (msg.type === 'chunk') {
                      if (msg.codec) resolvedCodec = msg.codec;
                      totalStreamedBytes += msg.buffer.byteLength;
                      nextSegmentChunkSeq = Math.max(nextSegmentChunkSeq, msg.chunkSeq + 1);
                      const chunkBuffer = msg.buffer;
                      const chunkSeq = msg.chunkSeq;

                      uploadChain = uploadChain.then(async () => {
                        if (cancelledRef.current || settled) return;
                        try {
                          const latestMem = await uploadStreamChunk({
                            sessionId: streamMeta.sessionId,
                            segmentIndex: idx,
                            chunkSeq,
                            buffer: chunkBuffer,
                            signal: streamAbortController.signal,
                          });
                          lastWorkerActivityMs = Date.now();
                          // Hard RAM ceiling & GC backpressure between every streamed chunk
                          const paceRes = await paceExportMemoryBetweenChunks({
                            sensitivity: guardSensitivity,
                            baseYieldPauseMs: workerBudget.yieldPauseMs,
                            serverMemory: latestMem,
                            pollServerMemory: () =>
                              fetchServerMemorySnapshot(streamAbortController.signal),
                            maxCooldownMs: 2500,
                            signal: streamAbortController.signal,
                          });
                          if (paceRes.latestServerMemory) {
                            serverMemoryRef.current = paceRes.latestServerMemory;
                            setServerMemory(paceRes.latestServerMemory);
                          }
                          if (paceRes.throttledByCeiling) {
                            setMemoryPauseCount((c) => c + 1);
                          }
                          lastWorkerActivityMs = Date.now();
                          if (!settled) {
                            const ack: ExportWorkerChunkAck = {
                              type: 'chunk-ack',
                              chunkSeq,
                            };
                            worker.postMessage(ack);
                          }
                        } catch (uploadErr) {
                          const errMessage =
                            uploadErr instanceof Error ? uploadErr.message : String(uploadErr);
                          if (!settled) {
                            try {
                              const ack: ExportWorkerChunkAck = {
                                type: 'chunk-ack',
                                chunkSeq,
                                error: errMessage,
                              };
                              worker.postMessage(ack);
                            } catch {
                              // Ignore postMessage failures after termination
                            }
                          }
                          failWorker(
                            uploadErr instanceof Error ? uploadErr : new Error(errMessage)
                          );
                        }
                      });
                    } else if (msg.type === 'done') {
                      if (msg.codec) resolvedCodec = msg.codec;
                      const tailBuffer = msg.buffer;

                      uploadChain = uploadChain
                        .then(async () => {
                          if (cancelledRef.current || settled) return;
                          if (tailBuffer && tailBuffer.byteLength > 0) {
                            totalStreamedBytes += tailBuffer.byteLength;
                            await uploadStreamChunk({
                              sessionId: streamMeta.sessionId,
                              segmentIndex: idx,
                              chunkSeq: nextSegmentChunkSeq++,
                              buffer: tailBuffer,
                              signal: streamAbortController.signal,
                            });
                          }
                          if (isFinalBatch) {
                            await markStreamSegmentDone({
                              sessionId: streamMeta.sessionId,
                              segmentIndex: idx,
                              signal: streamAbortController.signal,
                            });
                          }
                        })
                        .then(() => {
                          if (settled) return;
                          settled = true;
                          window.clearInterval(watchdogTimer);
                          removeWorkerRef();
                          segmentCompletedBase += batch.frameCount;
                          progressBySegment[idx] = segmentCompletedBase;
                          const sumDone = Math.min(
                            totalFrames,
                            progressBySegment.reduce((acc, n) => acc + n, 0)
                          );
                          const batchEndTimeSec = runClipStart + (batch.endFrame - 1) / fps;
                          recordFrameDiagnosticSample({
                            completedTotal: sumDone,
                            totalFrames,
                            frameIndex: Math.max(0, batch.endFrame - 1),
                            frameTimestampSec: batchEndTimeSec,
                            audioPlayheadSec: Math.min(batchEndTimeSec, decodedAudioDurationSec),
                            workerLabel: `GPU #${idx + 1}`,
                            forceLog: isFinalBatch,
                          });
                          setFrameProgress({ current: sumDone, total: totalFrames });
                          // Deterministically terminate Worker to release 100% of native Skia/OffscreenCanvas/Blob RAM
                          worker.terminate();
                          resolve();
                        })
                        .catch((finalErr) => {
                          failWorker(
                            finalErr instanceof Error ? finalErr : new Error(String(finalErr))
                          );
                        });
                    } else if (msg.type === 'error') {
                      failWorker(new Error(msg.message));
                    }
                  };

                  worker.onerror = (err) => {
                    failWorker(
                      new Error(err.message || 'GPU export worker encountered an unexpected error.')
                    );
                  };

                  worker.onmessageerror = () => {
                    failWorker(
                      new Error(
                        'GPU export worker message serialization failed under memory pressure.'
                      )
                    );
                  };

                  const payload: ExportWorkerRequest = {
                    mode: workerMode,
                    segmentIndex: idx,
                    startFrame: batch.startFrame,
                    endFrame: batch.endFrame,
                    fps,
                    clipStart: runClipStart,
                    duration,
                    width: dimensions.width,
                    height: dimensions.height,
                    sampleRate,
                    samples: pcmSlice,
                    pcmStartSec: exactPcmStartSec,
                    config: effectiveExportConfig,
                    palette,
                    cues,
                    probe: probeForWorkers,
                    backgroundBitmap: bgBitmap,
                    upscaledKeyframes: upscaledBitmaps.length > 0 ? upscaledBitmaps : undefined,
                    upscaledCompositeMode: aiUpscaleSettings.compositeMode,
                    upscaledBlendStrength: aiUpscaleSettings.blendStrength,
                    streaming: true,
                    ringBufferSize: workerBudget.ringBufferSize,
                    chunkFrameCount,
                    maxInFlightChunks: workerBudget.maxInFlightChunks,
                    yieldPauseMs: workerBudget.yieldPauseMs,
                    startingChunkSeq: nextSegmentChunkSeq,
                    gcFlushEveryChunks: workerBudget.gcFlushEveryChunks,
                    gpuUtilizationMode,
                  };

                  const transferables: Transferable[] = [pcmSlice.buffer];
                  if (bgBitmap) transferables.push(bgBitmap);
                  for (const item of upscaledBitmaps) {
                    transferables.push(item.bitmap);
                  }
                  worker.postMessage(payload, transferables);
                });

                // Between recycled worker batches: reclaim caches & wait for OS/GC RAM headroom
                if (!isFinalBatch && !cancelledRef.current) {
                  setWorkerRecycleCount((c) => c + 1);
                  flushAllRenderPerfCaches();
                  clearVisualizerWrapTextCache();
                  const recycleMem = await fetchServerMemorySnapshot(streamAbortController.signal);
                  if (recycleMem) {
                    serverMemoryRef.current = recycleMem;
                    setServerMemory(recycleMem);
                  }
                  const cooldown = await paceExportMemoryBetweenChunks({
                    sensitivity: guardSensitivity,
                    baseYieldPauseMs: Math.max(40, workerBudget.yieldPauseMs * 2),
                    serverMemory: serverMemoryRef.current,
                    pollServerMemory: () =>
                      fetchServerMemorySnapshot(streamAbortController.signal),
                    maxCooldownMs: 4000,
                    signal: streamAbortController.signal,
                  });
                  if (cooldown.latestServerMemory) {
                    serverMemoryRef.current = cooldown.latestServerMemory;
                    setServerMemory(cooldown.latestServerMemory);
                  }
                  if (cooldown.throttledByCeiling) {
                    setMemoryPauseCount((c) => c + 1);
                  }
                }
              }
            })
          );

          if (manualSwitchPromise) {
            await Promise.race([allWorkersPromise, manualSwitchPromise]);
          } else {
            await allWorkersPromise;
          }
          succeeded = !cancelledRef.current;
        } finally {
          if (stallFallbackRejectRef.current === rejectManualSwitch) {
            stallFallbackRejectRef.current = null;
          }
          terminateActiveWorkers();
          if (!succeeded) {
            streamAbortController.abort();
            abortActiveStreamSession();
          }
        }

        if (cancelledRef.current) {
          throw new DOMException('Export cancelled', 'AbortError');
        }

        return {
          kind: 'stream-session',
          sessionId: streamMeta.sessionId,
          inputKind: workerMode === 'webcodecs' ? 'bitstream' : 'mjpeg',
          codec: workerMode === 'webcodecs' ? resolvedCodec : undefined,
          liveEncoderCount: streamMeta.liveEncoderCount,
          encoder: streamMeta.encoder,
          uploadedBytes: totalStreamedBytes,
        };
      };

      const activeProbe =
        exportGpuAcceleration && activeVideoSpec.supportsWebCodecsCopy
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
        activeVideoSpec.supportsWebCodecsCopy &&
        (videoFormat === 'mp4-hevc' || activeProbe?.codec === 'h264');

      const selectedPipeline = selectExportGpuPipelineMode({
        gpuAccelerated: exportGpuAcceleration && !isCpuOnlyVideoFormat,
        hasWebCodecs: probeMatchesFormat,
        serverBackend: isCpuOnlyVideoFormat ? null : (capabilities?.activeBackend ?? null),
        preference: gpuPipelinePreference,
      });

      const renderMjpegFramesForServer = async (): Promise<ExportUploadPayload | null> => {
        setIsWebCodecsStageActive(false);
        setActiveEncodeCodec('hevc');
        setFrameProgress({ current: 0, total: totalFrames });
        renderStartMsRef.current = performance.now();
        lastProgressMsRef.current = renderStartMsRef.current;
        lastProgressFrameRef.current = 0;
        stallLoggedSeverityRef.current = 'none';
        stallStartedAtMsRef.current = 0;
        setStallState(INITIAL_PIPELINE_STALL_STATE);

        // 2B. Parallel GPU OffscreenCanvas Workers -> Live-Piped Server NVENC / HW Encoder
        if (exportGpuAcceleration && !cancelledRef.current) {
          try {
            const parallelStream = await runParallelGpuWorkers('mjpeg');
            return parallelStream;
          } catch (mjpegWorkerErr) {
            if (cancelledRef.current) return null;
            const workerReason =
              mjpegWorkerErr instanceof Error ? mjpegWorkerErr.message : String(mjpegWorkerErr);
            console.warn(
              'Parallel GPU frame workers fell back to main-thread streaming renderer:',
              mjpegWorkerErr
            );
            pushDiagnostic({
              level: 'warn',
              phase: 'fallback',
              message: `Parallel GPU workers failed (${workerReason}); switching to main-thread live streaming renderer`,
            });
          }
        }

        if (cancelledRef.current) return null;

        // Reset render timing & frame counters cleanly so fallback FPS/ETA starts accurately from 0
        renderStartMsRef.current = performance.now();
        lastProgressMsRef.current = renderStartMsRef.current;
        lastProgressFrameRef.current = 0;
        lastDiagSampleMsRef.current = 0;
        setFrameProgress({ current: 0, total: totalFrames });
        setElapsedRenderSec(0);

        // 2C. Main-Thread Live-Streaming Renderer (bounded RAM + full requested quality)
        const fallbackTelemetry = detectSystemMemoryTelemetry();
        const fallbackBudget = computeLosslessExportBudget({
          width: dimensions.width,
          height: dimensions.height,
          fps,
          workerMode: 'mjpeg',
          sensitivity: guardSensitivity,
          recoveredFromCrash: recoveredFromExportCrash,
          deviceMemoryGb: fallbackTelemetry.deviceMemoryGb,
          cpuCores: fallbackTelemetry.cpuCores,
          usedHeapMb: fallbackTelemetry.usedHeapMb,
          heapLimitMb: fallbackTelemetry.heapLimitMb,
          serverMemory: serverMemoryRef.current,
          isHardwareGpu: clientGpu.isHardwareGpu,
        });
        const poolSize = fallbackBudget.ringBufferSize;
        const chunkFrameCount = fallbackBudget.chunkFrameCount;
        const fallbackJpegQuality = getExportMjpegQuality(dimensions.width, dimensions.height);

        const fallbackAbort = new AbortController();
        abortControllerRef.current = fallbackAbort;
        const streamMeta = await startStreamSession({
          inputKind: 'mjpeg',
          segmentCount: 1,
          signal: fallbackAbort.signal,
        });

        let surfaces = Array.from({ length: poolSize }, () =>
          createExportCanvasSurface(dimensions.width, dimensions.height, exportGpuAcceleration)
        );
        const slotPromises: Array<Promise<void> | null> = new Array(poolSize).fill(null);
        let batchBuffers: Array<Uint8Array | null> = new Array(chunkFrameCount).fill(null);
        let batchStartFrame = 0;
        let batchFilled = 0;
        let chunkSeq = 0;
        let totalStreamedBytes = 0;
        let inFlightUpload: Promise<void> = Promise.resolve();
        let fallbackSucceeded = false;
        const tracker = createInitializedTracker();
        const yieldInterval = fps === 60 ? 12 : 6;

        const flushMainThreadBatch = async (frameCountInBatch: number) => {
          if (frameCountInBatch <= 0) return;
          // Wait for any in-flight surface JPEG encodes in this batch before copying
          await Promise.all(slotPromises.filter((p): p is Promise<void> => p !== null));
          for (let s = 0; s < slotPromises.length; s++) slotPromises[s] = null;

          let totalBytes = 0;
          for (let i = 0; i < frameCountInBatch; i++) {
            const part = batchBuffers[i];
            if (part) totalBytes += part.byteLength;
          }
          const merged = new Uint8Array(totalBytes);
          let offset = 0;
          for (let i = 0; i < frameCountInBatch; i++) {
            const part = batchBuffers[i];
            if (part) {
              merged.set(part, offset);
              offset += part.byteLength;
            }
          }
          // Release batch references immediately so GC can reclaim frame buffers
          batchBuffers = new Array(chunkFrameCount).fill(null);
          batchFilled = 0;

          if (totalBytes === 0) return;

          // Backpressure: wait for previous chunk upload before launching the next one
          await inFlightUpload;
          const seq = chunkSeq++;
          totalStreamedBytes += totalBytes;
          inFlightUpload = uploadStreamChunk({
            sessionId: streamMeta.sessionId,
            segmentIndex: 0,
            chunkSeq: seq,
            buffer: merged.buffer,
            signal: fallbackAbort.signal,
          }).then(async (latestMem) => {
            const paceRes = await paceExportMemoryBetweenChunks({
              sensitivity: guardSensitivity,
              baseYieldPauseMs: fallbackBudget.yieldPauseMs,
              serverMemory: latestMem,
              pollServerMemory: () => fetchServerMemorySnapshot(fallbackAbort.signal),
              maxCooldownMs: 2500,
              signal: fallbackAbort.signal,
            });
            if (paceRes.latestServerMemory) {
              serverMemoryRef.current = paceRes.latestServerMemory;
              setServerMemory(paceRes.latestServerMemory);
            }
            if (paceRes.throttledByCeiling) {
              setMemoryPauseCount((c) => c + 1);
            }
          });
          if (fallbackBudget.maxInFlightChunks === 0) {
            await inFlightUpload;
          }
        };

        pushDiagnostic({
          level: 'info',
          phase: 'render',
          frameIndex: 0,
          totalFrames,
          frameTimestampSec: runClipStart,
          audioPlayheadSec: Math.min(runClipStart, decodedAudioDurationSec),
          workerLabel: 'Main',
          message: `${runTag}Main-thread ${poolSize}× live-streaming renderer → ${streamMeta.encoder} (${chunkFrameCount}-frame bursts · bounded RAM)`,
        });

        try {
          for (let frameIdx = 0; frameIdx < totalFrames; frameIdx++) {
            if (cancelledRef.current) return null;

            const tSec = runClipStart + frameIdx / fps;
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
              config: effectiveExportConfig,
              palette,
              peakCaps: tracker.peakCaps,
              sampleRate,
              backgroundImage,
              cues,
            });

            if (upscaledPlatesForMainThread.length > 0) {
              compositeUpscaledKeyframePlate({
                ctx: activeSurface.ctx,
                width: dimensions.width,
                height: dimensions.height,
                keyframes: upscaledPlatesForMainThread,
                timeSec: tSec,
                compositeMode: aiUpscaleSettings.compositeMode,
                blendStrength: aiUpscaleSettings.blendStrength,
                beatBoost: metrics.beatPulse,
              });
            }

            renderLyricsOverlay(
              activeSurface.ctx,
              dimensions.width,
              dimensions.height,
              tSec,
              cues,
              metrics,
              effectiveExportConfig,
              palette
            );

            applyScreenWideBeatPulseOverlay(
              activeSurface.ctx,
              dimensions.width,
              dimensions.height,
              metrics,
              effectiveExportConfig,
              tracker.peakCaps
            );

            const localIdx = frameIdx - batchStartFrame;
            const currentBatch = batchBuffers;
            slotPromises[slot] = encodeSurfaceToJpegBlob(
              activeSurface.surface,
              fallbackJpegQuality
            )
              .then((blob) => blob.arrayBuffer())
              .then((buf) => {
                currentBatch[localIdx] = new Uint8Array(buf);
              });
            batchFilled += 1;

            if (batchFilled >= chunkFrameCount) {
              await flushMainThreadBatch(batchFilled);
              batchStartFrame = frameIdx + 1;
            }

            // Periodically recycle main-thread canvas surfaces & effect caches so long exports stay flat in RAM
            if (
              frameIdx > 0 &&
              (frameIdx + 1) % fallbackBudget.workerRecycleFrames === 0 &&
              frameIdx < totalFrames - 1
            ) {
              if (batchFilled > 0) {
                await flushMainThreadBatch(batchFilled);
                batchStartFrame = frameIdx + 1;
              }
              await inFlightUpload;
              releaseVisualizerEffectBuffers(tracker.peakCaps);
              flushAllRenderPerfCaches();
              clearVisualizerWrapTextCache();
              for (const s of surfaces) {
                releaseCanvasSurface(s.surface);
              }
              surfaces = Array.from({ length: poolSize }, () =>
                createExportCanvasSurface(dimensions.width, dimensions.height, exportGpuAcceleration)
              );
              setWorkerRecycleCount((c) => c + 1);
            }

            if (frameIdx % yieldInterval === 0 || frameIdx === totalFrames - 1) {
              const doneCount = frameIdx + 1;
              recordFrameDiagnosticSample({
                completedTotal: doneCount,
                totalFrames,
                frameIndex: frameIdx,
                frameTimestampSec: tSec,
                audioPlayheadSec: Math.min(tSec, decodedAudioDurationSec),
                workerLabel: 'Main',
                forceLog: frameIdx === totalFrames - 1,
              });
              setFrameProgress({ current: doneCount, total: totalFrames });
              setElapsedRenderSec(Math.max(0, (performance.now() - renderStartMsRef.current) / 1000));
              await yieldToEventLoop();
            }
          }

          if (batchFilled > 0) {
            await flushMainThreadBatch(batchFilled);
          }
          await inFlightUpload;
          if (cancelledRef.current) return null;

          await markStreamSegmentDone({
            sessionId: streamMeta.sessionId,
            segmentIndex: 0,
            signal: fallbackAbort.signal,
          });
          fallbackSucceeded = true;
        } finally {
          releaseVisualizerEffectBuffers(tracker.peakCaps);
          for (const s of surfaces) {
            releaseCanvasSurface(s.surface);
          }
          if (!fallbackSucceeded) {
            fallbackAbort.abort();
            abortActiveStreamSession();
          }
        }

        if (cancelledRef.current) return null;

        return {
          kind: 'stream-session',
          sessionId: streamMeta.sessionId,
          inputKind: 'mjpeg',
          liveEncoderCount: streamMeta.liveEncoderCount,
          encoder: streamMeta.encoder,
          uploadedBytes: totalStreamedBytes,
        };
      };

      // 2A. Preferred Path: Parallel Multi-Worker Hardware WebCodecs GPU VideoEncoder
      // Saturates RTX 40-series dual NVENC engines + GPU rasterization with live streaming chunks
      if (selectedPipeline === 'webcodecs-parallel' && activeProbe && !cancelledRef.current) {
        setIsWebCodecsStageActive(true);
        setActiveEncodeCodec(activeProbe.codec);
        try {
          uploadField = await runParallelGpuWorkers('webcodecs', activeProbe);
        } catch (workerErr) {
          if (cancelledRef.current) return;
          const errMessage = workerErr instanceof Error ? workerErr.message : String(workerErr);
          // Hardware VideoEncoder rejected, stalled, truncated, or Workers are unavailable:
          // Route directly into the bounded-RAM Server GPU/CPU live-streaming MJPEG pipeline
          // (never buffer the full multi-GB encoded video bitstream in main-thread JS memory).
          console.warn(
            'Hardware WebCodecs GPU encoder unavailable or interrupted; switching to bounded-RAM Server MJPEG streaming pipeline:',
            workerErr
          );
          pushDiagnostic({
            level: 'warn',
            phase: 'fallback',
            frameIndex: lastProgressFrameRef.current,
            totalFrames,
            frameTimestampSec: lastFrameTimestampSecRef.current,
            audioPlayheadSec: lastAudioPlayheadSecRef.current,
            message: `WebCodecs GPU switched to bounded-RAM Server MJPEG stream (${errMessage})`,
          });
          uploadField = null;
        } finally {
          setIsWebCodecsStageActive(false);
        }
      }

      // 2B / 2C. Server GPU / CPU Live-Streaming MJPEG Pipeline
      if (!uploadField && !cancelledRef.current) {
        uploadField = await renderMjpegFramesForServer();
      }

      if (cancelledRef.current || !uploadField) return;

      const postExportToServer = async (
        field: ExportUploadPayload,
        signal: AbortSignal
      ): Promise<Response> => {
        if (field.kind === 'stream-session') {
          return finishStreamSession({ sessionId: field.sessionId, signal });
        }

        const formData = new FormData();
        if (field.kind === 'bitstream') {
          formData.append(
            'bitstream',
            field.blob,
            field.codec === 'hevc' ? 'video.h265' : 'video.h264'
          );
          formData.append('bitstreamCodec', field.codec);
        } else {
          formData.append('frames', field.blob, 'frames.mjpeg');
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
        formData.append('clipStart', String(runClipStart));
        formData.append('clipDuration', String(runClipDuration));
        formData.append('filename', trackTitle || 'trgvc-clip');

        return fetch('/api/export/mp4', {
          method: 'POST',
          body: formData,
          signal,
        });
      };

      // 3. Finalize live-encoded stream (lossless concat + audio sync) or legacy monolithic upload
      setElapsedRenderSec(Math.max(0, (performance.now() - renderStartMsRef.current) / 1000));
      encodeStartMsRef.current = performance.now();
      setElapsedEncodeSec(0);
      setStallState(INITIAL_PIPELINE_STALL_STATE);
      setStatus('encoding');
      pushDiagnostic({
        level: 'info',
        phase: 'encode',
        frameIndex: totalFrames,
        totalFrames,
        frameTimestampSec: runClipEnd,
        audioPlayheadSec: Math.min(runClipEnd, decodedAudioDurationSec),
        workerLabel: 'Server',
        message:
          uploadField.kind === 'stream-session'
            ? `${runTag}Finalizing live-streamed ${uploadField.inputKind === 'bitstream' ? (uploadField.codec ?? 'hevc').toUpperCase() : uploadField.encoder} segments (${formatExportFileSize(uploadField.uploadedBytes)} streamed) — lossless concat + audio sync`
            : uploadField.kind === 'bitstream'
              ? `${runTag}Uploading ${formatExportFileSize(uploadField.blob.size)} ${uploadField.codec.toUpperCase()} bitstream for container remux + audio sync`
              : `${runTag}Uploading ${formatExportFileSize(uploadField.blob.size)} frame stream (${totalFrames} frames) for server CBR encode`,
      });
      let controller = new AbortController();
      abortControllerRef.current = controller;

      let response = await postExportToServer(uploadField, controller.signal);

      // Automatic full-clip recovery: if server ffprobe rejected a truncated/malformed client
      // WebCodecs bitstream (HTTP 422 BITSTREAM_INCOMPLETE), re-render cleanly via live-streamed
      // Server GPU/CPU MJPEG so the user never receives a truncated clip.
      const isUploadedBitstream =
        uploadField.kind === 'bitstream' ||
        (uploadField.kind === 'stream-session' && uploadField.inputKind === 'bitstream');
      if (!response.ok && isUploadedBitstream && response.status === 422) {
        let rejectCode: string | undefined;
        let rejectReason: string | undefined;
        try {
          const payload = (await response.json()) as { code?: string; reason?: string };
          rejectCode = payload.code;
          rejectReason = payload.reason;
        } catch {
          // Proceed with recovery regardless
        }
        if (rejectCode === 'BITSTREAM_INCOMPLETE' || response.status === 422) {
          console.warn(
            'Server rejected incomplete WebCodecs bitstream; transparently retrying with live Server GPU/CPU MJPEG pipeline.',
            { rejectCode, rejectReason }
          );
          pushDiagnostic({
            level: 'warn',
            phase: 'fallback',
            workerLabel: 'Server',
            message: `Server rejected incomplete GPU bitstream (${rejectReason ?? 'duration/frame mismatch'}); auto-retrying via live Server MJPEG pipeline`,
          });
          if (cancelledRef.current) return;
          setStatus('rendering');
          const fallbackStream = await renderMjpegFramesForServer();
          if (cancelledRef.current || !fallbackStream) return;
          uploadField = fallbackStream;
          setElapsedRenderSec(Math.max(0, (performance.now() - renderStartMsRef.current) / 1000));
          encodeStartMsRef.current = performance.now();
          setElapsedEncodeSec(0);
          setStatus('encoding');
          pushDiagnostic({
            level: 'info',
            phase: 'encode',
            frameIndex: totalFrames,
            totalFrames,
            frameTimestampSec: runClipEnd,
            audioPlayheadSec: Math.min(runClipEnd, decodedAudioDurationSec),
            workerLabel: 'Server',
            message:
              uploadField.kind === 'stream-session'
                ? `${runTag}Finalizing live-streamed fallback ${uploadField.encoder} segments (${formatExportFileSize(uploadField.uploadedBytes)} streamed)`
                : `${runTag}Uploading fallback MJPEG stream for server encode`,
          });
          controller = new AbortController();
          abortControllerRef.current = controller;
          response = await postExportToServer(uploadField, controller.signal);
        }
      }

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

      const contentType = response.headers.get('content-type') || '';
      let codecHeader = response.headers.get('X-Video-Codec') ?? 'hevc';
      let encoderUsed = response.headers.get('X-Video-Encoder') ?? 'libx265';
      let gpuUsed = response.headers.get('X-Gpu-Accelerated') === 'true';
      let audioMode = response.headers.get('X-Audio-Mode') ?? (isVideoOnly ? 'none' : exportAudioQuality);
      let audioMastered = response.headers.get('X-Audio-Mastered') === 'true';
      let exportedFps = Number(response.headers.get('X-Export-Fps')) || fps;
      let exportedBitrateMbps =
        Number(response.headers.get('X-Video-Bitrate-Mbps')) ||
        Math.round(dimensions.videoBitsPerSecond / 1_000_000);
      let finalDownloadUrl = '';
      let finalPreviewUrl = '';
      let finalSizeBytes = 0;

      if (contentType.includes('application/json')) {
        // Zero-RAM disk-backed delivery: never buffers multi-GB finished video into Chromium renderer RAM
        const payload = (await response.json()) as {
          downloadUrl: string;
          previewUrl?: string;
          sizeBytes: number;
          codec?: string;
          encoder?: string;
          gpuUsed?: boolean;
          audioMode?: string;
          audioMastered?: boolean;
          fps?: number;
          bitrateMbps?: number;
        };
        if (cancelledRef.current) return;
        finalDownloadUrl = payload.downloadUrl;
        finalPreviewUrl = payload.previewUrl || payload.downloadUrl;
        finalSizeBytes = Number(payload.sizeBytes) || 0;
        if (payload.codec) codecHeader = payload.codec;
        if (payload.encoder) encoderUsed = payload.encoder;
        if (typeof payload.gpuUsed === 'boolean') gpuUsed = payload.gpuUsed;
        if (payload.audioMode) audioMode = payload.audioMode;
        if (typeof payload.audioMastered === 'boolean') audioMastered = payload.audioMastered;
        if (payload.fps) exportedFps = payload.fps;
        if (payload.bitrateMbps) exportedBitrateMbps = payload.bitrateMbps;
      } else {
        const outBlob = await response.blob();
        if (cancelledRef.current) return;

        const typedOutBlob =
          outBlob.type === activeVideoSpec.mimeType
            ? outBlob
            : new Blob([outBlob], { type: activeVideoSpec.mimeType });

        finalDownloadUrl = URL.createObjectURL(typedOutBlob);
        finalPreviewUrl = finalDownloadUrl;
        finalSizeBytes = typedOutBlob.size;
      }

      setExportedBytes(finalSizeBytes);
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
        isPreviewExport: isPreviewRun,
        windowStartSec: runClipStart,
        windowEndSec: runClipEnd,
        aiUpscaledKeyframes:
          upscaledKeyframeAssets.length > 0 ? upscaledKeyframeAssets.length : undefined,
        aiUpscaleModel: upscaledModelUsed,
      });
      setDownloadUrl((prev) => {
        revokeBlobUrlIfNeeded(prev);
        return finalDownloadUrl;
      });
      setPreviewMediaUrl((prev) => {
        revokeBlobUrlIfNeeded(prev);
        return finalPreviewUrl;
      });
      pushDiagnostic({
        level: 'success',
        phase: 'done',
        frameIndex: totalFrames,
        totalFrames,
        frameTimestampSec: runClipEnd,
        audioPlayheadSec: Math.min(runClipEnd, decodedAudioDurationSec),
        workerLabel: encoderUsed,
        message: `${runTag}Verified & finalized ${formatExportFileSize(finalSizeBytes)} (${exportedFps} fps · ${exportedBitrateMbps} Mbps CBR · audio ${audioMode})`,
      });
      setStatus('done');
    } catch (err) {
      if (cancelledRef.current || (err instanceof DOMException && err.name === 'AbortError')) {
        return;
      }
      const message =
        err instanceof Error
          ? err.message
          : `Failed to export clip as .${activeVideoSpec.extension}.`;
      pushDiagnostic({
        level: 'error',
        phase: 'error',
        frameIndex: lastProgressFrameRef.current,
        totalFrames: activeTotalFrames,
        frameTimestampSec: lastFrameTimestampSecRef.current,
        audioPlayheadSec: lastAudioPlayheadSecRef.current,
        message,
      });
      setStatus('error');
      setErrorMessage(message);
    } finally {
      abortControllerRef.current = null;
      stallFallbackRejectRef.current = null;
      setIsWebCodecsStageActive(false);
      keepaliveRef.current?.release();
      clearExportInProgress();
    }
  };

  const audioModeText =
    isVideoOnly || videoFormat === 'gif-hq'
      ? 'Muted (Video Only)'
      : videoFormat === 'webm-vp9'
        ? 'Opus 256 kbps'
        : videoFormat === 'mov-studio' || videoFormat === 'mov-prores'
          ? '24-bit Uncompressed PCM'
          : videoFormat === 'mkv-hevc'
            ? 'Lossless FLAC'
            : videoFormat === 'ts-mpeg'
              ? 'AAC 256 kbps (MPEG-TS)'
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
      className="fixed inset-0 z-50 bg-[#020408]/88 backdrop-blur-md flex items-center justify-center p-2.5 sm:p-4"
    >
      <div
        data-testid="export-modal-shell"
        className="w-[96vw] max-w-[1320px] max-h-[94vh] flex flex-col rounded-xl bg-[#0e1118] border border-[rgba(234,241,255,0.14)] shadow-2xl overflow-hidden"
      >
        {/* TOP HEADER BAR: Title + Integrated Export Content Mode Switch + Close */}
        <div className="px-4 py-2.5 border-b border-[rgba(234,241,255,0.1)] bg-[#090b10] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            {isAudioOnly ? (
              <Headphones className="w-4 h-4 text-[#00d8ff] shrink-0" aria-hidden="true" />
            ) : (
              <Film className="w-4 h-4 text-[#00d8ff] shrink-0" aria-hidden="true" />
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 id="export-modal-title" className="text-[13.5px] font-semibold text-[#f5f5f8] tracking-tight">
                  Export Media Studio
                </h2>
                <span className="hidden xl:inline text-[11px] text-[#7e879c]">
                  · Wide Render &amp; Delivery Console
                </span>
              </div>
            </div>
          </div>

          {/* Integrated Export Stream Mode Switcher (or Video NLE Sequence Badge) */}
          {videoExportJob ? (
            <div
              data-testid="export-video-nle-header-badge"
              className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-[#0d1929] border border-[#2d8ceb]/55 text-[11.5px] font-semibold text-[#e6f2ff]"
            >
              <Layers className="w-3.5 h-3.5 text-[#2d8ceb] shrink-0" aria-hidden="true" />
              <span>Video NLE Sequence · {videoExportJob.sequenceName}</span>
            </div>
          ) : (
            <div
              role="group"
              aria-label="Export Content"
              className="grid grid-cols-3 gap-1 bg-[#05070b] p-0.5 rounded-lg border border-[rgba(234,241,255,0.11)]"
            >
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
                    className={`inline-flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-md text-[11.5px] font-semibold transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#172030] text-[#f5f5f8] border border-[#00d8ff]/55'
                        : 'text-[#9aa3b5] hover:text-[#f5f5f8] border border-transparent'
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
          )}

          <div className="flex items-center gap-2 shrink-0">
            {!videoExportJob && hasAudioMastering && (
              <div
                data-testid="export-mastering-notice"
                title={`Pro Audio Editor mastering: ${summarizeAudioMaster(config.audioMaster)}`}
                className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#00d8ff]/8 border border-[#00d8ff]/30 text-[11px] text-[#d6dce8] max-w-[240px]"
              >
                <Sliders className="w-3 h-3 text-[#00d8ff] shrink-0" aria-hidden="true" />
                <span className="truncate">
                  Master: <strong className="text-[#f5f5f8] font-medium">{summarizeAudioMaster(config.audioMaster)}</strong>
                </span>
              </div>
            )}
            <button
              type="button"
              onClick={() => {
                cancelActiveExport();
                onClearVideoExportJob?.();
                onClose();
              }}
              aria-label="Close export modal"
              className="p-1.5 text-[#a0a5b4] hover:text-[#f5f5f8] rounded-md hover:bg-white/8 transition-colors"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {videoExportJob ? (
          <VideoSequenceExportView
            job={videoExportJob}
            capabilities={capabilities}
            exportGpuAcceleration={exportGpuAcceleration}
            onChangeGpuAcceleration={onChangeGpuAcceleration}
            gpuUtilizationMode={gpuUtilizationMode}
            onChangeGpuUtilizationMode={(mode) => {
              setGpuUtilizationMode(mode);
              saveGpuUtilizationMode(mode);
            }}
            guardSensitivity={guardSensitivity}
            onChangeGuardSensitivity={(level) => {
              setGuardSensitivity(level);
              saveGuardSensitivity(level);
            }}
            serverMemory={serverMemory}
            onSwitchToAudioVisualizer={() => onClearVideoExportJob?.()}
            onClose={() => {
              onClearVideoExportJob?.();
              onClose();
            }}
            onExportingChange={onExportingChange}
          />
        ) : (
        <>
        {/* WIDE 3-COLUMN STUDIO BODY (All essential controls + live telemetry visible simultaneously) */}
        <div
          data-testid="export-wide-grid"
          className="flex-1 min-h-0 overflow-y-auto lg:overflow-hidden studio-scroll grid grid-cols-1 lg:grid-cols-12"
        >
          {/* COLUMN 1: FORMAT, RESOLUTION, FPS & CLIP RANGE */}
          <div className="lg:col-span-4 p-4 space-y-3 lg:overflow-y-auto studio-scroll lg:border-r border-[rgba(234,241,255,0.09)]">
            {/* Format Selector */}
            {isAudioOnly ? (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-mono uppercase tracking-wider text-[#9aa3b5]">
                    Audio Export Format
                  </span>
                  <span className="text-[10.5px] text-[#7c8599]">Est. encode time</span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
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
                        className={`p-2 rounded-md border text-left transition-colors ${
                          active
                            ? 'bg-[#141c2b] border-[#00d8ff] text-[#f5f5f8]'
                            : 'bg-[#07090e] border-[rgba(234,241,255,0.1)] text-[#a0a5b4] hover:border-[rgba(234,241,255,0.22)] hover:text-[#f5f5f8]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="text-[11.5px] font-semibold text-[#f5f5f8] truncate">{fmt.label}</span>
                          <span className="text-[10px] font-mono tabular-nums text-[#00d8ff] shrink-0">
                            {formatEtaDuration(fmtEst.estimatedTotalSec)}
                          </span>
                        </div>
                        <p className="text-[10.5px] text-[#8d96aa] mt-0.5 line-clamp-1" title={fmt.description}>
                          {fmt.description}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-mono uppercase tracking-wider text-[#9aa3b5]">
                    Video Format &amp; Codec
                  </span>
                  <span className="text-[10.5px] text-[#7c8599]">Est. render time</span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {EXPORT_VIDEO_FORMATS.map((fmt) => {
                    const active = videoFormat === fmt.id;
                    const fmtEst = estimateExportTiming({
                      totalFrames: plannedTotalFrames,
                      width: dimensions.width,
                      height: dimensions.height,
                      gpuAccelerated: exportGpuAcceleration,
                      hasWebCodecs:
                        fmt.supportsWebCodecsCopy &&
                        Boolean(webCodecsProbe) &&
                        (fmt.id === 'mp4-hevc' || webCodecsProbe?.codec === 'h264'),
                      hasServerGpu: Boolean(capabilities?.gpuAvailable),
                      streamMode,
                      videoFormat: fmt.id,
                      clipDurationSec: clipDuration,
                      hasAudioMastering,
                      aiUpscaleExtraSec: aiUpscaleOverheadSec,
                    });
                    return (
                      <button
                        key={fmt.id}
                        type="button"
                        disabled={isBusy}
                        data-testid={`export-video-format-${fmt.id}`}
                        aria-pressed={active}
                        onClick={() => setVideoFormat(fmt.id)}
                        className={`p-2 rounded-md border text-left transition-colors ${
                          active
                            ? 'bg-[#141c2b] border-[#00d8ff] text-[#f5f5f8]'
                            : 'bg-[#07090e] border-[rgba(234,241,255,0.1)] text-[#a0a5b4] hover:border-[rgba(234,241,255,0.22)] hover:text-[#f5f5f8]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="text-[11.5px] font-semibold text-[#f5f5f8] truncate">{fmt.label}</span>
                          <span className="text-[10px] font-mono tabular-nums text-[#00d8ff] shrink-0">
                            {formatMinutesHoursDuration(fmtEst.estimatedTotalSec)}
                          </span>
                        </div>
                        <p className="text-[10.5px] text-[#8d96aa] mt-0.5 line-clamp-1" title={fmt.description}>
                          {fmt.description}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Resolution + Frame Rate + Embedded Audio (Video Modes) */}
            {!isAudioOnly && (
              <>
                <div className="space-y-1.5 pt-2.5 border-t border-[rgba(234,241,255,0.08)]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-mono uppercase tracking-wider text-[#9aa3b5]">
                      Resolution
                    </span>
                    <span
                      data-testid="export-modal-resolution"
                      className="inline-flex items-center gap-1.5 font-mono tabular-nums text-[11px] text-[#f5f5f8] whitespace-nowrap"
                    >
                      {aiUpscaleSettings.enabled && (
                        <span
                          data-testid="export-ai-4k-badge"
                          className="inline-flex items-center gap-0.5 text-[10px] font-sans font-semibold text-[#00d8ff]"
                        >
                          <Sparkles className="w-2.5 h-2.5" aria-hidden="true" />
                          <span>AI 4K ·</span>
                        </span>
                      )}
                      <span>
                        {dimensions.width}×{dimensions.height} ({ratioMeta.label})
                      </span>
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-1 bg-[#07090e] p-1 rounded-md border border-[rgba(234,241,255,0.1)]">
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
                          className={`py-1 px-1.5 rounded text-[11.5px] font-medium transition-colors whitespace-nowrap ${
                            active
                              ? 'bg-[#181e2c] text-[#f5f5f8] border border-[#00d8ff]/45'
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
                    className="text-[10.5px] font-mono tabular-nums text-[#8d96aa] truncate"
                    title={`${dimensions.label} (${dimensions.qualityTag}) · ${targetBitrateLabel} · ${dimensions.totalPixels.toLocaleString()} px (${dimensions.megapixelsLabel}) · ${audioModeText}`}
                  >
                    {dimensions.qualityTag} · {targetBitrateLabel} · {dimensions.megapixelsLabel} · {audioModeText}
                  </p>
                </div>

                {/* Frame Rate & Embedded Audio Side-by-Side */}
                <div className="grid grid-cols-2 gap-2.5 pt-2.5 border-t border-[rgba(234,241,255,0.08)]">
                  <div className="space-y-1">
                    <span className="block text-[11px] font-mono uppercase tracking-wider text-[#9aa3b5]">
                      Frame Rate
                    </span>
                    <div className="grid grid-cols-2 gap-1 bg-[#07090e] p-0.5 rounded-md border border-[rgba(234,241,255,0.1)]">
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
                            className={`py-1 px-1.5 rounded text-[11px] font-mono tabular-nums font-medium transition-colors whitespace-nowrap ${
                              active
                                ? 'bg-[#181e2c] text-[#f5f5f8] border border-[#00d8ff]/45'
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
                    <div className="space-y-1">
                      <span className="inline-flex items-center gap-1 text-[11px] font-mono uppercase tracking-wider text-[#9aa3b5]">
                        <Volume2 className="w-3 h-3 text-[#00d8ff]" aria-hidden="true" />
                        <span>Audio Track</span>
                      </span>
                      <div className="grid grid-cols-2 gap-1 bg-[#07090e] p-0.5 rounded-md border border-[rgba(234,241,255,0.1)]">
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
                              className={`py-1 px-1.5 rounded text-[11px] font-medium transition-colors whitespace-nowrap ${
                                active
                                  ? 'bg-[#181e2c] text-[#f5f5f8] border border-[#00d8ff]/45'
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
              </>
            )}

            {/* Clip Range */}
            <div className="space-y-1.5 pt-2.5 border-t border-[rgba(234,241,255,0.08)]">
              <span className="block text-[11px] font-mono uppercase tracking-wider text-[#9aa3b5]">
                Clip Range
              </span>
              <div className="grid grid-cols-3 gap-1 bg-[#07090e] p-0.5 rounded-md border border-[rgba(234,241,255,0.1)]">
                <button
                  type="button"
                  disabled={isBusy}
                  data-testid="export-range-full"
                  aria-pressed={rangeMode === 'full'}
                  onClick={() => setRangeMode('full')}
                  className={`py-1.5 px-1.5 text-[11px] font-medium rounded transition-colors truncate ${
                    rangeMode === 'full'
                      ? 'bg-[#181e2c] text-[#f5f5f8] border border-[#00d8ff]/45'
                      : 'text-[#a0a5b4] hover:text-[#f5f5f8] border border-transparent'
                  }`}
                >
                  {resolvedTrim.isTrimmed
                    ? `Trim (${formatTimecode(resolvedTrim.trimmedDuration)})`
                    : `Full (${formatTimecode(duration)})`}
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  data-testid="export-range-custom"
                  aria-pressed={rangeMode === 'custom'}
                  onClick={() => setRangeMode('custom')}
                  className={`py-1.5 px-1.5 text-[11px] font-medium rounded transition-colors truncate ${
                    rangeMode === 'custom'
                      ? 'bg-[#181e2c] text-[#f5f5f8] border border-[#00d8ff]/45'
                      : 'text-[#a0a5b4] hover:text-[#f5f5f8] border border-transparent'
                  }`}
                >
                  Custom
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  data-testid="export-range-preview"
                  aria-pressed={rangeMode === 'preview'}
                  onClick={() => setRangeMode('preview')}
                  className={`inline-flex items-center justify-center gap-1 py-1.5 px-1.5 text-[11px] font-medium rounded transition-colors truncate ${
                    rangeMode === 'preview'
                      ? 'bg-[#00d8ff]/15 text-[#00d8ff] border border-[#00d8ff]/60'
                      : 'text-[#a0a5b4] hover:text-[#f5f5f8] border border-transparent'
                  }`}
                >
                  <PlayCircle className="w-3 h-3 shrink-0" aria-hidden="true" />
                  <span className="truncate">5s Test</span>
                </button>
              </div>

              {rangeMode === 'custom' && (
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <div>
                    <label htmlFor="export-start" className="block text-[10.5px] text-[#a0a5b4] mb-0.5">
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
                      className="w-full px-2 py-1 text-xs font-mono tabular-nums bg-[#07090e] border border-[rgba(234,241,255,0.12)] rounded text-[#f5f5f8] focus:outline-none focus:border-[#00d8ff]"
                    />
                  </div>
                  <div>
                    <label htmlFor="export-end" className="block text-[10.5px] text-[#a0a5b4] mb-0.5">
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
                      className="w-full px-2 py-1 text-xs font-mono tabular-nums bg-[#07090e] border border-[rgba(234,241,255,0.12)] rounded text-[#f5f5f8] focus:outline-none focus:border-[#00d8ff]"
                    />
                  </div>
                </div>
              )}

              {rangeMode === 'preview' && (
                <div
                  data-testid="export-preview-buffer-controls"
                  className="rounded-md bg-[#07090e] border border-[#00d8ff]/35 p-2.5 space-y-2 mt-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10.5px] text-[#c5cde0]">
                      {previewWindow.durationSec.toFixed(0)}s sync verification buffer
                    </span>
                    {firstLyricAnchor && (
                      <button
                        type="button"
                        disabled={isBusy}
                        data-testid="export-preview-lyric-anchor-btn"
                        onClick={() => setPreviewBufferStartSec(firstLyricAnchor.startSec)}
                        className="px-2 py-0.5 rounded text-[10px] font-medium bg-[#141a26] hover:bg-[#1c2537] border border-[#00d8ff]/40 text-[#00d8ff] transition-colors whitespace-nowrap shrink-0"
                      >
                        1st Lyric ({formatTimecode(firstLyricAnchor.startSec)})
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2 items-end">
                    <div>
                      <label htmlFor="export-preview-start" className="block text-[10px] text-[#a0a5b4] mb-0.5">
                        Start (sec)
                      </label>
                      <input
                        id="export-preview-start"
                        data-testid="export-preview-start-input"
                        type="number"
                        min={previewBoundMin}
                        max={Math.max(previewBoundMin, Number((previewBoundMax - previewWindow.durationSec).toFixed(2)))}
                        step={0.5}
                        disabled={isBusy}
                        value={previewWindow.startSec}
                        onChange={(e) => setPreviewBufferStartSec(Number(e.target.value))}
                        className="w-full px-2 py-1 text-xs font-mono tabular-nums bg-[#0b0e16] border border-[rgba(234,241,255,0.14)] rounded text-[#f5f5f8] focus:outline-none focus:border-[#00d8ff]"
                      />
                    </div>
                    <div className="px-2 py-1 rounded bg-[#0b0e16] border border-[rgba(234,241,255,0.09)] text-[11px] font-mono tabular-nums text-center">
                      <span data-testid="export-preview-window-readout" className="text-[#00d8ff] font-semibold">
                        {formatTimecode(previewWindow.startSec)}–{formatTimecode(previewWindow.endSec)}
                      </span>
                    </div>
                  </div>
                  {previewWindow.anchoredLyricText && (
                    <p data-testid="export-preview-lyric-snippet" className="text-[10.5px] text-[#9be8ff] truncate">
                      Lyric: &ldquo;{previewWindow.anchoredLyricText}&rdquo;
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* COLUMN 2: HARDWARE ENGINE, SAFE MODE, AI UPSCALE & DELIVERY OPTIMIZER */}
          <div className="lg:col-span-4 p-4 space-y-3 lg:overflow-y-auto studio-scroll lg:border-r border-[rgba(234,241,255,0.09)]">
            {!isAudioOnly ? (
              <>
                {/* GPU Acceleration */}
                <div className="p-2.5 rounded-md bg-[#07090e] border border-[rgba(234,241,255,0.1)] space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="export-gpu-switch"
                      className="inline-flex items-center gap-2 text-xs font-medium text-[#f5f5f8] cursor-pointer select-none"
                    >
                      <Cpu
                        className={`w-3.5 h-3.5 shrink-0 ${
                          exportGpuAcceleration && !isCpuOnlyVideoFormat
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
                      disabled={isBusy || isCpuOnlyVideoFormat}
                      onClick={() => onChangeGpuAcceleration(!exportGpuAcceleration)}
                      className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00d8ff] disabled:opacity-40 ${
                        exportGpuAcceleration && !isCpuOnlyVideoFormat
                          ? 'bg-[#00d8ff]/25 border-[#00d8ff]'
                          : 'bg-[#141821] border-[rgba(234,241,255,0.18)]'
                      }`}
                    >
                      <span
                        className={`inline-block h-3.5 w-3.5 rounded-full transition-transform ${
                          exportGpuAcceleration && !isCpuOnlyVideoFormat
                            ? 'translate-x-4 bg-[#00d8ff]'
                            : 'translate-x-0.5 bg-[#a0a5b4]'
                        }`}
                      />
                    </button>
                  </div>
                  <p data-testid="export-gpu-status" className="text-[10.5px] text-[#9aa3b5] leading-snug">
                    {videoFormat === 'webm-vp9'
                      ? 'WebM VP9 uses multi-threaded CPU libvpx-vp9 encoding with BT.709 color calibration.'
                      : videoFormat === 'mov-prores'
                        ? 'Apple ProRes 422 uses 10-bit 4:2:2 studio prores_ks encoding + 24-bit PCM audio.'
                        : videoFormat === 'gif-hq'
                          ? 'Animated GIF uses 2-pass adaptive 256-color palettegen with Floyd-Steinberg dithering.'
                          : exportGpuAcceleration
                            ? `${
                                clientGpu.isHardwareGpu && clientGpu.adapterName
                                  ? clientGpu.adapterName
                                  : clientGpu.hasOffscreenCanvas
                                    ? 'GPU OffscreenCanvas'
                                    : 'GPU 2D Canvas'
                              } · ${recommendedWorkers}× GPU Workers · ${
                                resolvedPipelineMode === 'webcodecs-parallel' && webCodecsProbe
                                  ? `WebCodecs (${webCodecsProbe.codec === 'hevc' ? 'HEVC' : 'H.264'})`
                                  : capabilities
                                    ? capabilities.label
                                    : 'Detecting encoder...'
                              }`
                            : 'CPU rendering & live-streamed multi-core software encoding.'}
                  </p>
                  {exportGpuAcceleration && !isCpuOnlyVideoFormat && (
                    <div className="space-y-1 pt-1">
                      <div
                        data-testid="export-gpu-engine-selector"
                        className="flex items-center justify-between gap-2"
                      >
                        <span className="text-[10px] text-[#8d96aa] shrink-0">Engine (~{estimatedVramMb} MB VRAM)</span>
                        <div className="grid grid-cols-3 gap-0.5 bg-[#0b0e16] p-0.5 rounded border border-[rgba(234,241,255,0.09)]">
                          {(
                            [
                              { id: 'auto', label: 'Auto', available: true, title: 'Automatically pick the fastest available GPU pipeline' },
                              {
                                id: 'webcodecs',
                                label: 'WebCodecs',
                                available: Boolean(webCodecsProbe),
                                title: webCodecsProbe
                                  ? `Direct browser hardware ${webCodecsProbe.codec === 'hevc' ? 'HEVC' : 'H.264'} VideoEncoder`
                                  : `Hardware WebCodecs unavailable at ${dimensions.width}×${dimensions.height} — falls back to Server GPU`,
                              },
                              {
                                id: 'server-nvenc',
                                label: 'Server GPU',
                                available: Boolean(capabilities?.gpuAvailable),
                                title: capabilities?.gpuAvailable
                                  ? `Parallel GPU OffscreenCanvas workers feeding ${capabilities.label}`
                                  : 'Uses parallel GPU canvas + multi-core server encode',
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
                                className={`px-1.5 py-0.5 rounded text-[10px] font-medium transition-colors whitespace-nowrap ${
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
                    </div>
                  )}

                  {/* GPU Utilization Mode: Balanced (~50%) vs Max GPU Turbo (100%) */}
                  {!isCpuOnlyVideoFormat && (
                    <div
                      data-testid="export-gpu-utilization-selector"
                      className="flex items-center justify-between gap-2 pt-1.5 border-t border-[rgba(234,241,255,0.07)]"
                    >
                      <span className="inline-flex items-center gap-1 text-[10px] text-[#cbd3e3] shrink-0">
                        <Flame className="w-3 h-3 text-amber-400" aria-hidden="true" />
                        <span>GPU Load</span>
                      </span>
                      <div
                        role="radiogroup"
                        aria-label="GPU Utilization Mode"
                        className="grid grid-cols-2 gap-0.5 bg-[#0b0e16] p-0.5 rounded border border-[rgba(234,241,255,0.09)]"
                      >
                        <button
                          type="button"
                          role="radio"
                          aria-checked={gpuUtilizationMode === 'balanced'}
                          disabled={isBusy}
                          data-testid="export-gpu-util-balanced"
                          title="Conservative GPU utilization (~50%) for background multitasking"
                          onClick={() => {
                            setGpuUtilizationMode('balanced');
                            saveGpuUtilizationMode('balanced');
                          }}
                          className={`px-2 py-0.5 rounded text-[10px] font-medium transition-colors whitespace-nowrap ${
                            gpuUtilizationMode === 'balanced'
                              ? 'bg-[#181e2c] text-[#00d8ff] border border-[#00d8ff]/45'
                              : 'text-[#a0a5b4] hover:text-[#f5f5f8] border border-transparent'
                          }`}
                        >
                          Balanced
                        </button>
                        <button
                          type="button"
                          role="radio"
                          aria-checked={gpuUtilizationMode === 'max-gpu'}
                          disabled={isBusy}
                          data-testid="export-gpu-util-max-gpu"
                          title="Saturate GPU render & hardware encode up to 100% while keeping RAM strictly bounded"
                          onClick={() => {
                            setGpuUtilizationMode('max-gpu');
                            saveGpuUtilizationMode('max-gpu');
                          }}
                          className={`px-2 py-0.5 rounded text-[10px] font-semibold transition-colors whitespace-nowrap ${
                            gpuUtilizationMode === 'max-gpu'
                              ? 'bg-amber-500/20 text-amber-200 border border-amber-400/55'
                              : 'text-[#a0a5b4] hover:text-[#f5f5f8] border border-transparent'
                          }`}
                        >
                          Max GPU (100%)
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* RAM & GPU Memory Guard — Manual Sensitivity + Hard RAM Ceiling (Full Quality Preserved) */}
                <div
                  data-testid="export-memory-guard-card"
                  className="p-2.5 rounded-md border border-emerald-400/25 bg-emerald-500/[0.045] space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#f5f5f8] select-none">
                      <ShieldCheck
                        className="w-3.5 h-3.5 shrink-0 text-emerald-400"
                        aria-hidden="true"
                      />
                      <span>RAM &amp; GPU Memory Guard</span>
                    </div>
                    <span className="text-[10px] font-mono tabular-nums text-emerald-300/95 shrink-0">
                      Limit {resourceBudget.systemRamCeilingPct}% RAM
                    </span>
                  </div>

                  {/* Manual Sensitivity Selector: Aggressive / Standard / Relaxed */}
                  <div
                    className="grid grid-cols-3 gap-1 bg-[#070a10] p-0.5 rounded border border-[rgba(234,241,255,0.12)]"
                    role="radiogroup"
                    aria-label="RAM and GPU Memory Guard sensitivity"
                  >
                    {MEMORY_GUARD_SENSITIVITY_ORDER.map((level) => {
                      const prof = MEMORY_GUARD_SENSITIVITY_PROFILES[level];
                      const active = guardSensitivity === level;
                      return (
                        <button
                          key={level}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          disabled={isBusy}
                          data-testid={`export-guard-sensitivity-${level}`}
                          title={prof.description}
                          onClick={() => {
                            setGuardSensitivity(level);
                            saveGuardSensitivity(level);
                            if (level === 'aggressive') {
                              setGpuPipelinePreference('server-nvenc');
                            }
                          }}
                          className={`py-1 px-1.5 rounded text-[10.5px] font-medium transition-colors whitespace-nowrap disabled:opacity-45 ${
                            active
                              ? level === 'aggressive'
                                ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/55'
                                : level === 'standard'
                                  ? 'bg-[#00d8ff]/15 text-[#8cecff] border border-[#00d8ff]/50'
                                  : 'bg-amber-500/15 text-amber-200 border border-amber-400/45'
                              : 'text-[#a0a5b4] hover:text-[#f5f5f8] border border-transparent'
                          }`}
                        >
                          {prof.label}
                        </button>
                      );
                    })}
                  </div>

                  <p
                    data-testid="export-guard-sensitivity-desc"
                    className="text-[10px] text-[#9aa3b5] leading-snug"
                  >
                    {activeGuardProfile.description}
                  </p>

                  {/* Live PC System RAM & Hard Ceiling Meter */}
                  {serverMemory && (
                    <div
                      data-testid="export-memory-guard-meter"
                      className="space-y-1 pt-0.5"
                    >
                      <div className="flex items-center justify-between gap-2 text-[10px] font-mono tabular-nums">
                        <span className="text-[#c5cde0]">
                          PC RAM: {(serverMemory.usedMb / 1024).toFixed(1)} /{' '}
                          {(serverMemory.totalMb / 1024).toFixed(1)} GB (
                          {Math.round(serverMemory.usedRatio * 100)}%)
                        </span>
                        <span
                          className={
                            resourceBudget.systemPressureLevel === 'critical'
                              ? 'text-rose-300'
                              : resourceBudget.systemPressureLevel === 'elevated'
                                ? 'text-amber-300'
                                : 'text-emerald-300/90'
                          }
                        >
                          {(serverMemory.freeMb / 1024).toFixed(1)} GB free
                        </span>
                      </div>
                      <div className="relative h-1.5 w-full rounded-full bg-[#090d14] border border-[rgba(234,241,255,0.1)] overflow-hidden">
                        <div
                          className={`h-full transition-all duration-300 ${
                            resourceBudget.systemPressureLevel === 'critical'
                              ? 'bg-rose-400'
                              : resourceBudget.systemPressureLevel === 'elevated'
                                ? 'bg-amber-400'
                                : 'bg-emerald-400'
                          }`}
                          style={{
                            width: `${Math.min(100, Math.max(4, Math.round(serverMemory.usedRatio * 100)))}%`,
                          }}
                        />
                        <div
                          aria-hidden="true"
                          title={`Memory Guard pause ceiling: ${resourceBudget.systemRamCeilingPct}%`}
                          className="absolute top-0 bottom-0 w-0.5 bg-[#f5f5f8]/80"
                          style={{ left: `${resourceBudget.systemRamCeilingPct}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {recoveredFromExportCrash && (
                    <div
                      data-testid="export-crash-recovery-notice"
                      className="text-[10px] text-amber-300/95 leading-snug border-l-2 border-amber-400/70 pl-2"
                    >
                      Crash recovery active: Aggressive Guard &amp; Server GPU/FFmpeg encoder engaged at full requested quality.
                    </div>
                  )}

                  <div
                    data-testid="export-memory-guard-budget"
                    className="flex items-center justify-between gap-2 text-[10px] font-mono tabular-nums text-emerald-300/95"
                  >
                    <span className="truncate">
                      {resourceBudget.maxWorkers}× worker · {resourceBudget.chunkFrameCount}f burst · recycle {resourceBudget.workerRecycleFrames}f
                    </span>
                    <span className="shrink-0">
                      {isBusy && (workerRecycleCount > 0 || memoryPauseCount > 0)
                        ? `Recycled ${workerRecycleCount}×${memoryPauseCount > 0 ? ` · Guard ${memoryPauseCount}×` : ''}`
                        : `~${resourceBudget.estimatedPeakBufferMb} MB peak`}
                    </span>
                  </div>

                  <div className="pt-1.5 border-t border-[rgba(234,241,255,0.08)] flex items-center justify-between gap-2">
                    <div
                      data-testid="export-gc-status"
                      className="text-[10px] text-[#98a1b5] truncate min-w-0 flex-1"
                    >
                      {lastGcReport ? (
                        <span className="text-emerald-300">{lastGcReport.summary}</span>
                      ) : (
                        (() => {
                          const stats = getOffscreenTextureRegistryStats();
                          return `Pre-flight GPU GC ready (${stats.textureCount} cached · ~${stats.estimatedVramMb.toFixed(1)} MB)`;
                        })()
                      )}
                    </div>
                    <button
                      type="button"
                      data-testid="export-purge-gpu-btn"
                      disabled={isBusy || isPurgingGpuCache}
                      onClick={async () => {
                        setIsPurgingGpuCache(true);
                        try {
                          const report = await prepareSafeExportGpuMemory({ yieldTicks: 2 });
                          setLastGcReport(report);
                        } finally {
                          setIsPurgingGpuCache(false);
                        }
                      }}
                      className="px-2 py-0.5 rounded bg-[#151b29] hover:bg-[#1e273b] border border-[rgba(234,241,255,0.16)] text-[10px] font-medium text-[#d6dff2] disabled:opacity-45 whitespace-nowrap shrink-0 transition-colors"
                    >
                      {isPurgingGpuCache ? 'Purging...' : 'Purge GPU Cache'}
                    </button>
                  </div>
                </div>

                {/* Automated 4K AI Keyframe Upscaling */}
                <ExportAiUpscaleSection
                  settings={aiUpscaleSettings}
                  onChangeSettings={setAiUpscaleSettings}
                  onToggleEnabled={handleToggleAiUpscale}
                  disabled={isBusy}
                  hasAudio={Boolean(audioBlob)}
                  targetDimensionsLabel={`${dimensions.width}×${dimensions.height}`}
                  plannedKeyframes={plannedKeyframes}
                  keyframeProgressItems={keyframeProgressItems}
                  isPreviewingKeyframe={isPreviewingKeyframe}
                  previewComparison={previewComparison}
                  previewError={previewKeyframeError}
                  onPreviewSingleKeyframe={() => void handlePreviewSingleKeyframe()}
                  onOpenApiKeySettings={onOpenApiKeySettings}
                />

                {/* Pro Audio/Video Delivery Optimizer */}
                <div
                  data-testid="export-av-optimizer-card"
                  className="p-2.5 rounded-md border border-[rgba(234,241,255,0.1)] bg-[#07090e] space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#f5f5f8]">
                      <Sliders className="w-3.5 h-3.5 text-[#00d8ff]" aria-hidden="true" />
                      <span>Delivery Presets &amp; Size Solver</span>
                    </div>
                    <button
                      type="button"
                      data-testid="export-av-optimizer-toggle"
                      disabled={isBusy}
                      onClick={() => setShowAvOptimizer((v) => !v)}
                      className="px-2 py-0.5 rounded text-[10px] font-mono bg-[#141821] hover:bg-[#1c2333] border border-[rgba(234,241,255,0.14)] text-[#00d8ff] transition-colors"
                    >
                      {showAvOptimizer ? 'Hide' : 'Open'}
                    </button>
                  </div>

                  {showAvOptimizer && (() => {
                    const clipLenSec = Math.max(1, clipEnd - clipStart);
                    const sizePlan = computeBitrateForTargetFileSizeMb(exportTargetMb, clipLenSec, 192);
                    const hwPlan = planHardwareEncodingOptimization({
                      width: dimensions.width,
                      height: dimensions.height,
                      fps: exportFps,
                      cpuCores: typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 8 : 8,
                      hasWebCodecs: Boolean(webCodecsProbe),
                      hasServerGpu: Boolean(capabilities?.gpuAvailable),
                      darkBackground: true,
                    });
                    const quickIds = ['yt-4k60', 'yt-1080p60', 'tiktok-hd60', 'discord-10mb', 'discord-50mb', 'broadcast-rec709'];
                    return (
                      <div data-testid="export-av-optimizer-body" className="space-y-2 pt-2 border-t border-[rgba(234,241,255,0.09)]">
                        <div className="grid grid-cols-3 gap-1">
                          {quickIds.map((id) => {
                            const prof = VIDEO_DELIVERY_PROFILES.find((p) => p.id === id);
                            if (!prof) return null;
                            return (
                              <button
                                key={id}
                                type="button"
                                disabled={isBusy}
                                data-testid={`export-quick-delivery-${id}`}
                                onClick={() => {
                                  onChangeResolution(prof.exportResolution);
                                  onChangeFps(prof.exportFps);
                                  if (prof.codec === 'hevc') setVideoFormat('mp4-hevc');
                                  else if (prof.codec === 'vp9') setVideoFormat('webm-vp9');
                                  else setVideoFormat('mp4-h264');
                                  if (prof.maxFileMb) setExportTargetMb(prof.maxFileMb);
                                }}
                                className="px-1.5 py-1 rounded bg-[#0c101a] hover:bg-[#141b2c] border border-[rgba(234,241,255,0.1)] hover:border-[#00d8ff]/45 text-left transition-colors"
                              >
                                <div className="text-[10.5px] font-medium text-[#f5f5f8] truncate">{prof.name}</div>
                                <div className="text-[9px] font-mono text-[#8d96aa] truncate">{prof.exportResolution.toUpperCase()} · {prof.exportFps}fps</div>
                              </button>
                            );
                          })}
                        </div>

                        <div className="p-2 rounded bg-[#0b0e16] border border-[rgba(234,241,255,0.09)] space-y-1">
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="text-[10px] font-mono uppercase text-[#8d96aa]">
                              Size Solver ({Math.round(clipLenSec)}s)
                            </span>
                            <div className="flex items-center gap-1">
                              {[10, 16, 50, 100].map((mb) => (
                                <button
                                  key={mb}
                                  type="button"
                                  onClick={() => setExportTargetMb(mb)}
                                  className={`px-1.5 py-0.5 rounded text-[9.5px] font-mono border ${
                                    exportTargetMb === mb
                                      ? 'bg-[#00d8ff]/20 border-[#00d8ff]/50 text-[#00d8ff]'
                                      : 'bg-[#111521] border-[rgba(234,241,255,0.1)] text-[#98a1b5]'
                                  }`}
                                >
                                  {mb}MB
                                </button>
                              ))}
                            </div>
                          </div>
                          <div className="flex items-center justify-between text-[10.5px] font-mono tabular-nums text-[#cbd3e3]">
                            <span>Bitrate: <strong className="text-[#00d8ff]">{sizePlan.videoBitrateMbps} Mbps</strong></span>
                            <span>Rec: <strong className="text-[#f5f5f8]">{sizePlan.recommendedResolution.toUpperCase()}</strong></span>
                          </div>
                          <p className="text-[9.5px] text-[#8d96aa] leading-snug">
                            Advisor: {hwPlan.recommendedWorkers}w · {hwPlan.ringBufferFrames}f buffer (~{hwPlan.estimatedFrameMemoryMb} MB) · Thermal: {hwPlan.thermalRisk}
                          </p>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              </>
            ) : (
              /* Audio-Only Mastering & Stem Details in Column 2 */
              <div className="space-y-3">
                <div className="p-3 rounded-md bg-[#07090e] border border-[rgba(234,241,255,0.1)] space-y-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#f5f5f8]">
                    <Headphones className="w-3.5 h-3.5 text-[#00d8ff]" aria-hidden="true" />
                    <span>Studio Audio Stem Specification</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-[11px] font-mono tabular-nums">
                    <div className="p-2 rounded bg-[#0c1018] border border-[rgba(234,241,255,0.08)]">
                      <span className="block text-[9.5px] uppercase text-[#7e879c]">Container</span>
                      <span className="text-[#f5f5f8] font-semibold">.{activeAudioSpec.extension.toUpperCase()}</span>
                    </div>
                    <div className="p-2 rounded bg-[#0c1018] border border-[rgba(234,241,255,0.08)]">
                      <span className="block text-[9.5px] uppercase text-[#7e879c]">Quality</span>
                      <span className="text-[#00d8ff] font-semibold">{activeAudioSpec.qualityLabel}</span>
                    </div>
                  </div>
                  <p className="text-[11px] text-[#9aa3b5] leading-relaxed">
                    {activeAudioSpec.description}
                  </p>
                </div>

                <div className="p-3 rounded-md bg-[#07090e] border border-[rgba(234,241,255,0.1)] space-y-1.5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#f5f5f8]">
                    <Sliders className="w-3.5 h-3.5 text-[#00d8ff]" aria-hidden="true" />
                    <span>Mastering DSP Chain</span>
                  </div>
                  <p className="text-[11px] text-[#9aa3b5] leading-snug">
                    {hasAudioMastering
                      ? summarizeAudioMaster(config.audioMaster)
                      : 'Direct bypass — source audio exported without additional EQ/limiter processing.'}
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* COLUMN 3: ALWAYS-VISIBLE LIVE EXPORT MONITOR, PREVIEW & DIAGNOSTICS */}
          <div
            data-testid="export-live-monitor"
            className="lg:col-span-4 p-4 space-y-3 bg-[#090c12] lg:overflow-y-auto studio-scroll flex flex-col"
          >
            {/* Output Timing & Spec Readout Strip */}
            <div
              data-testid="export-timing-summary"
              className="grid grid-cols-3 gap-2 p-2.5 rounded-md bg-[#06080d] border border-[rgba(234,241,255,0.12)] shrink-0"
            >
              <div className="min-w-0">
                <span className="block text-[9.5px] font-mono uppercase tracking-wider text-[#8d96aa]">
                  Length
                </span>
                <span
                  data-testid="export-output-length"
                  className="block text-[13px] font-mono tabular-nums font-semibold text-[#f5f5f8]"
                >
                  {outputRuntimeClock}
                </span>
                <span className="block text-[10px] text-[#7e879c] truncate">{outputRuntimeVerbose}</span>
              </div>

              <div className="border-l border-[rgba(234,241,255,0.09)] pl-2 min-w-0">
                <span className="inline-flex items-center gap-1 text-[9.5px] font-mono uppercase tracking-wider text-[#00d8ff]">
                  <Clock className="w-2.5 h-2.5" aria-hidden="true" />
                  <span>Est. Time</span>
                </span>
                <span
                  data-testid="export-estimated-duration"
                  className="block text-[13px] font-mono tabular-nums font-semibold text-[#00d8ff]"
                >
                  {estimatedRunVerbose}
                </span>
                <span className="block text-[10px] text-[#7e879c] truncate" title={exportEstimate.pipelineLabel}>
                  {exportEstimate.pipelineLabel}
                </span>
              </div>

              <div className="border-l border-[rgba(234,241,255,0.09)] pl-2 min-w-0">
                <span className="block text-[9.5px] font-mono uppercase tracking-wider text-[#8d96aa]">
                  Delivery
                </span>
                <span className="block text-[13px] font-mono tabular-nums font-semibold text-[#f5f5f8] truncate">
                  {isAudioOnly ? activeAudioSpec.shortLabel : activeVideoSpec.shortLabel}
                </span>
                <span
                  data-testid="export-max-limit"
                  className="block text-[10px] font-mono tabular-nums text-[#7e879c] truncate"
                >
                  {isAudioOnly
                    ? `Max ${maxUploadGb}GB · ${activeAudioSpec.qualityLabel}`
                    : `${targetBitrateLabel} · ${maxUploadGb}GB`}
                </span>
              </div>
            </div>

            {/* LIVE RENDER STATUS / PROGRESS / COMPLETION / ERROR DECK (Always in viewport) */}
            <div className="rounded-md bg-[#06080d] border border-[rgba(234,241,255,0.12)] p-3 space-y-2.5 shrink-0">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10.5px] font-mono uppercase tracking-wider text-[#9aa3b5]">
                  Live Export Monitor
                </span>
                <span className="text-[10.5px] font-mono tabular-nums text-[#00d8ff]">
                  {isBusy
                    ? `${liveProgress.progressPct}%`
                    : status === 'done'
                      ? 'COMPLETE'
                      : status === 'error'
                        ? 'ATTENTION'
                        : 'READY'}
                </span>
              </div>

              {isBusy ? (
                <div
                  className="space-y-2"
                  data-testid={
                    status === 'upscaling'
                      ? 'upscaling-status'
                      : status === 'rendering'
                        ? 'rendering-status'
                        : 'encoding-status'
                  }
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 text-[#f5f5f8] min-w-0">
                      <Loader2 className="w-3.5 h-3.5 text-[#00d8ff] animate-spin shrink-0" aria-hidden="true" />
                      <span className="truncate">
                        {activeRunMode === 'preview' ? '5s Preview · ' : ''}
                        {isAudioOnly
                          ? `Encoding ${activeAudioSpec.label}...`
                          : status === 'upscaling'
                            ? `AI 4K Keyframes (${upscaleProgress.completed}/${Math.max(1, upscaleProgress.total)})`
                            : status === 'rendering'
                              ? `Rendering ${exportFps}fps${activeWorkerCount > 1 ? ` · ${activeWorkerCount}×GPU` : ''} (${frameProgress.current}/${activeTotalFrames})`
                              : resolvedPipelineMode === 'webcodecs-parallel' && webCodecsProbe && exportGpuAcceleration
                                ? `Muxing .${activeVideoSpec.extension} (${activeEncodeCodec === 'hevc' ? 'H.265' : 'H.264'})...`
                                : `Finalizing ${activeVideoSpec.label}...`}
                      </span>
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0 font-mono tabular-nums">
                      <span data-testid="export-eta-remaining" className="text-[10.5px] text-[#a0a5b4]">
                        {liveProgress.remainingSec > 0
                          ? `${formatMinutesHoursDuration(liveProgress.remainingSec)} left`
                          : liveProgress.etaLabel}
                      </span>
                      <span data-testid="export-progress-percent" className="text-[#00d8ff] font-semibold">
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
                    className="h-2.5 rounded-full bg-white/10 overflow-hidden"
                  >
                    <div
                      className="h-full bg-gradient-to-r from-[#00d8ff] to-[#63e6ff] transition-[width] duration-200"
                      style={{ width: `${liveProgress.progressPct}%` }}
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 text-[10.5px] font-mono tabular-nums text-[#a0a5b4] bg-[#0b0e16] px-2 py-1.5 rounded border border-[rgba(234,241,255,0.08)]">
                    <div className="truncate">
                      <span className="text-[#7b8394]">Run </span>
                      <span data-testid="export-running-clock" className="text-[#f5f5f8]">
                        {elapsedClock}
                      </span>
                    </div>
                    <div className="text-center truncate">
                      <span className="text-[#7b8394]">Left </span>
                      <span className="text-[#00d8ff]">
                        {liveProgress.remainingSec > 0
                          ? formatMinutesHoursDuration(liveProgress.remainingSec)
                          : 'Finalizing'}
                      </span>
                    </div>
                    <div className="text-right truncate">
                      <span className="text-[#7b8394]">Tot </span>
                      <span className="text-[#f5f5f8]">
                        {formatMinutesHoursDuration(projectedTotalSec)}
                      </span>
                    </div>
                  </div>
                </div>
              ) : status === 'error' && errorMessage ? (
                <div
                  role="alert"
                  className="p-2.5 rounded bg-red-500/10 border border-red-500/30 text-xs text-red-200 space-y-2"
                >
                  <div className="flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" aria-hidden="true" />
                    <span className="leading-snug">{errorMessage}</span>
                  </div>
                  {aiUpscaleSettings.enabled && !isAudioOnly && (
                    <div className="flex flex-wrap items-center gap-1.5 pl-6">
                      <button
                        type="button"
                        data-testid="export-error-disable-ai-upscale-btn"
                        onClick={() => {
                          setAiUpscaleSettings((prev) => ({ ...prev, enabled: false }));
                          setErrorMessage(null);
                          setStatus('idle');
                        }}
                        className="px-2 py-1 rounded bg-red-500/20 hover:bg-red-500/30 border border-red-400/40 text-red-100 text-[10.5px] font-medium"
                      >
                        Disable AI 4K &amp; Retry
                      </button>
                      {onOpenApiKeySettings && (
                        <button
                          type="button"
                          onClick={onOpenApiKeySettings}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#141821] hover:bg-[#1c2333] border border-[rgba(234,241,255,0.18)] text-[#f5f5f8] text-[10.5px] font-medium"
                        >
                          <KeyRound className="w-3 h-3 text-[#00d8ff]" aria-hidden="true" />
                          <span>API Key</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ) : status === 'done' && downloadUrl && exportedSummary ? (
                exportedSummary.isPreviewExport ? (
                  <PreviewExportResultCard
                    mediaUrl={previewMediaUrl || downloadUrl}
                    downloadUrl={downloadUrl}
                    downloadFilename={downloadFilename}
                    streamMode={exportedSummary.streamMode}
                    formatLabel={exportedSummary.formatLabel}
                    extension={exportedSummary.extension}
                    windowStartSec={exportedSummary.windowStartSec ?? previewWindow.startSec}
                    windowEndSec={exportedSummary.windowEndSec ?? previewWindow.endSec}
                    exportedBytes={exportedBytes}
                    elapsedSec={totalElapsedSec}
                    fullClipDurationSec={fullClipDuration}
                    fps={exportedSummary.fps}
                    bitrateMbps={exportedSummary.bitrateMbps}
                    encoder={exportedSummary.encoder}
                    audioMode={exportedSummary.audioMode}
                    syncAudit={computePreviewSyncAudit(diagnosticEntries)}
                    onCommitFullExport={() => {
                      if (rangeMode === 'preview') setRangeMode('full');
                      void handleStartExport('full');
                    }}
                  />
                ) : (
                  <div
                    data-testid="export-done-banner"
                    className="p-2.5 rounded bg-emerald-500/10 border border-emerald-500/30 text-[11.5px] text-emerald-200 flex items-start gap-2"
                  >
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
                    <span className="leading-snug">
                      {exportedSummary.streamMode === 'audio-only' ? (
                        <>
                          Exported {exportedSummary.formatLabel}
                          {exportedSummary.audioMastered ? ' · Mastered' : ''} ·{' '}
                          {outputRuntimeVerbose} · {formatExportFileSize(exportedBytes)} (in{' '}
                          {formatMinutesHoursDuration(Math.max(1, totalElapsedSec))}). Ready to download.
                        </>
                      ) : (
                        <>
                          Exported {exportedSummary.formatLabel} ({exportedSummary.fps ?? exportFps} fps ·{' '}
                          {exportedSummary.bitrateMbps ? `${exportedSummary.bitrateMbps} Mbps · ` : ''}
                          {exportedSummary.encoder ?? 'hevc'}
                          {exportedSummary.gpuUsed ? ' GPU' : ''} · {formatExportFileSize(exportedBytes)} · ran{' '}
                          {formatMinutesHoursDuration(Math.max(1, totalElapsedSec))}). Ready to download.
                        </>
                      )}
                    </span>
                  </div>
                )
              ) : (
                /* Standby Pre-Flight Summary */
                <div className="space-y-2">
                  <div className="h-2 rounded-full bg-white/8 overflow-hidden">
                    <div className="h-full w-0 bg-[#00d8ff]" />
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 text-[10.5px] font-mono tabular-nums text-[#9aa3b5]">
                    <div className="px-2 py-1 rounded bg-[#0b0e16] border border-[rgba(234,241,255,0.07)] truncate">
                      <span className="text-[#737c90]">Output: </span>
                      <span className="text-[#f5f5f8]">
                        {isAudioOnly ? activeAudioSpec.shortLabel : `${dimensions.width}×${dimensions.height} @ ${exportFps}fps`}
                      </span>
                    </div>
                    <div className="px-2 py-1 rounded bg-[#0b0e16] border border-[rgba(234,241,255,0.07)] truncate">
                      <span className="text-[#737c90]">Frames: </span>
                      <span className="text-[#f5f5f8]">
                        {isAudioOnly ? 'Audio Stem' : plannedTotalFrames.toLocaleString()}
                      </span>
                    </div>
                  </div>
                  <p className="text-[11px] text-[#8d96aa] leading-snug">
                    Live render progress, frame counters, and sync telemetry stream here during export with zero scrolling.
                  </p>
                </div>
              )}
            </div>

            {/* Fast Render Preview Proxy (Video modes) */}
            {!isAudioOnly && (
              <div className="rounded-md bg-[#06080d] border border-[rgba(234,241,255,0.1)] p-2.5 space-y-2 shrink-0">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className="block text-[11.5px] font-medium text-[#f5f5f8]">
                      Fast Render Preview
                    </span>
                    <span className="block text-[10px] text-[#8d96aa] truncate">
                      {fastPreviewDims.width}×{fastPreviewDims.height} · {templateMeta.name} ·{' '}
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
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-medium border transition-colors whitespace-nowrap shrink-0 disabled:opacity-40 disabled:pointer-events-none ${
                      showFastPreview
                        ? 'bg-[#00d8ff]/15 border-[#00d8ff] text-[#00d8ff]'
                        : 'bg-[#0e121b] border-[rgba(234,241,255,0.12)] text-[#a0a5b4] hover:text-[#f5f5f8]'
                    }`}
                  >
                    <Eye className="w-3 h-3" aria-hidden="true" />
                    <span>{showFastPreview ? 'Hide' : 'Preview'}</span>
                  </button>
                </div>

                {showFastPreview && (
                  <div data-testid="export-preview-panel" className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-[10.5px] font-mono tabular-nums text-[#a0a5b4]">
                      <span className="truncate text-[#f5f5f8]">
                        {FAST_PREVIEW_SPEC.fps} fps · {formatTimecode(previewTimeSec)} / {formatTimecode(clipEnd)}
                      </span>
                      <button
                        type="button"
                        data-testid="export-preview-play-toggle"
                        aria-label={isPreviewPlaying ? 'Pause fast preview' : 'Play fast preview'}
                        onClick={() => setIsPreviewPlaying((v) => !v)}
                        className="p-1 rounded bg-[#141821] hover:bg-[#1b2130] text-[#f5f5f8] border border-[rgba(234,241,255,0.12)]"
                      >
                        {isPreviewPlaying ? (
                          <Pause className="w-3 h-3" aria-hidden="true" />
                        ) : (
                          <Play className="w-3 h-3" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                    <div className="relative flex items-center justify-center rounded bg-[#040508] border border-[rgba(234,241,255,0.08)] overflow-hidden min-h-[104px]">
                      <canvas
                        ref={previewCanvasRef}
                        data-testid="export-fast-preview-canvas"
                        width={fastPreviewDims.width}
                        height={fastPreviewDims.height}
                        className="block max-h-36 w-auto max-w-full"
                        style={{
                          aspectRatio: `${fastPreviewDims.width} / ${fastPreviewDims.height}`,
                        }}
                      />
                      {isPreviewPreparing && (
                        <div className="absolute inset-0 flex items-center justify-center bg-[#07090e]/80 text-xs text-[#a0a5b4] gap-2">
                          <Loader2 className="w-3.5 h-3.5 text-[#00d8ff] animate-spin" aria-hidden="true" />
                          <span>Preparing preview...</span>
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

            {/* Export Diagnostic Log (Renders inside monitor column when entries exist) */}
            <ExportDiagnosticPanel
              entries={diagnosticEntries}
              stallState={stallState}
              status={status}
              lastFrameTimestampSec={liveSyncMetrics.frameTimestampSec}
              lastAudioPlayheadSec={liveSyncMetrics.audioPlayheadSec}
              lastDriftMs={liveSyncMetrics.driftMs}
              currentRenderFps={liveSyncMetrics.renderFps}
              canFallbackToServer={isWebCodecsStageActive}
              onTriggerServerFallback={triggerManualServerFallback}
              onCancelExport={cancelActiveExport}
              summaryMeta={{
                resolution: `${dimensions.width}×${dimensions.height} (${ratioMeta.label})`,
                fps: exportFps,
                clipDurationSec: clipDuration,
                pipeline: exportEstimate.pipelineLabel,
              }}
            />
          </div>
        </div>

        {/* PINNED BOTTOM ACTION BAR */}
        <div className="px-4 py-2.5 border-t border-[rgba(234,241,255,0.1)] bg-[#090b10] flex items-center justify-between gap-3 shrink-0">
          <div className="hidden sm:flex items-center gap-2 text-[11px] font-mono tabular-nums text-[#8d96aa] min-w-0">
            <span className="truncate text-[#cbd3e3]" title={downloadFilename}>
              {downloadFilename}
            </span>
            <span className="text-[#566075] shrink-0" aria-hidden="true">·</span>
            <span className="text-[#00d8ff] whitespace-nowrap shrink-0">
              Est. {estimatedRunVerbose}
            </span>
          </div>
          <div className="flex items-center justify-end gap-2 ml-auto shrink-0">
            {isBusy ? (
              <button
                type="button"
                onClick={() => {
                  cancelActiveExport();
                  setActiveRunMode('full');
                  setStatus('idle');
                }}
                className="px-4 py-1.5 text-xs font-medium text-[#a0a5b4] hover:text-[#f5f5f8] border border-[rgba(234,241,255,0.14)] rounded-[5px] transition-colors whitespace-nowrap shrink-0"
              >
                Cancel Export
              </button>
            ) : status === 'done' && downloadUrl && exportedSummary?.isPreviewExport ? (
              <>
                <button
                  type="button"
                  onClick={() => void handleStartExport('preview')}
                  className="px-3 py-1.5 text-xs font-medium text-[#a0a5b4] hover:text-[#f5f5f8] transition-colors whitespace-nowrap shrink-0"
                >
                  Re-Run 5s Preview
                </button>
                <a
                  href={downloadUrl}
                  download={downloadFilename}
                  data-testid="download-export-link"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#d6dce8] bg-[#141821] hover:bg-[#1c2333] border border-[rgba(234,241,255,0.14)] rounded-[5px] transition-colors whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Save 5s .{(exportedSummary.extension).toUpperCase()}</span>
                </a>
                <button
                  type="button"
                  data-testid="footer-commit-full-btn"
                  onClick={() => {
                    if (rangeMode === 'preview') setRangeMode('full');
                    void handleStartExport('full');
                  }}
                  className="inline-flex items-center gap-2 px-4 py-1.5 text-xs font-bold text-[#07141d] bg-[#00d8ff] hover:bg-[#82e5ff] rounded-[5px] transition-colors whitespace-nowrap shrink-0"
                >
                  {isAudioOnly ? (
                    <Headphones className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <Film className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>Commit Full Export ({formatElapsedClock(fullClipDuration)})</span>
                </button>
              </>
            ) : status === 'done' && downloadUrl ? (
              <>
                <button
                  type="button"
                  onClick={() => void handleStartExport('full')}
                  className="px-3.5 py-1.5 text-xs font-medium text-[#a0a5b4] hover:text-[#f5f5f8] transition-colors whitespace-nowrap shrink-0"
                >
                  Re-Export
                </button>
                <a
                  href={downloadUrl}
                  download={downloadFilename}
                  data-testid="download-export-link"
                  className="inline-flex items-center gap-2 px-4 py-1.5 text-xs font-bold text-[#07141d] bg-[#00d8ff] hover:bg-[#82e5ff] rounded-[5px] transition-colors whitespace-nowrap shrink-0"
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
                  className="px-3.5 py-1.5 text-xs font-medium text-[#a0a5b4] hover:text-[#f5f5f8] transition-colors whitespace-nowrap shrink-0"
                >
                  Cancel
                </button>
                {rangeMode !== 'preview' && fullClipDuration > PREVIEW_EXPORT_BUFFER_SEC + 0.5 && (
                  <button
                    type="button"
                    data-testid="quick-preview-export-btn"
                    onClick={() => void handleStartExport('preview')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#00d8ff] bg-[#00d8ff]/10 hover:bg-[#00d8ff]/18 border border-[#00d8ff]/45 rounded-[5px] transition-colors whitespace-nowrap shrink-0"
                  >
                    <PlayCircle className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>5s Preview</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void handleStartExport()}
                  data-testid="start-export-btn"
                  className="inline-flex items-center gap-2 px-4 py-1.5 text-xs font-bold text-[#07141d] bg-[#00d8ff] hover:bg-[#82e5ff] rounded-[5px] transition-colors whitespace-nowrap shrink-0"
                >
                  {rangeMode === 'preview' ? (
                    <PlayCircle className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : isAudioOnly ? (
                    <Headphones className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <Film className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>
                    {rangeMode === 'preview'
                      ? `Run 5s Preview (${outputRuntimeClock})`
                      : isAudioOnly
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
        </>
        )}
      </div>
    </div>
  );
}
