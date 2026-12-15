import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Cpu,
  Download,
  Eye,
  Film,
  Flame,
  Headphones,
  Image as ImageIcon,
  KeyRound,
  Loader2,
  Pause,
  Play,
  PlayCircle,
  Sliders,
  Sparkles,
  Square,
  X,
} from 'lucide-react';
import { ASPECT_RATIOS, VISUALIZER_TEMPLATES } from '../constants/presets';
import { ExportFormatPanel } from './export-modal/ExportFormatPanel';
import { MemoryGuardPanel } from './export-modal/MemoryGuardPanel';
import { ExportDeliveryOptimizerCard } from './export-modal/ExportDeliveryOptimizerCard';
import { ExportSpecComplianceBar } from './export-modal/ExportSpecComplianceBar';
import { StillFrameExportView } from './export-modal/StillFrameExportView';
import { StudioModuleIcon } from './StudioModuleIcon';
import {
  EXPORT_STUDIO_TABS,
  resolveInitialExportStudioTab,
  type ExportStudioTabId,
} from '../utils/unifiedExportStudio';
import type {
  AspectRatioId,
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
  formatMinutesHoursDuration,
} from '../utils/exportEta';
import {
  buildMediaExportFilename,
  getAudioFormatSpec,
  getVideoFormatSpec,
} from '../utils/exportFormats';
import {
  formatBitrateMbps,
  getResolutionDimensions,
} from '../utils/exportResolution';
import {
  createBackgroundExportKeepalive,
  formatBackgroundExportTitle,
} from '../utils/backgroundExportKeepalive';
import {
  createExportCanvasSurface,
  createResilientJpegSurfaceEncoder,
  detectClientGpuStatus,
  getExportMjpegQuality,
  planParallelGpuExportSegments,
  probeClientWebCodecsEncoder,
  selectExportGpuPipelineMode,
  yieldToEventLoop,
  type ExportGpuPipelinePreference,
  type WebCodecsProbeResult,
} from '../utils/gpuAcceleration';
import {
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
  evaluateHeapPressure,
  evaluateSystemMemoryPressure,
  fetchServerMemorySnapshot,
  loadSavedGpuUtilizationMode,
  loadSavedGuardSensitivity,
  paceExportMemoryBetweenChunks,
  planBoundedWorkerBatches,
  planGpuWorkerStepDownLadder,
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
  flushLightweightRenderCaches,
} from '../utils/renderPerfCache';
import {
  prepareSafeExportGpuMemory,
  type SafeExportGcReport,
} from '../utils/safeExportGc';
import {
  applyPostLyricsVideoFade,
  applyScreenWideBeatPulseOverlay,
  clearVisualizerWrapTextCache,
  releaseAllVisualizerEffectBuffers,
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
import { sanitizeExportBaseName } from '../utils/exportOptimizer';

interface ExportModalProps {
  isOpen: boolean;
  /** When true, renders full-bleed inside the main TRGVC Studio workspace shell as the dedicated Export page */
  inlineMode?: boolean;
  initialStreamMode?: ExportStreamMode;
  activeStudioMode?: string;
  recoveredFromExportCrash?: boolean;
  videoExportJob?: VideoEditorExportJob | null;
  photoStudioStill?: {
    id: string;
    imageDataUrl: string;
    filename: string;
    width: number;
    height: number;
  } | null;
  onClearVideoExportJob?: () => void;
  onOpenVideoEditor?: () => void;
  onRequestLoadAudio?: () => void;
  onClose: () => void;
  duration: number;
  config: VisualizerConfig;
  cues: LyricCue[];
  audioBlob: Blob | null;
  audioFileName: string;
  backgroundImage: HTMLImageElement | null;
  onChangeAspectRatio?: (ratio: AspectRatioId) => void;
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
  inlineMode = false,
  initialStreamMode = 'both',
  activeStudioMode,
  recoveredFromExportCrash = false,
  videoExportJob = null,
  photoStudioStill = null,
  onClearVideoExportJob,
  onOpenVideoEditor,
  onRequestLoadAudio,
  onClose,
  duration,
  config,
  cues,
  audioBlob,
  audioFileName,
  backgroundImage,
  onChangeAspectRatio,
  onChangeResolution,
  onChangeFps,
  onChangeAudioQuality,
  onChangeGpuAcceleration,
  onPausePlayback,
  onExportingChange,
  onOpenApiKeySettings,
  onBeforeExportStart,
}: ExportModalProps) {
  const [activeTab, setActiveTab] = useState<ExportStudioTabId>(() =>
    photoStudioStill && !videoExportJob
      ? 'still-frame'
      : resolveInitialExportStudioTab({
          initialStreamMode,
          hasVideoExportJob: Boolean(videoExportJob),
          hasAudio: Boolean(audioBlob),
          activeStudioMode,
        })
  );
  const [directVideoJob, setDirectVideoJob] = useState<VideoEditorExportJob | null>(null);
  const [videoSequenceBusy, setVideoSequenceBusy] = useState<boolean>(false);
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
  const [customExportName, setCustomExportName] = useState<string>('');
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
  const lastSyncMetricsUiMsRef = useRef<number>(0);
  const lastServerMemoryUiMsRef = useRef<number>(0);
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
      const nextTab =
        photoStudioStill && !videoExportJob
          ? 'still-frame'
          : resolveInitialExportStudioTab({
              initialStreamMode,
              hasVideoExportJob: Boolean(videoExportJob),
              hasAudio: Boolean(audioBlob),
              activeStudioMode,
            });
      setActiveTab(nextTab);
      setStreamMode(
        nextTab === 'audio-master'
          ? 'audio-only'
          : initialStreamMode === 'video-only'
            ? 'video-only'
            : 'both'
      );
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
      lastSyncMetricsUiMsRef.current = 0;
      lastServerMemoryUiMsRef.current = 0;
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
  }, [
    isOpen,
    initialStreamMode,
    activeStudioMode,
    videoExportJob,
    audioBlob,
    duration,
    resolvedTrim.startSec,
    resolvedTrim.endSec,
  ]);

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
    (videoFormat === 'mp4-hevc' || videoFormat === 'mkv-hevc' || webCodecsProbe?.codec === 'h264');
  const resolvedPipelineMode = selectExportGpuPipelineMode({
    gpuAccelerated: exportGpuAcceleration && !isCpuOnlyVideoFormat,
    hasWebCodecs: webCodecsCompatibleWithFormat,
    serverBackend: isCpuOnlyVideoFormat ? null : (capabilities?.activeBackend ?? null),
    preference: gpuPipelinePreference,
  });
  const useWebCodecsEstimate = resolvedPipelineMode === 'webcodecs-parallel';
  const memoryTelemetry = detectSystemMemoryTelemetry();
  const effectiveHardwareGpu = clientGpu.isHardwareGpu || Boolean(capabilities?.gpuAvailable);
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
    isHardwareGpu: effectiveHardwareGpu,
    gpuUtilizationMode,
  });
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
  const effectiveExportTitle = customExportName.trim()
    ? sanitizeExportBaseName(customExportName, trackTitle || 'trgvc-export')
    : trackTitle;
  const downloadFilename = isAudioOnly
    ? buildMediaExportFilename(
        effectiveExportTitle,
        activeAudioSpec.extension,
        isPreviewFilename ? 'preview-5s' : hasAudioMastering ? 'master' : undefined
      )
    : buildMediaExportFilename(
        effectiveExportTitle,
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
      preferHevc: videoFormat === 'mp4-hevc' || videoFormat === 'mkv-hevc',
      isHardwareGpu: effectiveHardwareGpu,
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
    effectiveHardwareGpu,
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

        applyPostLyricsVideoFade(
          ctx,
          fastPreviewDims.width,
          fastPreviewDims.height,
          Math.max(0, tSec - clipStart),
          Math.max(0.1, clipEnd - clipStart),
          true,
          config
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

    if (
      sample.forceLog ||
      lastSyncMetricsUiMsRef.current === 0 ||
      now - lastSyncMetricsUiMsRef.current >= 250
    ) {
      lastSyncMetricsUiMsRef.current = now;
      setLiveSyncMetrics({
        frameTimestampSec: sample.frameTimestampSec,
        audioPlayheadSec: sample.audioPlayheadSec,
        driftMs,
        renderFps,
      });
    }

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
            const nowMs = Date.now();
            if (nowMs - lastServerMemoryUiMsRef.current >= 1000) {
              lastServerMemoryUiMsRef.current = nowMs;
              setServerMemory(snap);
            }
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
        probeForWorkers?: WebCodecsProbeResult,
        overrides?: { maxWorkers?: number; ringBufferSize?: number }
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
          isHardwareGpu: effectiveHardwareGpu,
          gpuUtilizationMode,
        });
        const workerCount = Math.max(
          1,
          Math.floor(overrides?.maxWorkers ?? workerBudget.maxWorkers)
        );
        const effectiveRingBufferSize = Math.max(
          1,
          Math.floor(overrides?.ringBufferSize ?? workerBudget.ringBufferSize)
        );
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

                  const workerWatchdogMs =
                    dimensions.width * dimensions.height >= 6_000_000 ? 90_000 : 45_000;
                  const watchdogTimer = window.setInterval(() => {
                    if (settled || cancelledRef.current) {
                      window.clearInterval(watchdogTimer);
                      return;
                    }
                    if (Date.now() - lastWorkerActivityMs > workerWatchdogMs) {
                      window.clearInterval(watchdogTimer);
                      failWorker(
                        new Error(
                          `GPU worker #${idx + 1} stopped responding for ${Math.round(workerWatchdogMs / 1000)}s — stepping down GPU worker concurrency.`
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
                      if (nowMs - lastProgressUiMs >= 180 || sumDone === totalFrames) {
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
                          if (latestMem) {
                            serverMemoryRef.current = latestMem;
                          }
                          // In Max GPU (100%) mode with 0ms base yield, bypass unnecessary inter-chunk
                          // awaits whenever system RAM and JS heap are both in normal headroom.
                          const heapSnap = detectSystemMemoryTelemetry();
                          const needsChunkPacing =
                            gpuUtilizationMode !== 'max-gpu' ||
                            workerBudget.yieldPauseMs > 0 ||
                            evaluateSystemMemoryPressure(latestMem, guardSensitivity) !== 'normal' ||
                            evaluateHeapPressure(
                              heapSnap.usedHeapMb,
                              heapSnap.heapLimitMb,
                              guardSensitivity
                            ) !== 'normal';

                          if (needsChunkPacing) {
                            // Hard RAM ceiling & GC backpressure between streamed chunks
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
                    ringBufferSize: effectiveRingBufferSize,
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

                // Between recycled worker batches: reclaim lightweight caches & check OS/GC RAM headroom
                if (!isFinalBatch && !cancelledRef.current) {
                  setWorkerRecycleCount((c) => c + 1);
                  flushLightweightRenderCaches();
                  clearVisualizerWrapTextCache();
                  const recycleMem = await fetchServerMemorySnapshot(streamAbortController.signal);
                  if (recycleMem) {
                    serverMemoryRef.current = recycleMem;
                    setServerMemory(recycleMem);
                  }
                  const recycleBasePauseMs =
                    gpuUtilizationMode === 'max-gpu' &&
                    evaluateSystemMemoryPressure(serverMemoryRef.current, guardSensitivity) ===
                      'normal'
                      ? 0
                      : Math.max(40, workerBudget.yieldPauseMs * 2);
                  const cooldown = await paceExportMemoryBetweenChunks({
                    sensitivity: guardSensitivity,
                    baseYieldPauseMs: recycleBasePauseMs,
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

      const runParallelGpuWorkersWithStepDown = async (
        workerMode: 'webcodecs' | 'mjpeg',
        probeForWorkers?: WebCodecsProbeResult
      ): Promise<ExportUploadPayload> => {
        const probeTelemetry = detectSystemMemoryTelemetry();
        const baseBudget = computeLosslessExportBudget({
          width: dimensions.width,
          height: dimensions.height,
          fps,
          workerMode,
          sensitivity: guardSensitivity,
          recoveredFromCrash: recoveredFromExportCrash,
          deviceMemoryGb: probeTelemetry.deviceMemoryGb,
          cpuCores: probeTelemetry.cpuCores,
          usedHeapMb: probeTelemetry.usedHeapMb,
          heapLimitMb: probeTelemetry.heapLimitMb,
          serverMemory: serverMemoryRef.current,
          isHardwareGpu: effectiveHardwareGpu,
          gpuUtilizationMode,
        });
        const ladder = planGpuWorkerStepDownLadder({
          workerMode,
          budgetMaxWorkers: baseBudget.maxWorkers,
          budgetRingBufferSize: baseBudget.ringBufferSize,
          width: dimensions.width,
          height: dimensions.height,
        });

        let lastErr: unknown = null;
        for (let stepIdx = 0; stepIdx < ladder.length; stepIdx++) {
          if (cancelledRef.current) {
            throw new DOMException('Export cancelled', 'AbortError');
          }
          const attempt = ladder[stepIdx];
          if (stepIdx > 0) {
            // Reset frame progress & release/flush caches cleanly before starting the stepped-down parallel GPU tier
            releaseAllVisualizerEffectBuffers();
            flushAllRenderPerfCaches();
            clearVisualizerWrapTextCache();
            renderStartMsRef.current = performance.now();
            lastProgressMsRef.current = renderStartMsRef.current;
            lastProgressFrameRef.current = 0;
            lastDiagSampleMsRef.current = 0;
            setFrameProgress({ current: 0, total: totalFrames });
            setElapsedRenderSec(0);
          }
          try {
            return await runParallelGpuWorkers(workerMode, probeForWorkers, {
              maxWorkers: attempt.maxWorkers,
              ringBufferSize: attempt.ringBufferSize,
            });
          } catch (attemptErr) {
            lastErr = attemptErr;
            if (cancelledRef.current) throw attemptErr;
            const errMsg = attemptErr instanceof Error ? attemptErr.message : String(attemptErr);
            const nextAttempt = ladder[stepIdx + 1];
            if (nextAttempt) {
              console.warn(
                `${attempt.label} interrupted (${errMsg}); stepping down to ${nextAttempt.label} to keep GPU acceleration active.`
              );
              pushDiagnostic({
                level: 'warn',
                phase: 'fallback',
                frameIndex: lastProgressFrameRef.current,
                totalFrames,
                frameTimestampSec: lastFrameTimestampSecRef.current,
                audioPlayheadSec: lastAudioPlayheadSecRef.current,
                message: `${attempt.label} interrupted (${errMsg}); stepping down to ${nextAttempt.label} (${nextAttempt.maxWorkers} workers · ${nextAttempt.ringBufferSize}-surface ring)`,
              });
            }
          }
        }
        throw lastErr instanceof Error
          ? lastErr
          : new Error('Parallel GPU export workers failed across all concurrency tiers.');
      };

      const activeProbe =
        exportGpuAcceleration && activeVideoSpec.supportsWebCodecsCopy
          ? webCodecsProbe ??
            (await probeClientWebCodecsEncoder({
              width: dimensions.width,
              height: dimensions.height,
              fps,
              preferHevc: videoFormat === 'mp4-hevc' || videoFormat === 'mkv-hevc',
              isHardwareGpu: effectiveHardwareGpu,
            }))
          : null;

      const probeMatchesFormat =
        Boolean(activeProbe) &&
        activeVideoSpec.supportsWebCodecsCopy &&
        (videoFormat === 'mp4-hevc' || videoFormat === 'mkv-hevc' || activeProbe?.codec === 'h264');

      const selectedPipeline = selectExportGpuPipelineMode({
        gpuAccelerated: exportGpuAcceleration && !isCpuOnlyVideoFormat,
        hasWebCodecs: probeMatchesFormat,
        serverBackend: isCpuOnlyVideoFormat ? null : (capabilities?.activeBackend ?? null),
        preference: gpuPipelinePreference,
      });

      pushDiagnostic({
        level: 'info',
        phase: 'prep',
        message:
          selectedPipeline === 'webcodecs-parallel' && activeProbe
            ? `GPU Pipeline: Direct Hardware WebCodecs (${activeProbe.codecString} @ ${Math.round(activeProbe.bitrate / 1_000_000)} Mbps) · Adapter: ${clientGpu.adapterName ?? capabilities?.label ?? 'Hardware GPU'}`
            : `GPU Pipeline: Parallel GPU Canvas → ${capabilities?.label ?? 'Server Encoder'}${capabilities?.cudaMjpegDecode ? ' (CUDA NVDEC + NVENC)' : ''} · WebCodecs HW ${activeProbe ? 'deferred by preference' : 'unavailable in runtime'} · Adapter: ${clientGpu.adapterName ?? (effectiveHardwareGpu ? 'Server Hardware GPU' : 'Software Canvas')}`,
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
        // Uses stepped-down parallel GPU tiers (e.g. 4x -> 2x GPU Canvas) before ever touching main thread
        if (exportGpuAcceleration && !cancelledRef.current) {
          try {
            const parallelStream = await runParallelGpuWorkersWithStepDown('mjpeg');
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
          gpuUtilizationMode,
          recoveredFromCrash: recoveredFromExportCrash,
          deviceMemoryGb: fallbackTelemetry.deviceMemoryGb,
          cpuCores: fallbackTelemetry.cpuCores,
          usedHeapMb: fallbackTelemetry.usedHeapMb,
          heapLimitMb: fallbackTelemetry.heapLimitMb,
          serverMemory: serverMemoryRef.current,
          isHardwareGpu: effectiveHardwareGpu,
        });
        const poolSize = Math.max(1, Math.min(2, fallbackBudget.ringBufferSize));
        const chunkFrameCount = fallbackBudget.chunkFrameCount;
        const fallbackJpegQuality = getExportMjpegQuality(
          dimensions.width,
          dimensions.height,
          gpuUtilizationMode
        );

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
        const mainJpegEncoder = createResilientJpegSurfaceEncoder({
          width: dimensions.width,
          height: dimensions.height,
          quality: fallbackJpegQuality,
        });
        let inFlightEncode: Promise<void> | null = null;
        let inFlightEncodeError: unknown = null;
        let batchBuffers: Array<Uint8Array | null> = new Array(chunkFrameCount).fill(null);
        let batchStartFrame = 0;
        let batchFilled = 0;
        let chunkSeq = 0;
        let totalStreamedBytes = 0;
        let inFlightUpload: Promise<void> = Promise.resolve();
        let fallbackSucceeded = false;
        const tracker = createInitializedTracker();
        const yieldInterval = fps === 60 ? 12 : 6;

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

        const renderMainFrameToSurface = (
          target: (typeof surfaces)[number],
          tSec: number,
          metrics: ReturnType<typeof stepBeatDetector>
        ) => {
          renderVisualizerFrame({
            ctx: target.ctx,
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
              ctx: target.ctx,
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
            target.ctx,
            dimensions.width,
            dimensions.height,
            tSec,
            cues,
            metrics,
            effectiveExportConfig,
            palette
          );

          applyScreenWideBeatPulseOverlay(
            target.ctx,
            dimensions.width,
            dimensions.height,
            metrics,
            effectiveExportConfig,
            tracker.peakCaps
          );

          applyPostLyricsVideoFade(
            target.ctx,
            dimensions.width,
            dimensions.height,
            Math.max(0, tSec - clipStart),
            Math.max(0.1, clipEnd - clipStart),
            true,
            effectiveExportConfig
          );
        };

        const flushMainThreadBatch = async (frameCountInBatch: number) => {
          if (frameCountInBatch <= 0) return;
          // Wait for any in-flight surface JPEG encode in this batch before copying
          await drainInFlightEncode();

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
            const heapSnap = detectSystemMemoryTelemetry();
            const needsMainPacing =
              gpuUtilizationMode !== 'max-gpu' ||
              fallbackBudget.yieldPauseMs > 0 ||
              evaluateSystemMemoryPressure(latestMem, guardSensitivity) !== 'normal' ||
              evaluateHeapPressure(
                heapSnap.usedHeapMb,
                heapSnap.heapLimitMb,
                guardSensitivity
              ) !== 'normal';

            if (needsMainPacing) {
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
            if (poolSize === 1) {
              await drainInFlightEncode();
            }

            let activeSurface = surfaces[slot];
            if (
              activeSurface.surface.width !== dimensions.width ||
              activeSurface.surface.height !== dimensions.height ||
              (typeof activeSurface.ctx.isContextLost === 'function' &&
                activeSurface.ctx.isContextLost())
            ) {
              releaseCanvasSurface(activeSurface.surface);
              activeSurface = createExportCanvasSurface(
                dimensions.width,
                dimensions.height,
                exportGpuAcceleration
              );
              surfaces[slot] = activeSurface;
            }

            renderMainFrameToSurface(activeSurface, tSec, metrics);

            // Serialize GPU readbacks to at most 1 active encode while keeping draw/encode overlap
            await drainInFlightEncode();

            const localIdx = frameIdx - batchStartFrame;
            const currentBatch = batchBuffers;
            const capturedSlot = slot;
            const capturedSurface = activeSurface;
            const capturedTimeSec = tSec;
            const capturedMetrics = metrics;

            const encodePromise = mainJpegEncoder
              .encodeFrameBytes({
                surface: capturedSurface.surface,
                ctx: capturedSurface.ctx,
                recoverAndRerender: () => {
                  try {
                    releaseVisualizerEffectBuffers(tracker.peakCaps);
                    releaseCanvasSurface(surfaces[capturedSlot].surface);
                    const fresh = createExportCanvasSurface(
                      dimensions.width,
                      dimensions.height,
                      exportGpuAcceleration
                    );
                    surfaces[capturedSlot] = fresh;
                    renderMainFrameToSurface(fresh, capturedTimeSec, capturedMetrics);
                    return fresh;
                  } catch {
                    return null;
                  }
                },
              })
              .then((bytes) => {
                currentBatch[localIdx] = bytes;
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
              } else {
                await drainInFlightEncode();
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
          } else {
            await drainInFlightEncode();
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
          mainJpegEncoder.dispose();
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
      // and automatic step-down (e.g. 2x -> 1x WebCodecs 4K) before falling back to Server MJPEG.
      if (selectedPipeline === 'webcodecs-parallel' && activeProbe && !cancelledRef.current) {
        setIsWebCodecsStageActive(true);
        setActiveEncodeCodec(activeProbe.codec);
        try {
          uploadField = await runParallelGpuWorkersWithStepDown('webcodecs', activeProbe);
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
  const projectedTotalSec = Math.max(totalElapsedSec, totalElapsedSec + liveProgress.remainingSec);

  const effectiveVideoJob = videoExportJob ?? directVideoJob;
  const anyTabBusy = isBusy || videoSequenceBusy;

  const handleSelectStudioTab = (nextTab: ExportStudioTabId) => {
    if (anyTabBusy) return;
    setActiveTab(nextTab);
    if (nextTab === 'audio-master') {
      setStreamMode('audio-only');
    } else if (nextTab === 'visualizer' && streamMode === 'audio-only') {
      setStreamMode('both');
    }
  };

  const vizStageIndex =
    status === 'done'
      ? 3
      : status === 'encoding'
        ? 2
        : status === 'rendering' || status === 'upscaling'
          ? 1
          : isBusy
            ? 0
            : -1;

  const vizPipelineStages = isAudioOnly
    ? ([
        { id: 'prepare', label: 'Decode' },
        { id: 'render', label: 'Master' },
        { id: 'encode', label: 'Encode' },
        { id: 'ready', label: 'Ready' },
      ] as const)
    : ([
        { id: 'prepare', label: 'Prepare' },
        { id: 'render', label: 'Render' },
        { id: 'encode', label: 'Encode' },
        { id: 'ready', label: 'Ready' },
      ] as const);

  const tabIconMap = {
    visualizer: Sparkles,
    'video-sequence': Film,
    'audio-master': Headphones,
    'still-frame': ImageIcon,
  } as const;

  const outerClasses = inlineMode
    ? 'flex-1 min-w-0 min-h-0 flex flex-col bg-[var(--studio-bg)] overflow-hidden'
    : 'fixed inset-0 z-50 bg-[#020408]/88 backdrop-blur-md flex items-center justify-center p-2.5 sm:p-4';
  const shellClasses = inlineMode
    ? 'flex-1 min-h-0 flex flex-col bg-[var(--studio-bg)] overflow-hidden'
    : 'w-[96vw] max-w-[1320px] max-h-[94vh] flex flex-col rounded-2xl bg-[var(--studio-panel)] border border-[var(--studio-border-strong)] shadow-2xl overflow-hidden';

  return (
    <div
      role={inlineMode ? 'region' : 'dialog'}
      aria-modal={inlineMode ? undefined : 'true'}
      aria-labelledby="export-modal-title"
      data-testid="export-modal"
      className={outerClasses}
    >
      <div
        data-testid="export-modal-shell"
        className={shellClasses}
      >
        {/* UNIFIED TRGVC EXPORT STUDIO HEADER */}
        <div className="min-h-11 px-4 py-1.5 border-b border-[var(--studio-border)] bg-[var(--studio-panel-header)] flex flex-wrap items-center justify-between gap-3 shrink-0">
          {!inlineMode && (
            <div className="flex items-center gap-2 min-w-0">
              <StudioModuleIcon kind="export" size="sm" />
              <h2
                id="export-modal-title"
                className="text-[13px] font-semibold text-[var(--studio-ink)] whitespace-nowrap"
              >
                Export Studio
              </h2>
            </div>
          )}

          {/* Unified 4-Destination Switcher */}
          <div
            role="tablist"
            aria-label="Export Destination"
            data-testid="export-studio-tab-bar"
            className="inline-flex items-center gap-0.5 bg-[var(--studio-bg)] p-0.5 rounded-lg border border-[var(--studio-border)] overflow-x-auto"
          >
            {EXPORT_STUDIO_TABS.map((tab) => {
              const Icon = tabIconMap[tab.id];
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  disabled={anyTabBusy}
                  data-testid={`export-studio-tab-${tab.id}`}
                  onClick={() => handleSelectStudioTab(tab.id)}
                  className={`inline-flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-md text-[11.5px] font-medium transition-colors whitespace-nowrap disabled:opacity-50 ${
                    active
                      ? 'bg-[var(--studio-elevated)] text-[var(--studio-ink)] font-semibold shadow-sm'
                      : 'text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
                  }`}
                >
                  <Icon
                    className={`w-3.5 h-3.5 shrink-0 ${
                      active ? 'text-[var(--studio-accent-strong)]' : ''
                    }`}
                    aria-hidden="true"
                  />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {(activeTab === 'visualizer' || activeTab === 'audio-master') && hasAudioMastering && (
              <span
                data-testid="export-mastering-notice"
                title={`Audio mastering DSP active: ${summarizeAudioMaster(config.audioMaster)}`}
                className="hidden xl:inline-flex items-center gap-1.5 text-[11px] text-[var(--studio-ink-muted)] max-w-[200px]"
              >
                <Sliders className="w-3 h-3 text-[var(--studio-accent-strong)] shrink-0" aria-hidden="true" />
                <span className="truncate">Master DSP active</span>
              </span>
            )}
            {!inlineMode && (
              <button
                type="button"
                onClick={() => {
                  cancelActiveExport();
                  onClearVideoExportJob?.();
                  onClose();
                }}
                aria-label="Close export studio"
                className="p-1.5 text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] rounded-md border border-[var(--studio-border)] hover:bg-[var(--studio-hover)] inline-flex items-center transition-colors"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        {activeTab === 'video-sequence' ? (
          <VideoSequenceExportView
            job={effectiveVideoJob}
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
            onLoadDirectVideoJob={(nextJob) => setDirectVideoJob(nextJob)}
            onOpenVideoEditor={
              onOpenVideoEditor
                ? () => {
                    onClose();
                    onOpenVideoEditor();
                  }
                : undefined
            }
            studioAudioBlob={audioBlob}
            studioTrackTitle={config.trackTitle}
            onClose={() => {
              onClearVideoExportJob?.();
              onClose();
            }}
            onExportingChange={(busy) => {
              setVideoSequenceBusy(busy);
              onExportingChange?.(busy);
            }}
          />
        ) : activeTab === 'still-frame' ? (
          <StillFrameExportView
            config={config}
            cues={cues}
            backgroundImage={backgroundImage}
            exportResolution={exportResolution}
            onChangeResolution={onChangeResolution}
            onChangeAspectRatio={onChangeAspectRatio}
            photoStudioStill={photoStudioStill}
            onClose={onClose}
          />
        ) : (
        <>
        <ExportSpecComplianceBar
          isAudioOnly={isAudioOnly}
          resolution={exportResolution}
          aspectRatio={config.aspectRatio}
          fps={exportFps}
          audioFormat={audioFormat}
          disabled={isBusy}
          onApplyProfile={(profile) => {
            if (profile.streamMode === 'audio-only') {
              setStreamMode('audio-only');
              setActiveTab('audio-master');
              if (profile.audioFormat) {
                setAudioFormat(profile.audioFormat);
              }
            } else {
              setStreamMode('both');
              setActiveTab('visualizer');
              if (profile.aspectRatio) onChangeAspectRatio?.(profile.aspectRatio);
              if (profile.resolution) onChangeResolution(profile.resolution);
              if (profile.fps) onChangeFps(profile.fps);
            }
          }}
        />
        {/* WIDE 3-COLUMN UNIFIED STUDIO BODY (Visualizer Video & Audio Master) */}
        <div
          data-testid="export-wide-grid"
          className="flex-1 min-h-0 overflow-y-auto lg:overflow-hidden studio-scroll grid grid-cols-1 lg:grid-cols-12"
        >
          {/* COLUMN 1: SOURCE, FORMAT, ORIENTATION, RESOLUTION, FPS & CLIP RANGE */}
          <ExportFormatPanel
            isAudioOnly={isAudioOnly}
            isVideoOnly={isVideoOnly}
            isBusy={isBusy}
            hasAudio={Boolean(audioBlob)}
            audioFileName={audioFileName}
            onChangeStreamMode={setStreamMode}
            onRequestLoadAudio={onRequestLoadAudio}
            streamMode={streamMode}
            audioFormat={audioFormat}
            onChangeAudioFormat={setAudioFormat}
            videoFormat={videoFormat}
            onChangeVideoFormat={setVideoFormat}
            aspectRatio={config.aspectRatio}
            onChangeAspectRatio={onChangeAspectRatio}
            ratioLabel={ratioMeta.label}
            exportResolution={exportResolution}
            onChangeResolution={onChangeResolution}
            dimensions={dimensions}
            aiUpscaleEnabled={aiUpscaleSettings.enabled}
            aiUpscaleOverheadSec={aiUpscaleOverheadSec}
            targetBitrateLabel={targetBitrateLabel}
            audioModeText={audioModeText}
            exportFps={exportFps}
            onChangeFps={onChangeFps}
            exportAudioQuality={exportAudioQuality}
            onChangeAudioQuality={onChangeAudioQuality}
            exportGpuAcceleration={exportGpuAcceleration}
            webCodecsProbe={webCodecsProbe}
            capabilities={capabilities}
            plannedTotalFrames={plannedTotalFrames}
            clipDuration={clipDuration}
            hasAudioMastering={hasAudioMastering}
            rangeMode={rangeMode}
            onChangeRangeMode={setRangeMode}
            resolvedTrim={resolvedTrim}
            duration={duration}
            minBound={minBound}
            maxBound={maxBound}
            startSec={startSec}
            endSec={endSec}
            onChangeStartSec={setStartSec}
            onChangeEndSec={setEndSec}
            previewWindow={previewWindow}
            previewBoundMin={previewBoundMin}
            previewBoundMax={previewBoundMax}
            firstLyricAnchor={firstLyricAnchor}
            onChangePreviewBufferStartSec={setPreviewBufferStartSec}
            customExportName={customExportName}
            onChangeCustomExportName={setCustomExportName}
            defaultExportName={trackTitle || 'trgvc-export'}
          />

          {/* COLUMN 2: HARDWARE ENGINE, SAFE MODE, AI UPSCALE & DELIVERY OPTIMIZER */}
          <div className="lg:col-span-3 p-4 space-y-3 lg:overflow-y-auto studio-scroll lg:border-r border-[rgba(234,241,255,0.09)]">
            {!isAudioOnly ? (
              <>
                {/* GPU Acceleration */}
                <div className="p-2.5 rounded-md bg-[var(--studio-bg)] border border-[rgba(234,241,255,0.1)] space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="export-gpu-switch"
                      className="inline-flex items-center gap-2 text-xs font-medium text-[#f5f5f8] cursor-pointer select-none"
                    >
                      <Cpu
                        className={`w-3.5 h-3.5 shrink-0 ${
                          exportGpuAcceleration && !isCpuOnlyVideoFormat
                            ? 'text-[var(--studio-accent-strong)]'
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
                      className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--studio-accent)] disabled:opacity-40 ${
                        exportGpuAcceleration && !isCpuOnlyVideoFormat
                          ? 'bg-[var(--studio-accent)]/25 border-[var(--studio-accent)]'
                          : 'bg-[#141821] border-[rgba(234,241,255,0.18)]'
                      }`}
                    >
                      <span
                        className={`inline-block h-3.5 w-3.5 rounded-full transition-transform ${
                          exportGpuAcceleration && !isCpuOnlyVideoFormat
                            ? 'translate-x-4 bg-[var(--studio-accent)]'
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
                              } · ${recommendedWorkers}× GPU Workers · ${resourceBudget.ringBufferSize}× Ring · ${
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
                                    ? 'bg-[#181e2c] text-[var(--studio-accent-strong)] border border-[var(--studio-accent)]/40'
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
                              ? 'bg-[#181e2c] text-[var(--studio-accent-strong)] border border-[var(--studio-accent)]/45'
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
                            if (!exportGpuAcceleration && !isCpuOnlyVideoFormat) {
                              onChangeGpuAcceleration(true);
                            }
                            setGpuUtilizationMode('max-gpu');
                            saveGpuUtilizationMode('max-gpu');
                            if (guardSensitivity === 'aggressive') {
                              setGuardSensitivity('standard');
                              saveGuardSensitivity('standard');
                            }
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
                  {!isCpuOnlyVideoFormat &&
                    gpuUtilizationMode === 'max-gpu' &&
                    resourceBudget.maxGpuOverriddenByGuard &&
                    resourceBudget.maxGpuOverrideReason && (
                      <div
                        data-testid="export-max-gpu-override-warning"
                        className="flex items-center justify-between gap-2 px-2 py-1.5 rounded bg-amber-500/10 border border-amber-400/35 text-[10px] text-amber-200 leading-snug"
                      >
                        <span>{resourceBudget.maxGpuOverrideReason}</span>
                        {guardSensitivity === 'aggressive' && !isBusy && (
                          <button
                            type="button"
                            data-testid="export-unlock-standard-guard-btn"
                            onClick={() => {
                              setGuardSensitivity('standard');
                              saveGuardSensitivity('standard');
                            }}
                            className="px-1.5 py-0.5 rounded bg-amber-400/20 hover:bg-amber-400/30 border border-amber-300/50 text-[9.5px] font-semibold text-amber-100 whitespace-nowrap shrink-0 transition-colors"
                          >
                            Use Standard Guard
                          </button>
                        )}
                      </div>
                    )}
                </div>

                {/* RAM & GPU Memory Guard — Manual Sensitivity + Hard RAM Ceiling (Full Quality Preserved) */}
                <MemoryGuardPanel
                  guardSensitivity={guardSensitivity}
                  onChangeGuardSensitivity={setGuardSensitivity}
                  onForceServerGpuPipeline={() => setGpuPipelinePreference('server-nvenc')}
                  resourceBudget={resourceBudget}
                  serverMemory={serverMemory}
                  recoveredFromExportCrash={recoveredFromExportCrash}
                  isBusy={isBusy}
                  workerRecycleCount={workerRecycleCount}
                  memoryPauseCount={memoryPauseCount}
                  lastGcReport={lastGcReport}
                  onChangeLastGcReport={setLastGcReport}
                  isPurgingGpuCache={isPurgingGpuCache}
                  onChangeIsPurgingGpuCache={setIsPurgingGpuCache}
                />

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
                <ExportDeliveryOptimizerCard
                  isBusy={isBusy}
                  showAvOptimizer={showAvOptimizer}
                  onToggleShowAvOptimizer={() => setShowAvOptimizer((v) => !v)}
                  clipStart={clipStart}
                  clipEnd={clipEnd}
                  exportTargetMb={exportTargetMb}
                  onChangeExportTargetMb={setExportTargetMb}
                  dimensions={dimensions}
                  exportFps={exportFps}
                  hasWebCodecs={Boolean(webCodecsProbe)}
                  hasServerGpu={Boolean(capabilities?.gpuAvailable)}
                  onChangeResolution={onChangeResolution}
                  onChangeFps={onChangeFps}
                  onChangeVideoFormat={setVideoFormat}
                />
              </>
            ) : (
              /* Audio-Only Mastering & Stem Details in Column 2 */
              <div className="space-y-3">
                <div className="p-3 rounded-md bg-[var(--studio-bg)] border border-[rgba(234,241,255,0.1)] space-y-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#f5f5f8]">
                    <Headphones className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" aria-hidden="true" />
                    <span>Studio Audio Stem Specification</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-[11px] font-mono tabular-nums">
                    <div className="p-2 rounded bg-[#0c1018] border border-[rgba(234,241,255,0.08)]">
                      <span className="block text-[9.5px] uppercase text-[#7e879c]">Container</span>
                      <span className="text-[#f5f5f8] font-semibold">.{activeAudioSpec.extension.toUpperCase()}</span>
                    </div>
                    <div className="p-2 rounded bg-[#0c1018] border border-[rgba(234,241,255,0.08)]">
                      <span className="block text-[9.5px] uppercase text-[#7e879c]">Quality</span>
                      <span className="text-[var(--studio-accent-strong)] font-semibold">{activeAudioSpec.qualityLabel}</span>
                    </div>
                  </div>
                  <p className="text-[11px] text-[#9aa3b5] leading-relaxed">
                    {activeAudioSpec.description}
                  </p>
                </div>

                <div className="p-3 rounded-md bg-[var(--studio-bg)] border border-[rgba(234,241,255,0.1)] space-y-1.5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#f5f5f8]">
                    <Sliders className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" aria-hidden="true" />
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

          {/* COLUMN 3: UNIFIED BROADCAST RENDER MONITOR (Hero ETA + 4-Stage Stepper + 2×3 Matrix) */}
          <div
            data-testid="export-live-monitor"
            className="lg:col-span-5 p-5 bg-[#07090f] lg:overflow-y-auto studio-scroll flex flex-col gap-4"
          >
            {/* 1. HERO ETA & PROGRESS HEADER */}
            <div
              data-testid={
                isBusy
                  ? status === 'upscaling'
                    ? 'upscaling-status'
                    : status === 'rendering'
                      ? 'rendering-status'
                      : 'encoding-status'
                  : undefined
              }
              className="space-y-3 shrink-0"
            >
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-[10.5px] font-mono uppercase tracking-[0.12em] text-[#8d96aa]">
                  {isBusy
                    ? 'Estimated Time Remaining'
                    : status === 'done'
                      ? 'Render Complete'
                      : status === 'error'
                        ? 'Export Interrupted'
                        : 'Estimated Render Time'}
                </span>
                <span
                  data-testid="export-progress-percent"
                  className={`text-sm font-mono tabular-nums font-semibold ${
                    status === 'done'
                      ? 'text-emerald-400'
                      : status === 'error'
                        ? 'text-red-400'
                        : isBusy
                          ? 'text-[var(--studio-accent-strong)]'
                          : 'text-[#9aa3b5]'
                  }`}
                >
                  {isBusy
                    ? `${liveProgress.progressPct}%`
                    : status === 'done'
                      ? '100%'
                      : status === 'error'
                        ? 'ERROR'
                        : !audioBlob
                          ? 'NO AUDIO'
                          : 'READY'}
                </span>
              </div>

              <div className="min-w-0">
                <div
                  data-testid={isBusy ? 'export-eta-remaining' : 'export-estimated-duration'}
                  className={`text-[28px] leading-tight font-mono tabular-nums font-semibold tracking-tight ${
                    status === 'done'
                      ? 'text-emerald-300'
                      : status === 'error'
                        ? 'text-red-300'
                        : !audioBlob
                          ? 'text-[#7e879c]'
                          : 'text-[#f5f5f8]'
                  }`}
                >
                  {isBusy
                    ? liveProgress.remainingSec > 0
                      ? `${formatMinutesHoursDuration(liveProgress.remainingSec)} left`
                      : liveProgress.etaLabel || 'Finalizing…'
                    : status === 'done'
                      ? `${totalElapsedSec.toFixed(1)}s total`
                      : status === 'error'
                        ? 'Render failed'
                        : !audioBlob
                          ? 'Awaiting Audio'
                          : `~${estimatedRunVerbose}`}
                </div>

                <div className="mt-1 flex items-center gap-1.5 text-xs text-[#9aa3b5] min-w-0">
                  {isBusy ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 text-[var(--studio-accent-strong)] animate-spin shrink-0" aria-hidden="true" />
                      <span className="truncate text-[#d5deef]">
                        {activeRunMode === 'preview' ? '5s Preview · ' : ''}
                        {isAudioOnly
                          ? `Encoding ${activeAudioSpec.label}…`
                          : status === 'upscaling'
                            ? `AI 4K Keyframes (${upscaleProgress.completed}/${Math.max(1, upscaleProgress.total)})`
                            : status === 'rendering'
                              ? `Rendering ${exportFps}fps${activeWorkerCount > 1 ? ` · ${activeWorkerCount}×GPU` : ''} (${frameProgress.current}/${activeTotalFrames})`
                              : resolvedPipelineMode === 'webcodecs-parallel' && webCodecsProbe && exportGpuAcceleration
                                ? `Muxing .${activeVideoSpec.extension} (${activeEncodeCodec === 'hevc' ? 'H.265' : 'H.264'})…`
                                : `Finalizing ${activeVideoSpec.label}…`}
                      </span>
                    </>
                  ) : status === 'done' ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
                      <span className="truncate text-[#d5deef]" title={downloadFilename}>
                        {downloadFilename}
                      </span>
                    </>
                  ) : status === 'error' && errorMessage ? (
                    <>
                      <AlertCircle className="w-3.5 h-3.5 text-red-400 shrink-0" aria-hidden="true" />
                      <span className="truncate text-red-200">{errorMessage}</span>
                    </>
                  ) : (
                    <>
                      <Clock className="w-3.5 h-3.5 text-[#74b9ff] shrink-0" aria-hidden="true" />
                      <span className="truncate">
                        {isAudioOnly
                          ? `${activeAudioSpec.label} · ${activeAudioSpec.qualityLabel} · ${outputRuntimeClock}`
                          : `${dimensions.width}×${dimensions.height} @ ${exportFps} fps · ${activeVideoSpec.shortLabel} · ${outputRuntimeClock}`}
                      </span>
                    </>
                  )}
                </div>
              </div>

              <div
                role="progressbar"
                aria-label="Export progress"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={status === 'done' ? 100 : isBusy ? liveProgress.progressPct : 0}
                data-testid="export-progress-bar"
                className="h-2 w-full rounded-full bg-[rgba(234,241,255,0.08)] overflow-hidden"
              >
                <div
                  className={`h-full transition-[width] duration-200 ${
                    status === 'done'
                      ? 'bg-emerald-400'
                      : status === 'error'
                        ? 'bg-red-500/80'
                        : 'bg-gradient-to-r from-[#2d8ceb] to-[#00d8ff]'
                  }`}
                  style={{ width: `${status === 'done' ? 100 : isBusy ? liveProgress.progressPct : 0}%` }}
                />
              </div>

              {status === 'error' && errorMessage && (
                <div
                  role="alert"
                  className="p-2.5 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-200 space-y-2"
                >
                  <p className="leading-relaxed">{errorMessage}</p>
                  {aiUpscaleSettings.enabled && !isAudioOnly && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        data-testid="export-error-disable-ai-upscale-btn"
                        onClick={() => {
                          setAiUpscaleSettings((prev) => ({ ...prev, enabled: false }));
                          setErrorMessage(null);
                          setStatus('idle');
                        }}
                        className="px-2.5 py-1 rounded bg-red-500/20 hover:bg-red-500/30 border border-red-400/40 text-red-100 text-[10.5px] font-medium"
                      >
                        Disable AI 4K &amp; Retry
                      </button>
                      {onOpenApiKeySettings && (
                        <button
                          type="button"
                          onClick={onOpenApiKeySettings}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#141821] hover:bg-[#1c2333] border border-[rgba(234,241,255,0.18)] text-[#f5f5f8] text-[10.5px] font-medium"
                        >
                          <KeyRound className="w-3 h-3 text-[var(--studio-accent-strong)]" aria-hidden="true" />
                          <span>API Key</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}

              {status === 'done' && downloadUrl && exportedSummary && (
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
                  <div data-testid="export-done-banner" className="pt-0.5">
                    <a
                      href={downloadUrl}
                      download={downloadFilename}
                      data-testid="download-export-link"
                      className="inline-flex items-center justify-center gap-2 w-full py-2 px-3.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/50 text-xs font-semibold text-emerald-100 transition-colors"
                    >
                      <Download className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        Download .{exportedSummary.extension.toUpperCase()} ({formatExportFileSize(exportedBytes)})
                      </span>
                    </a>
                  </div>
                )
              )}
            </div>

            {/* 2. 4-STAGE PIPELINE STEPPER */}
            <div className="grid grid-cols-4 border-y border-[rgba(234,241,255,0.09)] py-2.5 shrink-0">
              {vizPipelineStages.map((stage, idx) => {
                const completed = status === 'done' || (vizStageIndex > idx && status !== 'error');
                const current = isBusy && vizStageIndex === idx;
                return (
                  <div key={stage.id} className="flex items-center gap-1.5 min-w-0">
                    <span
                      className={`w-4 h-4 rounded-full flex items-center justify-center text-[10px] font-mono shrink-0 border ${
                        completed
                          ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-300'
                          : current
                            ? 'bg-[var(--studio-accent)]/15 border-[var(--studio-accent)] text-[var(--studio-accent-strong)]'
                            : 'bg-transparent border-[rgba(234,241,255,0.16)] text-[#687287]'
                      }`}
                    >
                      {completed ? <Check className="w-2.5 h-2.5" /> : idx + 1}
                    </span>
                    <span
                      className={`text-[11px] truncate ${
                        completed
                          ? 'text-emerald-200 font-medium'
                          : current
                            ? 'text-[#f5f5f8] font-semibold'
                            : 'text-[#778196]'
                      }`}
                    >
                      {stage.label}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* 3. 2×3 HAIRLINE TELEMETRY MATRIX */}
            <div
              data-testid="export-timing-summary"
              className="grid grid-cols-3 rounded-[6px] border border-[rgba(234,241,255,0.09)] bg-[#0a0e16] overflow-hidden shrink-0"
            >
              <div className="p-2.5 border-r border-b border-[rgba(234,241,255,0.08)]">
                <span className="block text-[9.5px] font-mono uppercase tracking-wider text-[#7e879c]">
                  Elapsed
                </span>
                <span
                  data-testid="export-running-clock"
                  className="mt-0.5 block text-[13px] font-mono tabular-nums font-semibold text-[#f5f5f8]"
                >
                  {totalElapsedSec > 0 && totalElapsedSec < 60
                    ? `${totalElapsedSec.toFixed(1)}s`
                    : elapsedClock}
                </span>
                <span
                  data-testid="export-output-length"
                  className="block text-[10px] font-mono tabular-nums text-[#7e879c]"
                >
                  Clip {outputRuntimeClock}
                </span>
              </div>

              <div className="p-2.5 border-r border-b border-[rgba(234,241,255,0.08)]">
                <span className="block text-[9.5px] font-mono uppercase tracking-wider text-[#7e879c]">
                  {isAudioOnly ? 'Audio Length' : 'Frames'}
                </span>
                <span className="mt-0.5 block text-[13px] font-mono tabular-nums font-semibold text-[#f5f5f8] truncate">
                  {!audioBlob
                    ? '—'
                    : isAudioOnly
                      ? outputRuntimeClock
                      : status === 'done'
                        ? activeTotalFrames.toLocaleString()
                        : isBusy
                          ? frameProgress.current.toLocaleString()
                          : '0'}
                </span>
                <span className="block text-[10px] font-mono tabular-nums text-[#7e879c] truncate">
                  {!audioBlob
                    ? 'Load audio track'
                    : isAudioOnly
                      ? activeAudioSpec.qualityLabel
                      : `of ${plannedTotalFrames.toLocaleString()}`}
                </span>
              </div>

              <div className="p-2.5 border-b border-[rgba(234,241,255,0.08)]">
                <span className="block text-[9.5px] font-mono uppercase tracking-wider text-[#7e879c]">
                  {isBusy ? 'Projected' : 'Throughput'}
                </span>
                <span className="mt-0.5 block text-[13px] font-mono tabular-nums font-semibold text-[var(--studio-accent-strong)] truncate">
                  {isBusy
                    ? liveSyncMetrics.renderFps
                      ? `${Math.round(liveSyncMetrics.renderFps)} fps`
                      : formatMinutesHoursDuration(projectedTotalSec)
                    : isAudioOnly
                      ? 'Lossless'
                      : `${exportFps} fps`}
                </span>
                <span className="block text-[10px] font-mono tabular-nums text-[#7e879c] truncate">
                  {isBusy ? `Tot ~${formatMinutesHoursDuration(projectedTotalSec)}` : outputRuntimeVerbose}
                </span>
              </div>

              <div className="p-2.5 border-r border-[rgba(234,241,255,0.08)]">
                <span className="block text-[9.5px] font-mono uppercase tracking-wider text-[#7e879c]">
                  Format
                </span>
                <span className="mt-0.5 block text-[13px] font-mono font-semibold text-[#f5f5f8] truncate">
                  {isAudioOnly ? activeAudioSpec.shortLabel : activeVideoSpec.shortLabel}
                </span>
                <span className="block text-[10px] font-mono tabular-nums text-[#7e879c] truncate">
                  {isAudioOnly ? `.${activeAudioSpec.extension.toUpperCase()}` : targetBitrateLabel}
                </span>
              </div>

              <div className="p-2.5 border-r border-[rgba(234,241,255,0.08)]">
                <span className="block text-[9.5px] font-mono uppercase tracking-wider text-[#7e879c]">
                  Output Size
                </span>
                <span className="mt-0.5 block text-[13px] font-mono tabular-nums font-semibold text-[#f5f5f8] truncate">
                  {exportedBytes > 0
                    ? formatExportFileSize(exportedBytes)
                    : !audioBlob
                      ? '—'
                      : `~${formatExportFileSize(
                          isAudioOnly
                            ? Math.max(
                                65_536,
                                Math.round(
                                  clipDuration *
                                    (audioFormat === 'wav'
                                      ? 288_000
                                      : audioFormat === 'flac'
                                        ? 135_000
                                        : 40_000)
                                )
                              )
                            : Math.max(
                                262_144,
                                Math.round(((dimensions.videoBitsPerSecond + 320_000) / 8) * clipDuration)
                              )
                        )}`}
                </span>
                <span
                  data-testid="export-max-limit"
                  className="block text-[10px] font-mono tabular-nums text-[#7e879c] truncate"
                >
                  {exportedBytes > 0
                    ? 'Finalized'
                    : !audioBlob
                      ? `Up to ${maxUploadGb}GB`
                      : audioModeText}
                </span>
              </div>

              <div className="p-2.5">
                <span className="block text-[9.5px] font-mono uppercase tracking-wider text-[#7e879c]">
                  Pipeline
                </span>
                <span
                  className="mt-0.5 block text-[12.5px] font-mono font-semibold text-[#f5f5f8] truncate"
                  title={exportEstimate.pipelineLabel}
                >
                  {isAudioOnly
                    ? 'FFmpeg DSP'
                    : exportGpuAcceleration && !isCpuOnlyVideoFormat
                      ? `${recommendedWorkers}× GPU`
                      : 'CPU Pass'}
                </span>
                <span className="block text-[10px] font-mono text-[#7e879c] truncate">
                  {isAudioOnly
                    ? hasAudioMastering
                      ? 'Mastered'
                      : 'Direct'
                    : gpuUtilizationMode === 'max-gpu'
                      ? 'Max Turbo'
                      : 'Balanced'}
                </span>
              </div>
            </div>

            {/* 4. FAST RENDER PREVIEW PROXY (Visualizer tab only, hairline separated) */}
            {!isAudioOnly && (
              <div className="pt-3 border-t border-[rgba(234,241,255,0.09)] space-y-2 shrink-0">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className="block text-[11px] font-medium text-[#e6ecf8]">
                      Fast Render Preview
                    </span>
                    <span className="block text-[10px] font-mono tabular-nums text-[#8d96aa] truncate">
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
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors whitespace-nowrap shrink-0 disabled:opacity-40 disabled:pointer-events-none ${
                      showFastPreview
                        ? 'bg-[var(--studio-accent)]/15 border-[var(--studio-accent)] text-[var(--studio-accent-strong)]'
                        : 'bg-[#0b0f18] border-[rgba(234,241,255,0.12)] text-[#a0a5b4] hover:text-[#f5f5f8]'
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
                          <Loader2 className="w-3.5 h-3.5 text-[var(--studio-accent-strong)] animate-spin" aria-hidden="true" />
                          <span>Preparing preview...</span>
                        </div>
                      )}
                    </div>
                    <div className="h-1 rounded-full bg-white/10 overflow-hidden">
                      <div
                        className="h-full bg-[var(--studio-accent)] transition-[width] duration-75"
                        style={{ width: `${Math.round(previewProgress * 100)}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* 5. EXPORT DIAGNOSTIC LOG (Compact at bottom when active) */}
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
            <span className="text-[var(--studio-accent-strong)] whitespace-nowrap shrink-0">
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
                className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium text-red-200 hover:text-white bg-red-500/12 hover:bg-red-500/22 border border-red-400/40 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Square className="w-3 h-3 fill-current" aria-hidden="true" />
                <span>Cancel Export</span>
              </button>
            ) : status === 'done' && downloadUrl && exportedSummary?.isPreviewExport ? (
              <>
                <button
                  type="button"
                  onClick={() => void handleStartExport('preview')}
                  className="px-3 py-1.5 text-xs font-medium text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] transition-colors whitespace-nowrap shrink-0"
                >
                  Re-Run 5s Preview
                </button>
                <a
                  href={downloadUrl}
                  download={downloadFilename}
                  data-testid="download-export-link"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[var(--studio-ink)] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border-strong)] rounded-lg transition-colors whitespace-nowrap shrink-0"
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
                  className="inline-flex items-center gap-2 px-4 py-1.5 text-xs font-bold text-white bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-strong)] rounded-lg transition-colors whitespace-nowrap shrink-0"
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
                {!inlineMode && (
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-3.5 py-1.5 text-xs font-medium text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] transition-colors whitespace-nowrap shrink-0"
                  >
                    Close
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void handleStartExport('full')}
                  className="inline-flex items-center gap-2 px-4 py-1.5 text-xs font-bold text-white bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-strong)] rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  {isAudioOnly ? (
                    <Headphones className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <Film className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>
                    Re-Export {isAudioOnly ? activeAudioSpec.shortLabel : activeVideoSpec.shortLabel}
                  </span>
                </button>
              </>
            ) : (
              <>
                {!inlineMode && (
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-3.5 py-1.5 text-xs font-medium text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] transition-colors whitespace-nowrap shrink-0"
                  >
                    Close
                  </button>
                )}
                {audioBlob && rangeMode !== 'preview' && fullClipDuration > PREVIEW_EXPORT_BUFFER_SEC + 0.5 && (
                  <button
                    type="button"
                    data-testid="quick-preview-export-btn"
                    onClick={() => void handleStartExport('preview')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[var(--studio-accent-strong)] bg-[var(--studio-accent)]/10 hover:bg-[var(--studio-accent)]/18 border border-[var(--studio-accent)]/45 rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    <PlayCircle className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>5s Preview</span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={!audioBlob}
                  onClick={() => void handleStartExport()}
                  data-testid="start-export-btn"
                  className="inline-flex items-center gap-2 px-4 py-1.5 text-xs font-bold text-white bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-strong)] disabled:opacity-40 disabled:pointer-events-none rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  {rangeMode === 'preview' ? (
                    <PlayCircle className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : isAudioOnly ? (
                    <Headphones className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <Film className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>
                    {!audioBlob
                      ? 'Load Audio Track First'
                      : rangeMode === 'preview'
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
