import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Check,
  CheckCircle2,
  Clock,
  Cpu,
  Download,
  Film,
  Flame,
  Layers,
  ListPlus,
  Loader2,
  Play,
  ShieldCheck,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Zap,
} from 'lucide-react';
import type { ExportResolutionId } from '../types';
import { EXPORT_RESOLUTIONS } from '../utils/exportResolution';
import { formatElapsedClock } from '../utils/exportEta';
import { formatExportFileSize, type ExportCapabilities } from '../utils/hevcExport';
import {
  MEMORY_GUARD_SENSITIVITY_ORDER,
  MEMORY_GUARD_SENSITIVITY_PROFILES,
  type GpuUtilizationMode,
  type MemoryGuardSensitivity,
  type ServerSystemMemorySnapshot,
} from '../utils/exportResourceGuard';
import {
  getVideoEditorFormatSpec,
  getVideoEditorGpuEncoderLabel,
  VIDEO_EDITOR_FORMATS,
  type VideoEditorFormatId,
  type VideoEditorGpuBackend,
  type VideoExportAudioMixMode,
} from '../utils/videoEditorPro200';
import {
  mapVideoEditorDimensionsToResolutionId,
  summarizeVideoSequenceForExportModal,
  type VideoEditorExportJob,
} from '../utils/videoEditorExportBridge';
import {
  estimatePreExportVideoRender,
  formatBitrateKbps,
  formatEtaRemaining,
  type VideoExportJobStatus,
  type VideoExportPhase,
} from '../utils/videoExportProgress';
import {
  createDirectVideoFileExportJob,
  EXPORT_ORIENTATION_OPTIONS,
  inferOrientationFromDimensions,
  resolveOrientedDimensions,
  type ExportOrientationId,
} from '../utils/unifiedExportStudio';
import {
  clearCompletedRenderQueueItems,
  createSocialDeliveryBundleQueueItems,
  createVideoRenderQueueItem,
  enqueueRenderQueueItem,
  moveRenderQueueItem,
  removeRenderQueueItem,
  summarizeRenderQueue,
  type VideoRenderQueueItem,
} from '../utils/exportRenderQueue';
import {
  analyzeExportPreflight,
  sanitizeExportBaseName,
  SMART_VIDEO_DELIVERY_PRESETS,
  solveBitrateForTargetSize,
} from '../utils/exportOptimizer';
import {
  attachPictureOverlaysToFormData,
  attachTimelineAudioClipsToFormData,
} from '../utils/videoExportMediaCollector';

async function probeLocalVideoFile(file: File): Promise<{
  durationSec: number;
  width: number;
  height: number;
}> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const vid = document.createElement('video');
    vid.preload = 'metadata';
    const done = (durationSec: number, width: number, height: number) => {
      URL.revokeObjectURL(url);
      resolve({
        durationSec: Number.isFinite(durationSec) && durationSec > 0 ? durationSec : 10,
        width: width > 0 ? width : 1920,
        height: height > 0 ? height : 1080,
      });
    };
    const timeout = window.setTimeout(() => done(10, 1920, 1080), 4000);
    vid.onloadedmetadata = () => {
      window.clearTimeout(timeout);
      done(vid.duration, vid.videoWidth, vid.videoHeight);
    };
    vid.onerror = () => {
      window.clearTimeout(timeout);
      done(10, 1920, 1080);
    };
    vid.src = url;
  });
}

interface VideoSequenceExportViewProps {
  job: VideoEditorExportJob | null;
  capabilities: ExportCapabilities | null;
  exportGpuAcceleration: boolean;
  onChangeGpuAcceleration: (enabled: boolean) => void;
  gpuUtilizationMode: GpuUtilizationMode;
  onChangeGpuUtilizationMode: (mode: GpuUtilizationMode) => void;
  guardSensitivity: MemoryGuardSensitivity;
  onChangeGuardSensitivity: (level: MemoryGuardSensitivity) => void;
  serverMemory: ServerSystemMemorySnapshot | null;
  onLoadDirectVideoJob?: (job: VideoEditorExportJob) => void;
  onOpenVideoEditor?: () => void;
  studioAudioBlob?: Blob | null;
  studioTrackTitle?: string;
  onClose: () => void;
  onExportingChange?: (isExporting: boolean) => void;
}

const SEQUENCE_FPS_OPTIONS = [24, 30, 60] as const;

const PIPELINE_STAGES: ReadonlyArray<{ id: 'prepare' | 'encode' | 'mux' | 'ready'; label: string }> = [
  { id: 'prepare', label: 'Prepare' },
  { id: 'encode', label: 'Encode' },
  { id: 'mux', label: 'Mux' },
  { id: 'ready', label: 'Ready' },
];

function resolveStageIndex(
  uiStatus: 'idle' | 'preparing' | 'encoding' | 'done' | 'error' | 'cancelled',
  phase: VideoExportPhase | null
): number {
  if (uiStatus === 'idle' || uiStatus === 'cancelled') return -1;
  if (uiStatus === 'done' || phase === 'done') return 3;
  if (phase === 'muxing') return 2;
  if (phase === 'encoding' || phase === 'transitions' || uiStatus === 'encoding') return 1;
  return 0;
}

function formatEventTimestamp(sec: number): string {
  const safe = Math.max(0, Number.isFinite(sec) ? sec : 0);
  const mins = Math.floor(safe / 60);
  const rem = safe - mins * 60;
  return `${String(mins).padStart(2, '0')}:${rem < 10 ? '0' : ''}${rem.toFixed(1)}`;
}

export function VideoSequenceExportView({
  job,
  capabilities,
  exportGpuAcceleration,
  onChangeGpuAcceleration,
  gpuUtilizationMode,
  onChangeGpuUtilizationMode,
  guardSensitivity,
  onChangeGuardSensitivity,
  serverMemory,
  onLoadDirectVideoJob,
  onOpenVideoEditor,
  studioAudioBlob = null,
  studioTrackTitle = '',
  onClose,
  onExportingChange,
}: VideoSequenceExportViewProps) {
  const [formatId, setFormatId] = useState<VideoEditorFormatId>(
    job?.exportOptions.formatId ?? 'mp4-h264'
  );
  const [orientation, setOrientation] = useState<ExportOrientationId>(() =>
    job
      ? inferOrientationFromDimensions(
          job.exportOptions.width,
          job.exportOptions.height,
          job.transform.targetAspect
        )
      : '16:9'
  );
  const [resolutionId, setResolutionId] = useState<ExportResolutionId>(() =>
    job
      ? mapVideoEditorDimensionsToResolutionId(job.exportOptions.width, job.exportOptions.height)
      : 'fhd'
  );
  const [fps, setFps] = useState<24 | 25 | 30 | 50 | 60>(job?.exportOptions.fps ?? 30);
  const [bitrateMbps, setBitrateMbps] = useState<number>(job?.exportOptions.bitrateMbps ?? 18);
  const [replaceWithStudioAudio, setReplaceWithStudioAudio] = useState<boolean>(
    Boolean(job?.exportOptions.replaceWithStudioAudio && (job?.studioAudioBlob || studioAudioBlob))
  );
  const [audioMixMode, setAudioMixMode] = useState<VideoExportAudioMixMode>(
    job?.exportOptions.audioMixMode ?? 'mix'
  );
  const [customOutputName, setCustomOutputName] = useState<string>('');
  const [showAllFormats, setShowAllFormats] = useState<boolean>(false);
  const [targetSizeMb, setTargetSizeMb] = useState<number>(25);
  const [isProbingFiles, setIsProbingFiles] = useState<boolean>(false);

  const [status, setStatus] = useState<
    'idle' | 'preparing' | 'encoding' | 'done' | 'error' | 'cancelled'
  >('idle');
  const [liveStatus, setLiveStatus] = useState<VideoExportJobStatus | null>(null);
  const [localStatusMessage, setLocalStatusMessage] = useState<string>('');
  const [elapsedSec, setElapsedSec] = useState<number>(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const activeJobIdRef = useRef<string | null>(null);
  const pollTimerRef = useRef<number | null>(null);
  const startMsRef = useRef<number>(0);
  const directFileInputRef = useRef<HTMLInputElement | null>(null);

  const stopPolling = useCallback(() => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (!job) return;
    setFormatId(job.exportOptions.formatId);
    setOrientation(
      inferOrientationFromDimensions(
        job.exportOptions.width,
        job.exportOptions.height,
        job.transform.targetAspect
      )
    );
    setResolutionId(
      mapVideoEditorDimensionsToResolutionId(job.exportOptions.width, job.exportOptions.height)
    );
    setFps(job.exportOptions.fps);
    setBitrateMbps(job.exportOptions.bitrateMbps);
    setReplaceWithStudioAudio(
      Boolean(job.exportOptions.replaceWithStudioAudio && (job.studioAudioBlob || studioAudioBlob))
    );
    setAudioMixMode(job.exportOptions.audioMixMode ?? 'mix');
  }, [job?.id]);

  // Keep Audio Mix Mode and Studio Audio replacement live-synced when edited inside Video Editor
  useEffect(() => {
    if (!job) return;
    if (job.exportOptions.audioMixMode) {
      setAudioMixMode(job.exportOptions.audioMixMode);
    }
  }, [job?.exportOptions.audioMixMode]);

  useEffect(() => {
    if (!job) return;
    setReplaceWithStudioAudio(
      Boolean(job.exportOptions.replaceWithStudioAudio && (job.studioAudioBlob || studioAudioBlob))
    );
  }, [job?.exportOptions.replaceWithStudioAudio, job?.studioAudioBlob, studioAudioBlob]);

  useEffect(() => {
    return () => {
      stopPolling();
      abortRef.current?.abort();
      const pendingJobId = activeJobIdRef.current;
      if (pendingJobId) {
        activeJobIdRef.current = null;
        void fetch(`/api/video-editor/export/${encodeURIComponent(pendingJobId)}/cancel`, {
          method: 'POST',
        }).catch(() => {
          // Ignore unmount cleanup network error
        });
      }
    };
  }, [stopPolling]);

  const [renderQueue, setRenderQueue] = useState<VideoRenderQueueItem[]>([]);
  const [isRunningQueue, setIsRunningQueue] = useState(false);
  const cancelQueueRef = useRef(false);

  const isBusy = status === 'preparing' || status === 'encoding' || isRunningQueue;
  useEffect(() => {
    onExportingChange?.(isBusy);
  }, [isBusy, onExportingChange]);

  // Smooth wall-clock elapsed ticker while export is active
  useEffect(() => {
    if (!isBusy) return;
    const timer = window.setInterval(() => {
      if (startMsRef.current > 0) {
        setElapsedSec(Math.max(0, (performance.now() - startMsRef.current) / 1000));
      }
    }, 200);
    return () => window.clearInterval(timer);
  }, [isBusy]);

  const handleSelectDirectVideoFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0 || !onLoadDirectVideoJob) return;
    setIsProbingFiles(true);
    try {
      const files = Array.from(fileList);
      const probed = await Promise.all(
        files.map(async (file) => {
          const meta = await probeLocalVideoFile(file);
          return {
            name: file.name,
            sizeBytes: file.size,
            durationSec: meta.durationSec,
            width: meta.width,
            height: meta.height,
            fps: 30,
            file,
          };
        })
      );
      const nextJob = createDirectVideoFileExportJob(probed, studioAudioBlob, studioTrackTitle);
      setStatus('idle');
      setLiveStatus(null);
      setErrorMessage(null);
      onLoadDirectVideoJob(nextJob);
    } finally {
      setIsProbingFiles(false);
    }
  };

  const summary = useMemo(
    () =>
      job
        ? summarizeVideoSequenceForExportModal(job)
        : {
            sequenceName: 'No Video Loaded',
            clipCount: 0,
            totalDurationSec: 0,
            videoTrackCount: 0,
            pictureTrackCount: 0,
            audioTrackCount: 0,
            addedAudioClipCount: 0,
            activeOverlayCount: 0,
            activeFxCount: 0,
            zeroCopySourceCount: 0,
            transitionNames: [] as string[],
          },
    [job]
  );
  const formatSpec = getVideoEditorFormatSpec(formatId);
  const targetDims = useMemo(
    () => resolveOrientedDimensions(orientation, resolutionId),
    [orientation, resolutionId]
  );

  const isCpuOnlyFormat =
    formatId === 'webm-vp9' || formatId === 'mov-prores' || formatId === 'gif-hq';
  const activeBackend: VideoEditorGpuBackend =
    exportGpuAcceleration && !isCpuOnlyFormat && capabilities?.gpuAvailable
      ? (capabilities.activeBackend as VideoEditorGpuBackend)
      : 'cpu';
  const expectedEncoderLabel = getVideoEditorGpuEncoderLabel(formatId, activeBackend);
  const activeGuardProfile = MEMORY_GUARD_SENSITIVITY_PROFILES[guardSensitivity];

  const preEstimate = useMemo(
    () =>
      estimatePreExportVideoRender({
        durationSec: summary.totalDurationSec > 0 ? summary.totalDurationSec : 10,
        width: targetDims.width,
        height: targetDims.height,
        fps,
        bitrateMbps,
        backend: activeBackend,
        gpuUtilizationMode,
        clipCount: Math.max(1, summary.clipCount),
        hasTransitions: summary.transitionNames.length > 0,
        isCpuOnlyFormat,
      }),
    [
      summary.totalDurationSec,
      summary.clipCount,
      summary.transitionNames.length,
      targetDims.width,
      targetDims.height,
      fps,
      bitrateMbps,
      activeBackend,
      gpuUtilizationMode,
      isCpuOnlyFormat,
    ]
  );

  const safeSlug = sanitizeExportBaseName(
    customOutputName || job?.sequenceName || 'video-export',
    'video-export'
  );
  const outputFilename = `${safeSlug}-${resolutionId}-${fps}fps.${formatSpec.extension}`;

  const primarySourceAsset = job?.assets[0];
  const preflightReport = useMemo(
    () =>
      analyzeExportPreflight({
        sourceWidth: primarySourceAsset?.width,
        sourceHeight: primarySourceAsset?.height,
        targetWidth: targetDims.width,
        targetHeight: targetDims.height,
        fps,
        bitrateMbps,
        isCpuOnlyFormat,
        gpuAccelerationEnabled: exportGpuAcceleration,
        gpuAvailable: Boolean(capabilities?.gpuAvailable),
        gpuUtilizationMode,
        guardSensitivity,
        clipDurationSec: summary.totalDurationSec > 0 ? summary.totalDurationSec : 15,
      }),
    [
      primarySourceAsset?.width,
      primarySourceAsset?.height,
      targetDims.width,
      targetDims.height,
      fps,
      bitrateMbps,
      isCpuOnlyFormat,
      exportGpuAcceleration,
      capabilities?.gpuAvailable,
      gpuUtilizationMode,
      guardSensitivity,
      summary.totalDurationSec,
    ]
  );

  const sizeSolution = useMemo(
    () =>
      solveBitrateForTargetSize({
        targetMb: targetSizeMb,
        durationSec: summary.totalDurationSec > 0 ? summary.totalDurationSec : 30,
        fps,
      }),
    [targetSizeMb, summary.totalDurationSec, fps]
  );

  const handleApplyPreflightAutoOptimize = useCallback(() => {
    const p = preflightReport.patch;
    if (p.gpuAccelerationEnabled !== undefined) {
      onChangeGpuAcceleration(p.gpuAccelerationEnabled);
    }
    if (p.guardSensitivity !== undefined) {
      onChangeGuardSensitivity(p.guardSensitivity);
    }
    if (p.resolutionId !== undefined) {
      setResolutionId(p.resolutionId);
    }
    if (p.bitrateMbps !== undefined) {
      setBitrateMbps(p.bitrateMbps);
    }
  }, [preflightReport.patch, onChangeGpuAcceleration, onChangeGuardSensitivity]);

  const visibleVideoFormats = useMemo(() => {
    if (showAllFormats) return VIDEO_EDITOR_FORMATS;
    const base = VIDEO_EDITOR_FORMATS.slice(0, 6);
    if (base.some((f) => f.id === formatId)) return base;
    const activeFmt = VIDEO_EDITOR_FORMATS.find((f) => f.id === formatId);
    return activeFmt ? [...base.slice(0, 5), activeFmt] : base;
  }, [showAllFormats, formatId]);

  const handleCancel = useCallback(async () => {
    cancelQueueRef.current = true;
    stopPolling();
    abortRef.current?.abort();
    abortRef.current = null;
    const jobIdToCancel = activeJobIdRef.current;
    activeJobIdRef.current = null;
    setIsRunningQueue(false);
    setStatus('cancelled');
    setLocalStatusMessage('Export cancelled.');
    if (jobIdToCancel) {
      try {
        await fetch(`/api/video-editor/export/${encodeURIComponent(jobIdToCancel)}/cancel`, {
          method: 'POST',
        });
      } catch {
        // Ignore network errors on cancel
      }
    }
  }, [stopPolling]);

  const queueSummary = useMemo(() => summarizeRenderQueue(renderQueue), [renderQueue]);

  const handleAddCurrentToQueue = () => {
    if (!job) return;
    const item = createVideoRenderQueueItem({
      sequenceSlug: safeSlug,
      formatId,
      orientation,
      resolutionId,
      fps,
      bitrateMbps,
      replaceWithStudioAudio,
    });
    setRenderQueue((prev) => enqueueRenderQueueItem(prev, item));
  };

  const handleAddSocialBundleToQueue = () => {
    if (!job) return;
    const bundle = createSocialDeliveryBundleQueueItems(safeSlug, replaceWithStudioAudio);
    setRenderQueue((prev) => bundle.reduce((acc, item) => enqueueRenderQueueItem(acc, item), prev));
  };

  const attachFullTimelineLayersToFormData = useCallback(
    async (formData: FormData, effectiveStudioAudio: Blob | null) => {
      const [{ serializedAudioClips }, { serializedBrollClips }] = await Promise.all([
        attachTimelineAudioClipsToFormData({
          formData,
          audioClips: job?.audioClips ?? [],
          audioAssets: job?.audioAssets ?? [],
          videoAssets: job?.assets ?? [],
          studioAudioBlob: effectiveStudioAudio,
        }),
        attachPictureOverlaysToFormData({
          formData,
          brollClips: job?.brollClips ?? [],
          pictureAssets: job?.pictureAssets ?? [],
        }),
      ]);
      return { serializedAudioClips, serializedBrollClips };
    },
    [job]
  );

  const runQueueItemExport = async (item: VideoRenderQueueItem): Promise<{
    downloadUrl: string | null;
    filename: string;
    outputBytes: number;
  }> => {
    if (!job) throw new Error('No video sequence loaded.');
    const controller = new AbortController();
    abortRef.current = controller;
    setLiveStatus(null);
    setStatus('preparing');
    setElapsedSec(0);
    startMsRef.current = performance.now();
    setLocalStatusMessage(`Queue: Preparing ${item.label}...`);

    const formData = new FormData();
    const mediaIds: Array<string | null> = [];
    let attachedFileCount = 0;

    for (let i = 0; i < job.assets.length; i++) {
      const asset = job.assets[i];
      if (asset.serverMediaId) {
        mediaIds.push(asset.serverMediaId);
      } else {
        mediaIds.push(null);
        if (asset.file) {
          formData.append('videos', asset.file, asset.file.name || asset.name);
          attachedFileCount += 1;
        }
      }
    }

    let exportClips = job.clips;
    const hasAnyZeroCopy = mediaIds.some(Boolean);
    if (!hasAnyZeroCopy && attachedFileCount === 0 && job.captureDemoBlob) {
      const demoBlob = await job.captureDemoBlob();
      formData.append('videos', demoBlob, `${safeSlug}-source.webm`);
      exportClips = job.clips.map((c) => ({
        ...c,
        fileIndex: 0,
        trimStartSec: Math.min(c.trimStartSec, 1.5),
        trimEndSec: Math.min(c.trimEndSec, 3.5),
        sourceDurationSec: 3.5,
      }));
    }

    const effectiveStudioAudio = job.studioAudioBlob || studioAudioBlob;
    if (item.replaceWithStudioAudio && effectiveStudioAudio) {
      formData.append('audio', effectiveStudioAudio, 'studio-master-audio.wav');
    }
    const { serializedAudioClips, serializedBrollClips } = await attachFullTimelineLayersToFormData(
      formData,
      effectiveStudioAudio
    );

    const itemSlug = `${safeSlug}-${item.orientation.replace(':', 'x')}-${item.resolutionId}`;
    const manifest = {
      clips: exportClips,
      mediaIds,
      brollClips: serializedBrollClips,
      gaussianBlurs: job.gaussianBlurs ?? [],
      colorWheels: job.colorWheels,
      toneCurves: job.toneCurves,
      chromaKey: job.chromaKey,
      frameMask: job.frameMask,
      stabilizeLens: job.stabilizeLens,
      cinemaFrameOverlay: job.cinemaFrameOverlay,
      titleClips: job.titleClips ?? [],
      titleOverlay: job.titleOverlay,
      captions: job.captions ?? [],
      captionsBurnIn: Boolean(job.captionsBurnIn),
      audioClips: serializedAudioClips,
      tracks: (job.tracks ?? []).map((t) => ({
        id: t.id,
        kind: t.kind,
        visible: t.visible !== false,
        muted: Boolean(t.muted),
        solo: Boolean(t.solo),
        volumePct: t.volumePct ?? 100,
      })),
      grade: job.grade,
      transform: {
        ...job.transform,
        targetAspect: item.orientation,
      },
      exportOptions: {
        ...job.exportOptions,
        formatId: item.formatId,
        width: item.width,
        height: item.height,
        fps: item.fps,
        bitrateMbps: item.bitrateMbps,
        replaceWithStudioAudio: Boolean(item.replaceWithStudioAudio && effectiveStudioAudio),
        audioMixMode,
      },
      filename: itemSlug,
      gpuAcceleration: exportGpuAcceleration,
      gpuUtilizationMode,
    };
    formData.append('manifest', JSON.stringify(manifest));

    const startResp = await fetch('/api/video-editor/export/start', {
      method: 'POST',
      body: formData,
      signal: controller.signal,
    });
    if (!startResp.ok) {
      const errPayload = (await startResp.json().catch(() => ({}))) as { error?: string };
      throw new Error(errPayload.error || `Queue export failed (${startResp.status}).`);
    }

    const started = (await startResp.json()) as { jobId: string; status: VideoExportJobStatus };
    activeJobIdRef.current = started.jobId;
    setLiveStatus(started.status);
    setStatus('encoding');

    return new Promise((resolve, reject) => {
      const poll = async () => {
        if (cancelQueueRef.current) {
          stopPolling();
          reject(new Error('Cancelled'));
          return;
        }
        try {
          const statusResp = await fetch(
            `/api/video-editor/export/${encodeURIComponent(started.jobId)}/status`,
            { cache: 'no-store' }
          );
          if (!statusResp.ok) return;
          const snapshot = (await statusResp.json()) as VideoExportJobStatus;
          setLiveStatus(snapshot);
          if (snapshot.elapsedSec > 0) setElapsedSec(snapshot.elapsedSec);
          setRenderQueue((prev) =>
            prev.map((q) =>
              q.id === item.id
                ? { ...q, progressPct: Math.max(2, Math.min(99, snapshot.progressPct || 0)) }
                : q
            )
          );
          if (snapshot.phase === 'done') {
            stopPolling();
            activeJobIdRef.current = null;
            resolve({
              downloadUrl: snapshot.downloadUrl ?? null,
              filename: snapshot.filename || `${itemSlug}.mp4`,
              outputBytes: snapshot.outputBytes || 0,
            });
          } else if (snapshot.phase === 'error' || snapshot.phase === 'cancelled') {
            stopPolling();
            activeJobIdRef.current = null;
            reject(new Error(snapshot.error || 'Queue render failed.'));
          }
        } catch {
          // retry next tick
        }
      };
      void poll();
      pollTimerRef.current = window.setInterval(() => void poll(), 350);
    });
  };

  const handleRunRenderQueue = async () => {
    if (isBusy || !job) return;
    const queuedItems = renderQueue.filter((i) => i.status === 'queued' || i.status === 'error');
    if (queuedItems.length === 0) return;
    cancelQueueRef.current = false;
    setIsRunningQueue(true);
    setErrorMessage(null);

    try {
      for (const item of queuedItems) {
        if (cancelQueueRef.current) break;
        setRenderQueue((prev) =>
          prev.map((q) =>
            q.id === item.id ? { ...q, status: 'rendering', progressPct: 2, errorMessage: undefined } : q
          )
        );
        try {
          const result = await runQueueItemExport(item);
          setRenderQueue((prev) =>
            prev.map((q) =>
              q.id === item.id
                ? {
                    ...q,
                    status: 'done',
                    progressPct: 100,
                    downloadUrl: result.downloadUrl,
                    outputFilename: result.filename,
                    outputBytes: result.outputBytes,
                  }
                : q
            )
          );
          if (result.downloadUrl) {
            const link = document.createElement('a');
            link.href = result.downloadUrl;
            link.download = result.filename;
            document.body.appendChild(link);
            link.click();
            link.remove();
          }
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Queue render failed.';
          setRenderQueue((prev) =>
            prev.map((q) =>
              q.id === item.id
                ? {
                    ...q,
                    status: cancelQueueRef.current ? 'queued' : 'error',
                    errorMessage: cancelQueueRef.current ? undefined : msg,
                  }
                : q
            )
          );
          if (cancelQueueRef.current) break;
        }
      }
      if (!cancelQueueRef.current) {
        setStatus('done');
        setLocalStatusMessage('Batch render queue finished.');
      }
    } finally {
      abortRef.current = null;
      setIsRunningQueue(false);
    }
  };

  const handleStartSequenceExport = async () => {
    if (isBusy || !job) return;
    stopPolling();
    setLiveStatus(null);
    setErrorMessage(null);
    setStatus('preparing');
    setElapsedSec(0);
    setLocalStatusMessage('Staging sequence sources & initializing FFmpeg pipeline...');
    startMsRef.current = performance.now();

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const formData = new FormData();
      const mediaIds: Array<string | null> = [];
      let attachedFileCount = 0;

      for (let i = 0; i < job.assets.length; i++) {
        const asset = job.assets[i];
        if (asset.serverMediaId) {
          mediaIds.push(asset.serverMediaId);
        } else {
          mediaIds.push(null);
          if (asset.file) {
            formData.append('videos', asset.file, asset.file.name || asset.name);
            attachedFileCount += 1;
          }
        }
      }

      let exportClips = job.clips;
      const hasAnyZeroCopy = mediaIds.some(Boolean);
      if (!hasAnyZeroCopy && attachedFileCount === 0 && job.captureDemoBlob) {
        setLocalStatusMessage('Capturing sequence preview source for hardware encode...');
        const demoBlob = await job.captureDemoBlob();
        if (controller.signal.aborted) return;
        formData.append('videos', demoBlob, `${safeSlug}-source.webm`);
        exportClips = job.clips.map((c) => ({
          ...c,
          fileIndex: 0,
          trimStartSec: Math.min(c.trimStartSec, 1.5),
          trimEndSec: Math.min(c.trimEndSec, 3.5),
          sourceDurationSec: 3.5,
        }));
      }

      const effectiveStudioAudio = job.studioAudioBlob || studioAudioBlob;
      if (replaceWithStudioAudio && effectiveStudioAudio) {
        formData.append('audio', effectiveStudioAudio, 'studio-master-audio.wav');
      }
      const { serializedAudioClips, serializedBrollClips } = await attachFullTimelineLayersToFormData(
        formData,
        effectiveStudioAudio
      );

      const manifest = {
        clips: exportClips,
        mediaIds,
        brollClips: serializedBrollClips,
        gaussianBlurs: job.gaussianBlurs ?? [],
        colorWheels: job.colorWheels,
        toneCurves: job.toneCurves,
        chromaKey: job.chromaKey,
        frameMask: job.frameMask,
        stabilizeLens: job.stabilizeLens,
        cinemaFrameOverlay: job.cinemaFrameOverlay,
        titleClips: job.titleClips ?? [],
        titleOverlay: job.titleOverlay,
        captions: job.captions ?? [],
        captionsBurnIn: Boolean(job.captionsBurnIn),
        audioClips: serializedAudioClips,
        tracks: (job.tracks ?? []).map((t) => ({
          id: t.id,
          kind: t.kind,
          visible: t.visible !== false,
          muted: Boolean(t.muted),
          solo: Boolean(t.solo),
          volumePct: t.volumePct ?? 100,
        })),
        grade: job.grade,
        transform: {
          ...job.transform,
          targetAspect: orientation,
        },
        exportOptions: {
          ...job.exportOptions,
          formatId,
          width: targetDims.width,
          height: targetDims.height,
          fps,
          bitrateMbps,
          replaceWithStudioAudio: Boolean(replaceWithStudioAudio && effectiveStudioAudio),
          audioMixMode,
        },
        filename: safeSlug,
        gpuAcceleration: exportGpuAcceleration,
        gpuUtilizationMode,
      };
      formData.append('manifest', JSON.stringify(manifest));

      setLocalStatusMessage('Starting live-tracked hardware encoder...');
      const startResp = await fetch('/api/video-editor/export/start', {
        method: 'POST',
        body: formData,
        signal: controller.signal,
      });

      if (!startResp.ok) {
        let message = `Video sequence export failed (${startResp.status}).`;
        try {
          const payload = (await startResp.json()) as { error?: string };
          if (payload.error) message = payload.error;
        } catch {
          // keep default message
        }
        throw new Error(message);
      }

      const started = (await startResp.json()) as {
        jobId: string;
        status: VideoExportJobStatus;
      };
      if (controller.signal.aborted) {
        void fetch(`/api/video-editor/export/${encodeURIComponent(started.jobId)}/cancel`, {
          method: 'POST',
        }).catch(() => {});
        return;
      }

      activeJobIdRef.current = started.jobId;
      setLiveStatus(started.status);
      setStatus('encoding');

      const pollOnce = async () => {
        const currentId = activeJobIdRef.current;
        if (!currentId) return;
        try {
          const statusResp = await fetch(
            `/api/video-editor/export/${encodeURIComponent(currentId)}/status`,
            { cache: 'no-store' }
          );
          if (!statusResp.ok) {
            if (statusResp.status === 404) {
              stopPolling();
              activeJobIdRef.current = null;
              setStatus('error');
              setErrorMessage('Export session expired on server.');
            }
            return;
          }
          const snapshot = (await statusResp.json()) as VideoExportJobStatus;
          if (activeJobIdRef.current !== currentId) return;
          setLiveStatus(snapshot);
          if (snapshot.elapsedSec > 0) {
            setElapsedSec(snapshot.elapsedSec);
          }

          if (snapshot.phase === 'done') {
            stopPolling();
            activeJobIdRef.current = null;
            setStatus('done');
          } else if (snapshot.phase === 'error') {
            stopPolling();
            activeJobIdRef.current = null;
            setStatus('error');
            setErrorMessage(snapshot.error || 'Video sequence export failed.');
          } else if (snapshot.phase === 'cancelled') {
            stopPolling();
            activeJobIdRef.current = null;
            setStatus('cancelled');
          }
        } catch {
          // Transient poll hiccup — next tick will retry
        }
      };

      void pollOnce();
      pollTimerRef.current = window.setInterval(() => {
        void pollOnce();
      }, 300);
    } catch (err) {
      if (controller.signal.aborted) return;
      stopPolling();
      activeJobIdRef.current = null;
      setStatus('error');
      setErrorMessage(err instanceof Error ? err.message : 'Failed to export video sequence.');
    } finally {
      abortRef.current = null;
    }
  };

  // Derived telemetry values for clean unified rendering across idle / active / done
  const activeStageIdx = resolveStageIndex(status, liveStatus?.phase ?? null);
  const progressPct =
    status === 'done'
      ? 100
      : isBusy
        ? Math.max(status === 'preparing' ? 3 : 6, Math.min(99.5, liveStatus?.progressPct ?? 4))
        : 0;

  const displayElapsed =
    status === 'done'
      ? liveStatus?.elapsedSec ?? elapsedSec
      : isBusy
        ? Math.max(elapsedSec, liveStatus?.elapsedSec ?? 0)
        : 0;

  const displayTotalFrames = liveStatus?.totalFrames ?? preEstimate.estimatedTotalFrames;
  const displayRenderedFrames =
    status === 'done' ? displayTotalFrames : liveStatus?.framesRendered ?? 0;
  const displayFps = liveStatus?.currentFps ?? 0;
  const displaySpeedX = liveStatus?.speedX ?? 0;
  const displayBitrate = liveStatus?.bitrateKbps ?? null;
  const displayOutputBytes = liveStatus?.outputBytes ?? 0;
  const displayEstTotalBytes =
    liveStatus?.estimatedTotalBytes ?? preEstimate.estimatedOutputBytes;
  const displayEncoder = liveStatus?.encoderName || expectedEncoderLabel;
  const displayWorkers = liveStatus?.parallelWorkers ?? 1;
  const displayDownloadUrl = status === 'done' ? liveStatus?.downloadUrl ?? null : null;
  const displayFilename = liveStatus?.filename || outputFilename;
  const activeMessage =
    liveStatus?.statusMessage ||
    localStatusMessage ||
    `Encoding ${summary.clipCount} clip${summary.clipCount === 1 ? '' : 's'} with ${displayEncoder}...`;

  const preExportEtaCopy = formatEtaRemaining(preEstimate.estimatedRenderSec).replace(
    /\s*left$/i,
    ''
  );
  const recentEvents = liveStatus?.events ? liveStatus.events.slice(-5).reverse() : [];

  return (
    <div
      data-testid="video-sequence-export-view"
      className="flex-1 min-h-0 flex flex-col overflow-hidden bg-[#0a0d13]"
    >
      <input
        ref={directFileInputRef}
        type="file"
        multiple
        accept="video/*,.mp4,.mov,.mkv,.webm,.avi,.m4v"
        className="hidden"
        onChange={(e) => {
          void handleSelectDirectVideoFiles(e.target.files);
          e.target.value = '';
        }}
      />

      {/* 3-COLUMN NORMAL VIDEO EXPORT WORKSPACE */}
      <div className="flex-1 min-h-0 overflow-y-auto lg:overflow-hidden studio-scroll grid grid-cols-1 lg:grid-cols-12">
        {/* COLUMN 1: SEQUENCE SPEC, FORMAT, RESOLUTION & BITRATE */}
        <div className="lg:col-span-4 p-3.5 space-y-2.5 lg:overflow-y-auto studio-scroll lg:border-r border-[rgba(234,241,255,0.09)]">
          {/* Sequence Summary or Direct Video Picker */}
          {job ? (
            <div
              data-testid="video-sequence-summary-card"
              className="pb-2.5 border-b border-[rgba(234,241,255,0.09)] space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="inline-flex items-center gap-2 text-[13px] font-semibold text-[#f5f5f8] min-w-0">
                  <Layers className="w-3.5 h-3.5 text-[var(--studio-accent-strong)] shrink-0" aria-hidden="true" />
                  <span className="truncate">{summary.sequenceName}</span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-xs font-mono tabular-nums text-[#74b9ff]">
                    {formatElapsedClock(summary.totalDurationSec)}
                  </span>
                  {onLoadDirectVideoJob && !isBusy && (
                    <button
                      type="button"
                      data-testid="video-export-load-file-btn"
                      onClick={() => directFileInputRef.current?.click()}
                      className="text-[10.5px] font-medium text-[#8d96aa] hover:text-[#f5f5f8] transition-colors"
                    >
                      Replace
                    </button>
                  )}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono tabular-nums text-[#9aa3b5]">
                <span>
                  <strong className="text-[#e6ecf8] font-medium">{summary.clipCount}</strong>{' '}
                  clip{summary.clipCount === 1 ? '' : 's'}
                </span>
                <span className="text-[#4a5468]">·</span>
                <span>
                  {summary.videoTrackCount}V / {summary.pictureTrackCount}P / {summary.audioTrackCount}A
                </span>
                <span className="text-[#4a5468]">·</span>
                <span className="text-emerald-300">
                  {summary.zeroCopySourceCount > 0
                    ? `${summary.zeroCopySourceCount} Zero-Copy`
                    : 'Direct File'}
                </span>
                {(summary.activeFxCount > 0 ||
                  summary.activeOverlayCount > 0 ||
                  summary.addedAudioClipCount > 0) && (
                  <>
                    <span className="text-[#4a5468]">·</span>
                    <span
                      data-testid="video-sequence-fx-summary"
                      className="text-indigo-300"
                    >
                      {[
                        summary.addedAudioClipCount > 0
                          ? `${summary.addedAudioClipCount} Audio`
                          : '',
                        summary.activeOverlayCount > 0
                          ? `${summary.activeOverlayCount} Overlay${summary.activeOverlayCount === 1 ? '' : 's'}`
                          : '',
                        summary.activeFxCount > 0 ? `${summary.activeFxCount} FX` : '',
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  </>
                )}
              </div>
              {summary.transitionNames.length > 0 && (
                <div className="text-[11px] text-[#8d96aa] truncate">
                  Transitions:{' '}
                  <span className="text-[#cbd5e8]">{summary.transitionNames.join(', ')}</span>
                </div>
              )}
            </div>
          ) : (
            <div
              data-testid="video-sequence-empty-source"
              className="pb-2.5 border-b border-[rgba(234,241,255,0.09)] space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[#f5f5f8]">
                  <Film className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" aria-hidden="true" />
                  <span>Video Source</span>
                </span>
                <span className="text-[10px] font-mono text-[#7e879c]">MP4 · MOV · MKV · WebM</span>
              </div>
              <p className="text-[10.5px] text-[#9aa3b5] leading-snug">
                Load video file(s) for direct GPU transcoding, or arrange cuts and transitions in Video Editor.
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isProbingFiles}
                  data-testid="video-export-select-files-btn"
                  onClick={() => directFileInputRef.current?.click()}
                  className="inline-flex items-center justify-center gap-1.5 flex-1 py-1.5 px-2.5 rounded-lg bg-[#121c2c] hover:bg-[#192840] border border-[#2d8ceb]/70 text-[11.5px] font-semibold text-[#e6f2ff] transition-colors"
                >
                  <Upload className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" aria-hidden="true" />
                  <span>{isProbingFiles ? 'Reading metadata…' : 'Select Video File(s)'}</span>
                </button>
                {onOpenVideoEditor && (
                  <button
                    type="button"
                    data-testid="video-export-open-editor-btn"
                    onClick={onOpenVideoEditor}
                    className="inline-flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-lg bg-[#070a10] hover:bg-[#111724] border border-[rgba(234,241,255,0.14)] text-[11.5px] font-medium text-[#cbd5e8] transition-colors whitespace-nowrap"
                  >
                    <Layers className="w-3.5 h-3.5 text-[#74b9ff]" aria-hidden="true" />
                    <span>Video Editor</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* 1-Click Smart Platform Delivery Presets */}
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-mono uppercase tracking-wider text-[#9aa3b5]">
                Smart Delivery Presets
              </span>
              <span className="text-[10px] text-[#7c8599]">1-Click Spec</span>
            </div>
            <div
              data-testid="video-export-smart-presets"
              className="grid grid-cols-4 gap-1"
            >
              {SMART_VIDEO_DELIVERY_PRESETS.map((preset) => {
                const active =
                  formatId === preset.videoEditorFormatId &&
                  orientation === preset.orientation &&
                  resolutionId === preset.resolutionId &&
                  fps === preset.fps;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    disabled={isBusy}
                    aria-pressed={active}
                    data-testid={`video-export-preset-${preset.id}`}
                    title={preset.platformHint}
                    onClick={() => {
                      setFormatId(preset.videoEditorFormatId);
                      setOrientation(preset.orientation);
                      if (preset.targetMaxMb) {
                        setTargetSizeMb(preset.targetMaxMb);
                        const solved = solveBitrateForTargetSize({
                          targetMb: preset.targetMaxMb,
                          durationSec: summary.totalDurationSec > 0 ? summary.totalDurationSec : 30,
                          fps: preset.fps,
                        });
                        setResolutionId(solved.recommendedResolution);
                        setFps(solved.recommendedFps);
                        setBitrateMbps(Math.max(4, Math.round(solved.videoBitrateMbps)));
                      } else {
                        setResolutionId(preset.resolutionId);
                        setFps(preset.fps);
                        setBitrateMbps(preset.bitrateMbps);
                      }
                    }}
                    className={`px-1.5 py-1 rounded-md border text-[10px] font-medium text-center truncate disabled:opacity-50 ${
                      active
                        ? 'bg-[var(--studio-accent)] border-[var(--studio-accent)] text-white font-semibold'
                        : 'bg-[#070a10] border-[rgba(234,241,255,0.1)] text-[#b8c1d4] hover:border-[rgba(234,241,255,0.24)] hover:text-white'
                    }`}
                  >
                    {preset.shortLabel}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Output Filename */}
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="video-export-filename"
                className="text-[10px] font-mono uppercase tracking-wider text-[#9aa3b5]"
              >
                Output Filename
              </label>
              <span className="text-[10px] font-mono text-[#74b9ff]">
                .{formatSpec.extension}
              </span>
            </div>
            <input
              id="video-export-filename"
              type="text"
              disabled={isBusy}
              data-testid="video-export-filename-input"
              value={customOutputName}
              onChange={(e) => setCustomOutputName(e.target.value)}
              placeholder={sanitizeExportBaseName(job?.sequenceName || 'video-export', 'video-export')}
              className="w-full px-2.5 py-1 rounded-md bg-[#070a10] border border-[rgba(234,241,255,0.12)] text-xs font-mono text-[#f5f5f8] placeholder:text-[#5c6578] focus:outline-none focus:border-[var(--studio-accent)] disabled:opacity-55"
            />
          </div>

          {/* Video Format & Codec Grid (6 Popular or All 12) */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-mono uppercase tracking-wider text-[#9aa3b5]">
                Format &amp; Codec
              </span>
              <button
                type="button"
                data-testid="video-export-toggle-all-formats"
                onClick={() => setShowAllFormats((prev) => !prev)}
                className="text-[10px] font-mono text-[#4da6ff] hover:text-[#82c2ff] transition-colors"
              >
                {showAllFormats
                  ? 'Show Top 6'
                  : `All ${VIDEO_EDITOR_FORMATS.length} Formats`}
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {visibleVideoFormats.map((fmt) => {
                const active = formatId === fmt.id;
                return (
                  <button
                    key={fmt.id}
                    type="button"
                    disabled={isBusy}
                    aria-pressed={active}
                    data-testid={`video-export-format-${fmt.id}`}
                    onClick={() => {
                      setFormatId(fmt.id);
                      setBitrateMbps(fmt.defaultBitrateMbps);
                    }}
                    className={`p-1.5 rounded-lg border text-left ${
                      active
                        ? 'bg-[#121c2c] border-[#2d8ceb] text-[#f5f5f8]'
                        : 'bg-[#070a10] border-[rgba(234,241,255,0.09)] text-[#a0a5b4] hover:border-[rgba(234,241,255,0.2)] hover:text-[#f5f5f8]'
                    } disabled:opacity-55`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-semibold text-[#f5f5f8] truncate">
                        {fmt.shortLabel}
                      </span>
                      <span className="text-[9.5px] font-mono text-[#74b9ff] uppercase shrink-0">
                        .{fmt.extension}
                      </span>
                    </div>
                    <p className="text-[9.5px] text-[#8d96aa] mt-0.5 line-clamp-1">
                      {fmt.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Orientation (Horizontal / Vertical / Square / Portrait) + Resolution + FPS + Bitrate */}
          <div className="space-y-2 pt-2 border-t border-[rgba(234,241,255,0.09)]">
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-mono uppercase tracking-wider text-[#9aa3b5]">
                  Orientation &amp; Aspect
                </span>
                <span className="text-[10px] font-mono text-[#4da6ff]">
                  {EXPORT_ORIENTATION_OPTIONS.find((o) => o.id === orientation)?.shortLabel}
                </span>
              </div>
              <div
                role="group"
                aria-label="Video export orientation"
                data-testid="video-export-orientation-group"
                className="grid grid-cols-2 sm:grid-cols-4 gap-1 bg-[#141414] p-1 rounded-md border border-[rgba(255,255,255,0.09)]"
              >
                {EXPORT_ORIENTATION_OPTIONS.map((opt) => {
                  const active = orientation === opt.id;
                  const boxClass =
                    opt.id === '16:9'
                      ? 'w-3.5 h-2'
                      : opt.id === '9:16'
                        ? 'w-2 h-3.5'
                        : opt.id === '4:5'
                          ? 'w-2.5 h-3'
                          : 'w-2.5 h-2.5';
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={isBusy}
                      data-testid={`video-export-orient-${opt.id.replace(':', '-')}`}
                      aria-pressed={active}
                      title={`${opt.shortLabel} (${opt.platformHint})`}
                      onClick={() => setOrientation(opt.id)}
                      className={`flex items-center justify-center gap-1 py-1 px-1 rounded-md text-[10.5px] font-medium whitespace-nowrap ${
                        active
                          ? 'bg-[var(--studio-accent)] text-white font-semibold'
                          : 'bg-transparent text-[#a3a3a3] hover:text-white hover:bg-white/5'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`inline-block rounded-[1px] border shrink-0 ${boxClass} ${
                          active ? 'border-white bg-white/20' : 'border-current opacity-70'
                        }`}
                      />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-mono uppercase tracking-wider text-[#9aa3b5]">
                  Resolution
                </span>
                <span
                  data-testid="video-export-resolution-readout"
                  className="text-[10.5px] font-mono tabular-nums text-[#e6ecf8]"
                >
                  {targetDims.width}×{targetDims.height} ({orientation})
                </span>
              </div>
              <div className="grid grid-cols-4 gap-1 bg-[#070a10] p-1 rounded-lg border border-[rgba(234,241,255,0.09)]">
                {EXPORT_RESOLUTIONS.map((res) => {
                  const active = resolutionId === res.id;
                  return (
                    <button
                      key={res.id}
                      type="button"
                      disabled={isBusy}
                      aria-pressed={active}
                      data-testid={`video-export-res-${res.id}`}
                      onClick={() => setResolutionId(res.id)}
                      className={`py-1 px-1.5 rounded-md text-[11px] font-medium ${
                        active
                          ? 'bg-[var(--studio-accent)] text-white font-semibold border border-[var(--studio-accent)]'
                          : 'text-[#9aa3b5] hover:text-[#f5f5f8] border border-transparent'
                      }`}
                    >
                      {res.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-0.5">
              <div className="space-y-1">
                <span className="block text-[10px] font-mono uppercase tracking-wider text-[#9aa3b5]">
                  Frame Rate
                </span>
                <div className="grid grid-cols-3 gap-1 bg-[#070a10] p-0.5 rounded-lg border border-[rgba(234,241,255,0.09)]">
                  {SEQUENCE_FPS_OPTIONS.map((f) => {
                    const active = fps === f;
                    return (
                      <button
                        key={f}
                        type="button"
                        disabled={isBusy}
                        aria-pressed={active}
                        onClick={() => setFps(f)}
                        className={`py-1 rounded-md text-[10.5px] font-mono tabular-nums font-medium ${
                          active
                            ? 'bg-[var(--studio-accent)] text-white font-semibold border border-[var(--studio-accent)]'
                            : 'text-[#9aa3b5] hover:text-[#f5f5f8] border border-transparent'
                        }`}
                      >
                        {f}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-[10px] font-mono">
                  <span className="uppercase tracking-wider text-[#9aa3b5]">Bitrate</span>
                  <span className="text-[#74b9ff] tabular-nums">{bitrateMbps} Mbps</span>
                </div>
                <input
                  type="range"
                  min={4}
                  max={120}
                  step={2}
                  disabled={isBusy}
                  value={bitrateMbps}
                  onChange={(e) => setBitrateMbps(Number(e.target.value))}
                  aria-label="Target video bitrate in Mbps"
                  className="w-full accent-[#2d8ceb] cursor-pointer mt-1.5"
                />
              </div>
            </div>

            {formatSpec.supportsAudio && (
              <div
                data-testid="video-export-audio-mix-mode"
                className="space-y-1.5 pt-2 border-t border-[rgba(234,241,255,0.08)]"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-mono uppercase tracking-wider text-[#9aa3b5]">
                    Audio Track Export Mix
                  </span>
                  <span className="text-[10px] font-mono text-emerald-300">
                    {summary.addedAudioClipCount > 0
                      ? `${summary.addedAudioClipCount} Added Clip${summary.addedAudioClipCount === 1 ? '' : 's'}`
                      : 'Video Audio Ready'}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1 bg-[#070a10] p-0.5 rounded-lg border border-[rgba(234,241,255,0.09)]">
                  {(
                    [
                      { id: 'mix', label: 'Original + Added' },
                      { id: 'added-only', label: 'Added Only' },
                      { id: 'original-only', label: 'Original Only' },
                    ] as const
                  ).map((opt) => {
                    const active = audioMixMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={isBusy}
                        aria-pressed={active}
                        data-testid={`video-export-audio-mix-${opt.id}`}
                        onClick={() => setAudioMixMode(opt.id)}
                        className={`py-1 px-1 rounded-md text-[10px] font-medium truncate transition-colors ${
                          active
                            ? 'bg-emerald-600 text-white font-semibold border border-emerald-400'
                            : 'text-[#9aa3b5] hover:text-[#f5f5f8] border border-transparent'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
                <p className="text-[10px] text-[#7c8599] leading-snug">
                  {audioMixMode === 'mix'
                    ? 'Mixes original video sound together with all trimmed A2/A3+ audio lane clips.'
                    : audioMixMode === 'added-only'
                      ? 'Mutes original camera audio and exports only your added timeline audio clips.'
                      : 'Exports only the original video sound and skips added audio lanes.'}
                </p>
              </div>
            )}

            {(job?.studioAudioBlob || studioAudioBlob) && formatSpec.supportsAudio && (
              <label className="flex items-center justify-between gap-2 pt-1.5 text-[11px] text-[#cbd3e3] cursor-pointer">
                <span>Replace video audio with Audio Studio track</span>
                <input
                  type="checkbox"
                  disabled={isBusy}
                  checked={replaceWithStudioAudio}
                  onChange={(e) => setReplaceWithStudioAudio(e.target.checked)}
                  className="accent-[#2d8ceb]"
                />
              </label>
            )}
          </div>
        </div>

        {/* COLUMN 2: HARDWARE ACCELERATION & MEMORY GUARD */}
        <div className="lg:col-span-3 p-4 flex flex-col gap-4 lg:overflow-y-auto studio-scroll lg:border-r border-[rgba(234,241,255,0.09)]">
          {/* GPU Hardware Encoder */}
          <div
            data-testid="video-export-gpu-card"
            className="pb-4 border-b border-[rgba(234,241,255,0.09)] space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#f5f5f8]">
                <Cpu className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" aria-hidden="true" />
                <span>GPU Encoding</span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={exportGpuAcceleration && !isCpuOnlyFormat}
                disabled={isBusy || isCpuOnlyFormat}
                data-testid="video-export-gpu-toggle"
                onClick={() => onChangeGpuAcceleration(!exportGpuAcceleration)}
                className={`px-2 py-0.5 rounded text-[10.5px] font-mono font-semibold border transition-colors ${
                  exportGpuAcceleration && !isCpuOnlyFormat
                    ? 'bg-[var(--studio-accent)]/12 border-[var(--studio-accent)]/55 text-[var(--studio-accent-strong)]'
                    : 'bg-[#111520] border-[rgba(234,241,255,0.14)] text-[#9aa3b5]'
                }`}
              >
                {isCpuOnlyFormat ? 'CPU Format' : exportGpuAcceleration ? 'GPU ON' : 'CPU Only'}
              </button>
            </div>

            <div className="flex items-center justify-between gap-2 text-[11px] py-1.5 px-2.5 rounded-lg bg-[#070a10] border border-[rgba(234,241,255,0.08)]">
              <span className="text-[#8d96aa]">Encoder</span>
              <span
                data-testid="video-export-encoder-label"
                className="font-mono text-[var(--studio-accent-strong)] font-medium truncate"
              >
                {expectedEncoderLabel}
              </span>
            </div>

            {!isCpuOnlyFormat && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 text-[10.5px] font-mono uppercase tracking-wider text-[#9aa3b5]">
                    <Flame className="w-3 h-3 text-amber-400" aria-hidden="true" />
                    <span>GPU Load</span>
                  </span>
                  <span className="text-[10.5px] font-mono text-amber-300">
                    {gpuUtilizationMode === 'max-gpu' ? 'Max Turbo' : 'Balanced'}
                  </span>
                </div>
                <div
                  role="radiogroup"
                  aria-label="GPU Utilization Target"
                  className="grid grid-cols-2 gap-1 bg-[#070a10] p-0.5 rounded-lg border border-[rgba(234,241,255,0.09)]"
                >
                  <button
                    type="button"
                    role="radio"
                    aria-checked={gpuUtilizationMode === 'balanced'}
                    disabled={isBusy}
                    data-testid="export-gpu-util-balanced"
                    onClick={() => onChangeGpuUtilizationMode('balanced')}
                    className={`py-1 px-1.5 rounded text-[10.5px] font-medium transition-colors ${
                      gpuUtilizationMode === 'balanced'
                        ? 'bg-[#172336] text-[#8cecff] border border-[var(--studio-accent)]/45'
                        : 'text-[#9aa3b5] hover:text-[#f5f5f8] border border-transparent'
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
                    onClick={() => onChangeGpuUtilizationMode('max-gpu')}
                    className={`py-1 px-1.5 rounded text-[10.5px] font-semibold transition-colors ${
                      gpuUtilizationMode === 'max-gpu'
                        ? 'bg-amber-500/18 text-amber-200 border border-amber-400/55'
                        : 'text-[#9aa3b5] hover:text-[#f5f5f8] border border-transparent'
                    }`}
                  >
                    Max 100%
                  </button>
                </div>
                <p className="text-[10.5px] text-[#8d96aa] leading-relaxed">
                  {gpuUtilizationMode === 'max-gpu'
                    ? 'Parallel hardware decode & multi-slice NVENC/AMF/QSV encoding for shortest render time.'
                    : 'Single hardware pass with lower GPU queue depth for smooth multitasking.'}
                </p>
              </div>
            )}
          </div>

          {/* RAM & GPU Memory Guard */}
          <div data-testid="export-memory-guard-card" className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#f5f5f8]">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
                <span>Memory Guard</span>
              </div>
              <span className="text-[10px] font-mono text-emerald-300">Disk-Streamed</span>
            </div>

            <div
              className="grid grid-cols-3 gap-1 bg-[#070a10] p-0.5 rounded-lg border border-[rgba(234,241,255,0.09)]"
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
                    onClick={() => onChangeGuardSensitivity(level)}
                    className={`py-1 px-1.5 rounded text-[10.5px] font-medium transition-colors ${
                      active
                        ? level === 'aggressive'
                          ? 'bg-emerald-500/18 text-emerald-200 border border-emerald-400/50'
                          : level === 'standard'
                            ? 'bg-[var(--studio-accent)]/15 text-[#8cecff] border border-[var(--studio-accent)]/45'
                            : 'bg-amber-500/15 text-amber-200 border border-amber-400/45'
                        : 'text-[#9aa3b5] hover:text-[#f5f5f8] border border-transparent'
                    }`}
                  >
                    {prof.label}
                  </button>
                );
              })}
            </div>

            <p className="text-[10.5px] text-[#8d96aa] leading-relaxed">
              {activeGuardProfile.description}
            </p>

            {serverMemory && (
              <div className="space-y-1.5 pt-1">
                <div className="flex items-center justify-between text-[10.5px] font-mono tabular-nums">
                  <span className="text-[#c5cde0]">
                    RAM {(serverMemory.usedMb / 1024).toFixed(1)}/
                    {(serverMemory.totalMb / 1024).toFixed(1)} GB
                  </span>
                  <span className="text-emerald-300">
                    {(serverMemory.freeMb / 1024).toFixed(1)} GB free
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-[#070a10] border border-[rgba(234,241,255,0.08)] overflow-hidden">
                  <div
                    className="h-full bg-emerald-400 transition-all duration-300"
                    style={{
                      width: `${Math.min(100, Math.max(4, Math.round(serverMemory.usedRatio * 100)))}%`,
                    }}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Target File Size Cap Solver */}
          <div
            data-testid="video-export-size-solver"
            className="pt-3.5 border-t border-[rgba(234,241,255,0.09)] space-y-2"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10.5px] font-mono uppercase tracking-wider text-[#9aa3b5]">
                Target Size Solver
              </span>
              <span className="text-[10px] font-mono tabular-nums text-[#74b9ff]">
                {Math.round(summary.totalDurationSec > 0 ? summary.totalDurationSec : 30)}s clip
              </span>
            </div>
            <div className="grid grid-cols-4 gap-1 bg-[#070a10] p-0.5 rounded-lg border border-[rgba(234,241,255,0.09)]">
              {[10, 25, 50, 100].map((mb) => (
                <button
                  key={mb}
                  type="button"
                  disabled={isBusy}
                  data-testid={`video-export-size-cap-${mb}`}
                  onClick={() => setTargetSizeMb(mb)}
                  className={`py-1 rounded text-[10px] font-mono tabular-nums transition-colors ${
                    targetSizeMb === mb
                      ? 'bg-[#172336] text-[#8cecff] border border-[#2d8ceb]/65 font-semibold'
                      : 'text-[#9aa3b5] hover:text-[#f5f5f8] border border-transparent'
                  }`}
                >
                  {mb}MB
                </button>
              ))}
            </div>
            <div className="flex items-center justify-between gap-2 text-[10.5px] font-mono tabular-nums">
              <span className="text-[#cbd3e3] truncate">
                <strong className="text-[var(--studio-accent-strong)]">{sizeSolution.videoBitrateMbps} Mbps</strong> ·{' '}
                {sizeSolution.recommendedResolution.toUpperCase()} {sizeSolution.recommendedFps}p
              </span>
              <button
                type="button"
                disabled={isBusy}
                data-testid="video-export-apply-size-btn"
                onClick={() => {
                  setResolutionId(sizeSolution.recommendedResolution);
                  setFps(sizeSolution.recommendedFps);
                  setBitrateMbps(Math.max(4, Math.min(120, Math.round(sizeSolution.videoBitrateMbps))));
                }}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[var(--studio-accent)] hover:bg-[#3a8ff2] text-white text-[10px] font-sans font-semibold transition-colors shrink-0 disabled:opacity-45"
              >
                <Zap className="w-2.5 h-2.5" aria-hidden="true" />
                <span>Apply Cap</span>
              </button>
            </div>
          </div>

          {/* Preflight Export Advisor & 1-Click Auto-Optimize */}
          <div
            data-testid="video-export-preflight-advisor"
            className="pt-3.5 border-t border-[rgba(234,241,255,0.09)] space-y-2"
          >
            <div className="flex items-center justify-between gap-2">
              <span
                className={`text-[10.5px] font-semibold ${
                  preflightReport.status === 'optimal'
                    ? 'text-emerald-300'
                    : preflightReport.status === 'warn'
                      ? 'text-amber-300'
                      : 'text-[#74b9ff]'
                }`}
              >
                {preflightReport.headline}
              </span>
              {preflightReport.canAutoOptimize && (
                <button
                  type="button"
                  disabled={isBusy}
                  data-testid="video-export-auto-optimize-btn"
                  onClick={handleApplyPreflightAutoOptimize}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[var(--studio-accent)] hover:bg-[#3a8ff2] text-white text-[10px] font-semibold transition-colors shrink-0 disabled:opacity-45"
                >
                  <Zap className="w-2.5 h-2.5" aria-hidden="true" />
                  <span>Auto-Optimize</span>
                </button>
              )}
            </div>
            {preflightReport.issues.length > 0 ? (
              <div className="space-y-1.5">
                {preflightReport.issues.slice(0, 2).map((issue) => (
                  <div
                    key={issue.id}
                    className="text-[10.5px] leading-snug text-[#9aa3b5]"
                  >
                    <span className="text-[#e6ecf8] font-medium">{issue.title}</span> — {issue.detail}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[10.5px] text-[#8d96aa] leading-snug">
                Hardware encoder, resolution, and bitrate are balanced for fast CFR delivery.
              </p>
            )}
          </div>

          {job && onOpenVideoEditor && (
            <button
              type="button"
              disabled={isBusy}
              onClick={onOpenVideoEditor}
              className="mt-auto pt-2 text-[11px] text-[#8d96aa] hover:text-[#f5f5f8] inline-flex items-center gap-1.5 self-start transition-colors disabled:opacity-45"
            >
              <Layers className="w-3 h-3 text-[#74b9ff]" />
              <span>Edit sequence in Video Studio</span>
            </button>
          )}
        </div>

        {/* COLUMN 3: REDESIGNED RENDER MONITOR — HERO ETA & LIVE TELEMETRY */}
        <div className="lg:col-span-5 p-5 bg-[#07090f] lg:overflow-y-auto studio-scroll flex flex-col gap-4">
          {/* 1. HERO ETA & PROGRESS HEADER */}
          <div
            data-testid={
              isBusy
                ? 'video-sequence-export-progress'
                : status === 'done'
                  ? 'video-sequence-export-done'
                  : undefined
            }
            className="space-y-3"
          >
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-[10.5px] font-mono uppercase tracking-[0.12em] text-[#8d96aa]">
                {isBusy
                  ? 'Estimated Time Remaining'
                  : status === 'done'
                    ? 'Render Complete'
                    : status === 'error'
                      ? 'Export Interrupted'
                      : status === 'cancelled'
                        ? 'Export Cancelled'
                        : 'Estimated Render Time'}
              </span>
              <span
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
                  ? `${progressPct.toFixed(1)}%`
                  : status === 'done'
                    ? '100%'
                    : status === 'error'
                      ? 'ERROR'
                      : status === 'cancelled'
                        ? 'STOPPED'
                        : !job
                          ? 'NO SOURCE'
                          : 'READY'}
              </span>
            </div>

            {/* Dominant ETA / Completion Readout */}
            <div className="flex items-end justify-between gap-3">
              <div className="min-w-0">
                <div
                  data-testid="video-export-eta-readout"
                  className={`text-[28px] leading-tight font-mono tabular-nums font-semibold tracking-tight ${
                    status === 'done'
                      ? 'text-emerald-300'
                      : status === 'error'
                        ? 'text-red-300'
                        : !job
                          ? 'text-[#7e879c]'
                          : 'text-[#f5f5f8]'
                  }`}
                >
                  {isBusy
                    ? formatEtaRemaining(liveStatus?.etaSec ?? null)
                    : status === 'done'
                      ? `${displayElapsed.toFixed(1)}s total`
                      : status === 'error'
                        ? 'Render failed'
                        : status === 'cancelled'
                          ? 'Cancelled'
                          : !job
                            ? 'Awaiting Video'
                            : `~${preExportEtaCopy}`}
                </div>
                <div className="mt-1 flex items-center gap-1.5 text-xs text-[#9aa3b5] min-w-0">
                  {isBusy ? (
                    <>
                      <Loader2
                        className="w-3.5 h-3.5 text-[var(--studio-accent-strong)] animate-spin shrink-0"
                        aria-hidden="true"
                      />
                      <span className="truncate text-[#d5deef]">{activeMessage}</span>
                    </>
                  ) : status === 'done' ? (
                    <>
                      <CheckCircle2
                        className="w-3.5 h-3.5 text-emerald-400 shrink-0"
                        aria-hidden="true"
                      />
                      <span className="truncate text-[#d5deef]" title={displayFilename}>
                        {displayFilename}
                      </span>
                    </>
                  ) : status === 'error' ? (
                    <>
                      <AlertCircle
                        className="w-3.5 h-3.5 text-red-400 shrink-0"
                        aria-hidden="true"
                      />
                      <span className="truncate text-red-200">{errorMessage}</span>
                    </>
                  ) : (
                    <>
                      <Clock className="w-3.5 h-3.5 text-[#74b9ff] shrink-0" aria-hidden="true" />
                      <span className="truncate">
                        {targetDims.width}×{targetDims.height} @ {fps} fps ·{' '}
                        {formatSpec.shortLabel} · ~{formatExportFileSize(preEstimate.estimatedOutputBytes)}
                      </span>
                    </>
                  )}
                </div>
              </div>
              {isBusy && liveStatus?.activeSegmentLabel && (
                <span className="text-[11px] font-mono text-[#74b9ff] shrink-0 pb-0.5">
                  {liveStatus.activeSegmentLabel}
                </span>
              )}
            </div>

            {/* Crisp Full-Width Progress Bar */}
            <div className="h-2 w-full rounded-full bg-[rgba(234,241,255,0.08)] overflow-hidden">
              <div
                className={`h-full transition-[width] duration-300 ${
                  status === 'done'
                    ? 'bg-emerald-400'
                    : status === 'error'
                      ? 'bg-red-500/80'
                      : 'bg-gradient-to-r from-[#2d8ceb] to-[#00d8ff]'
                }`}
                style={{ width: `${progressPct}%` }}
              />
            </div>

            {/* Error Alert Detail (if full message was truncated above) */}
            {status === 'error' && errorMessage && (
              <div
                role="alert"
                className="p-2.5 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-200 leading-relaxed"
              >
                {errorMessage}
              </div>
            )}

            {/* Direct Disk-Stream Download Action on Complete */}
            {status === 'done' && displayDownloadUrl && (
              <div className="pt-0.5">
                <a
                  href={displayDownloadUrl}
                  download={displayFilename}
                  data-testid="video-sequence-download-link"
                  className="inline-flex items-center justify-center gap-2 w-full py-2 px-3.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/50 text-xs font-semibold text-emerald-100 transition-colors"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    Download .{formatSpec.extension.toUpperCase()} (
                    {formatExportFileSize(displayOutputBytes)})
                  </span>
                </a>
              </div>
            )}
          </div>

          {/* 2. 4-STAGE PIPELINE STEPPER */}
          <div
            data-testid="video-export-stage-rail"
            className="grid grid-cols-4 border-y border-[rgba(234,241,255,0.09)] py-2.5"
          >
            {PIPELINE_STAGES.map((stage, idx) => {
              const isCompleted = status === 'done' || (activeStageIdx > idx && status !== 'error');
              const isCurrent = isBusy && activeStageIdx === idx;
              return (
                <div key={stage.id} className="flex items-center gap-1.5 min-w-0">
                  <span
                    className={`w-4 h-4 rounded-full flex items-center justify-center text-[10px] font-mono shrink-0 border ${
                      isCompleted
                        ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-300'
                        : isCurrent
                          ? 'bg-[var(--studio-accent)]/15 border-[var(--studio-accent)] text-[var(--studio-accent-strong)]'
                          : 'bg-transparent border-[rgba(234,241,255,0.16)] text-[#687287]'
                    }`}
                  >
                    {isCompleted ? <Check className="w-2.5 h-2.5" /> : idx + 1}
                  </span>
                  <span
                    className={`text-[11px] truncate ${
                      isCompleted
                        ? 'text-emerald-200 font-medium'
                        : isCurrent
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

          {/* 3. LIVE EXPORT DETAILS GRID (2×3 HAIRLINE TELEMETRY MATRIX) */}
          <div
            data-testid="video-export-details-grid"
            className="grid grid-cols-3 rounded-[6px] border border-[rgba(234,241,255,0.09)] bg-[#0a0e16] overflow-hidden"
          >
            <div className="p-2.5 border-r border-b border-[rgba(234,241,255,0.08)]">
              <span className="block text-[9.5px] font-mono uppercase tracking-wider text-[#7e879c]">
                Elapsed
              </span>
              <span className="mt-0.5 block text-[13px] font-mono tabular-nums font-semibold text-[#f5f5f8]">
                {displayElapsed > 0 && displayElapsed < 60
                  ? `${displayElapsed.toFixed(1)}s`
                  : formatElapsedClock(displayElapsed)}
              </span>
              <span className="block text-[10px] font-mono tabular-nums text-[#7e879c]">
                Clip{' '}
                {formatElapsedClock(
                  liveStatus && liveStatus.totalDurationSec > 0
                    ? liveStatus.totalDurationSec
                    : summary.totalDurationSec
                )}
              </span>
            </div>

            <div className="p-2.5 border-r border-b border-[rgba(234,241,255,0.08)]">
              <span className="block text-[9.5px] font-mono uppercase tracking-wider text-[#7e879c]">
                Frames
              </span>
              <span className="mt-0.5 block text-[13px] font-mono tabular-nums font-semibold text-[#f5f5f8] truncate">
                {job ? displayRenderedFrames.toLocaleString() : '—'}
              </span>
              <span className="block text-[10px] font-mono tabular-nums text-[#7e879c] truncate">
                {job ? `of ${displayTotalFrames.toLocaleString()}` : 'Select video file'}
              </span>
            </div>

            <div className="p-2.5 border-b border-[rgba(234,241,255,0.08)]">
              <span className="block text-[9.5px] font-mono uppercase tracking-wider text-[#7e879c]">
                Encode Speed
              </span>
              <span className="mt-0.5 block text-[13px] font-mono tabular-nums font-semibold text-[var(--studio-accent-strong)]">
                {isBusy || status === 'done'
                  ? displaySpeedX > 0
                    ? `${displaySpeedX.toFixed(2)}×`
                    : '—'
                  : `~${preEstimate.expectedSpeedX.toFixed(1)}×`}
              </span>
              <span className="block text-[10px] font-mono tabular-nums text-[#7e879c]">
                {isBusy || status === 'done'
                  ? displayFps > 0
                    ? `${Math.round(displayFps)} fps`
                    : `${fps} fps target`
                  : `${fps} fps target`}
              </span>
            </div>

            <div className="p-2.5 border-r border-[rgba(234,241,255,0.08)]">
              <span className="block text-[9.5px] font-mono uppercase tracking-wider text-[#7e879c]">
                Bitrate
              </span>
              <span className="mt-0.5 block text-[13px] font-mono tabular-nums font-semibold text-[#f5f5f8]">
                {isBusy || status === 'done'
                  ? displayBitrate
                    ? formatBitrateKbps(displayBitrate)
                    : `${bitrateMbps}.0 Mbps`
                  : `${bitrateMbps}.0 Mbps`}
              </span>
              <span className="block text-[10px] font-mono text-[#7e879c]">
                {isBusy
                  ? 'Live stream'
                  : status === 'done' && displayBitrate
                    ? 'Avg encoded'
                    : 'Target VBR'}
              </span>
            </div>

            <div className="p-2.5 border-r border-[rgba(234,241,255,0.08)]">
              <span className="block text-[9.5px] font-mono uppercase tracking-wider text-[#7e879c]">
                Output Size
              </span>
              <span className="mt-0.5 block text-[13px] font-mono tabular-nums font-semibold text-[#f5f5f8] truncate">
                {!job
                  ? '—'
                  : displayOutputBytes > 0
                    ? formatExportFileSize(displayOutputBytes)
                    : `~${formatExportFileSize(displayEstTotalBytes)}`}
              </span>
              <span className="block text-[10px] font-mono tabular-nums text-[#7e879c] truncate">
                {!job
                  ? 'Awaiting source'
                  : displayOutputBytes > 0 && status !== 'done'
                    ? `est. ${formatExportFileSize(displayEstTotalBytes)}`
                    : status === 'done'
                      ? 'Finalized on disk'
                      : 'Estimated total'}
              </span>
            </div>

            <div className="p-2.5">
              <span className="block text-[9.5px] font-mono uppercase tracking-wider text-[#7e879c]">
                Pipeline
              </span>
              <span
                className="mt-0.5 block text-[12.5px] font-mono font-semibold text-[#f5f5f8] truncate"
                title={displayEncoder}
              >
                {activeBackend === 'cpu' ? 'CPU' : activeBackend.toUpperCase()} ·{' '}
                {displayWorkers > 1 ? `${displayWorkers}×` : '1×'}
              </span>
              <span className="block text-[10px] font-mono text-[#7e879c] truncate">
                {gpuUtilizationMode === 'max-gpu' ? 'Max GPU Turbo' : 'Balanced'}
              </span>
            </div>
          </div>

          {/* 4. PARALLEL GPU SLICES / CLIP SEGMENTS (Shown when server spawns parallel slices/clips) */}
          {liveStatus && liveStatus.slices.length > 0 && (
            <div data-testid="video-export-slices-panel" className="space-y-2">
              <div className="flex items-center justify-between text-[10.5px] font-mono uppercase tracking-wider text-[#8d96aa]">
                <span>Active GPU Workers ({liveStatus.slices.length})</span>
                <span className="tabular-nums text-[#74b9ff]">
                  {liveStatus.slices.filter((s) => s.done).length}/{liveStatus.slices.length} done
                </span>
              </div>
              <div className="space-y-1.5">
                {liveStatus.slices.map((slice) => (
                  <div key={slice.index} className="space-y-1">
                    <div className="flex items-center justify-between text-[10.5px] font-mono tabular-nums">
                      <span className="text-[#cbd5e8]">{slice.label}</span>
                      <span className="text-[#8d96aa]">
                        {slice.fps > 0 ? `${Math.round(slice.fps)} fps · ` : ''}
                        {slice.speedX > 0 ? `${slice.speedX.toFixed(1)}× · ` : ''}
                        <strong className={slice.done ? 'text-emerald-300' : 'text-[var(--studio-accent-strong)]'}>
                          {Math.round(slice.progressPct)}%
                        </strong>
                      </span>
                    </div>
                    <div className="h-1 w-full rounded-full bg-[rgba(234,241,255,0.08)] overflow-hidden">
                      <div
                        className={`h-full transition-[width] duration-200 ${
                          slice.done ? 'bg-emerald-400' : 'bg-[#2d8ceb]'
                        }`}
                        style={{ width: `${Math.min(100, Math.max(0, slice.progressPct))}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 5. BATCH RENDER QUEUE (Multi-Format & Social Delivery Bundle) */}
          <div
            data-testid="video-export-render-queue-panel"
            className="pt-3 border-t border-[rgba(234,241,255,0.09)] space-y-2"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-mono uppercase tracking-wider text-[#9aa3b5]">
                Render Queue ({renderQueue.length})
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={!job || isBusy}
                  data-testid="video-export-add-queue-btn"
                  onClick={handleAddCurrentToQueue}
                  className="px-2 py-0.5 rounded-md bg-[#121c2c] hover:bg-[#192840] disabled:opacity-40 border border-[#2d8ceb]/50 text-[10px] font-medium text-[#d8ecff] inline-flex items-center gap-1 transition-colors"
                >
                  <ListPlus className="w-3 h-3 text-[var(--studio-accent-strong)]" />
                  <span>+ Queue</span>
                </button>
                <button
                  type="button"
                  disabled={!job || isBusy}
                  data-testid="video-export-social-bundle-btn"
                  onClick={handleAddSocialBundleToQueue}
                  title="Queue 16:9 YouTube, 9:16 TikTok/Reels, and 1:1 Square exports in one click"
                  className="px-2 py-0.5 rounded-md bg-[#141724] hover:bg-[#1d2236] disabled:opacity-40 border border-indigo-400/40 text-[10px] font-medium text-indigo-200 inline-flex items-center gap-1 transition-colors"
                >
                  <Sparkles className="w-3 h-3 text-indigo-300" />
                  <span>+ Social Bundle</span>
                </button>
                {queueSummary.done > 0 && !isBusy && (
                  <button
                    type="button"
                    onClick={() => setRenderQueue((prev) => clearCompletedRenderQueueItems(prev))}
                    className="px-1.5 py-0.5 rounded-md text-[10px] text-[#8d96aa] hover:text-white"
                  >
                    Clear Done
                  </button>
                )}
              </div>
            </div>

            {renderQueue.length === 0 ? (
              <p className="text-[10.5px] text-[#7e879c]">
                Queue multiple formats or add a 1-click Social Bundle (16:9 + 9:16 + 1:1) to batch render sequentially.
              </p>
            ) : (
              <div className="space-y-1 max-h-56 overflow-y-auto studio-scroll pr-0.5">
                {renderQueue.map((item, idx) => (
                  <div
                    key={item.id}
                    data-testid={`video-export-queue-item-${idx}`}
                    className={`px-2 py-1.5 rounded-md border text-[10.5px] flex items-center justify-between gap-2 ${
                      item.status === 'rendering'
                        ? 'bg-[#101c2d] border-[#2d8ceb]/70 text-white'
                        : item.status === 'done'
                          ? 'bg-emerald-950/30 border-emerald-500/40 text-emerald-100'
                          : item.status === 'error'
                            ? 'bg-rose-950/30 border-rose-500/40 text-rose-200'
                            : 'bg-[#070a10] border-[rgba(234,241,255,0.09)] text-[#cbd5e8]'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="font-medium truncate">{item.label}</div>
                      <div className="text-[9.5px] font-mono text-[#8d96aa] truncate">
                        {item.width}×{item.height} · {item.fps}fps · {item.bitrateMbps}Mbps
                        {item.status === 'rendering' ? ` · ${Math.round(item.progressPct)}%` : ''}
                        {item.status === 'done' ? ' · Done' : ''}
                        {item.status === 'error' ? ` · ${item.errorMessage || 'Error'}` : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-0.5 shrink-0">
                      {item.status === 'done' && item.downloadUrl && (
                        <a
                          href={item.downloadUrl}
                          download={item.outputFilename || `${item.label}.mp4`}
                          className="p-1 rounded-md text-emerald-300 hover:bg-emerald-500/20"
                          title="Download rendered file"
                        >
                          <Download className="w-3 h-3" />
                        </a>
                      )}
                      {item.status === 'queued' && !isBusy && (
                        <>
                          <button
                            type="button"
                            onClick={() => setRenderQueue((prev) => moveRenderQueueItem(prev, item.id, 'up'))}
                            disabled={idx === 0}
                            className="p-0.5 text-[#8d96aa] hover:text-white disabled:opacity-25"
                            title="Move up"
                          >
                            <ArrowUp className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setRenderQueue((prev) => moveRenderQueueItem(prev, item.id, 'down'))}
                            disabled={idx === renderQueue.length - 1}
                            className="p-0.5 text-[#8d96aa] hover:text-white disabled:opacity-25"
                            title="Move down"
                          >
                            <ArrowDown className="w-3 h-3" />
                          </button>
                        </>
                      )}
                      {!isBusy && (
                        <button
                          type="button"
                          onClick={() => setRenderQueue((prev) => removeRenderQueueItem(prev, item.id))}
                          className="p-0.5 text-[#8d96aa] hover:text-rose-300"
                          title="Remove from queue"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 6. LIVE RENDER ACTIVITY LOG / PREFLIGHT DETAILS */}
          <div
            data-testid="video-export-activity-log"
            className="mt-auto pt-3 border-t border-[rgba(234,241,255,0.09)] space-y-1.5"
          >
            <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider text-[#7e879c]">
              <span>{recentEvents.length > 0 ? 'Render Activity' : 'Preflight Spec'}</span>
              <span className="text-[#9aa3b5] truncate max-w-[60%]">{displayEncoder}</span>
            </div>

            {recentEvents.length > 0 ? (
              <div className="space-y-1 font-mono text-[10.5px] tabular-nums">
                {recentEvents.map((ev, idx) => (
                  <div
                    key={`${ev.elapsedSec}-${idx}`}
                    className="flex items-baseline gap-2 text-[#a7b1c4]"
                  >
                    <span className="text-[#647088] shrink-0">
                      {formatEventTimestamp(ev.elapsedSec)}
                    </span>
                    <span className="truncate">{ev.message}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[11px] text-[#8d96aa] leading-relaxed">
                Direct FFmpeg render with live frame telemetry, real-time ETA countdown, color
                grading, and transitions ({summary.transitionNames.join(', ') || 'Direct Cut'}).
              </p>
            )}
          </div>
        </div>
      </div>

      {/* PINNED FOOTER ACTION BAR */}
      <div className="px-4 py-2.5 border-t border-[rgba(234,241,255,0.1)] bg-[#090b10] flex items-center justify-between gap-3 shrink-0">
        <div className="hidden sm:flex items-center gap-2 text-[11px] font-mono tabular-nums text-[#8d96aa] min-w-0">
          <span className="truncate text-[#cbd3e3]" title={displayFilename}>
            {displayFilename}
          </span>
          <span className="text-[#4a5468]">·</span>
          <span className="text-[var(--studio-accent-strong)] whitespace-nowrap">{displayEncoder}</span>
          <span className="text-[#4a5468]">·</span>
          <span className="text-[#9aa3b5] whitespace-nowrap">
            {isBusy
              ? formatEtaRemaining(liveStatus?.etaSec ?? null)
              : status === 'done' && displayOutputBytes > 0
                ? formatExportFileSize(displayOutputBytes)
                : `~${formatExportFileSize(preEstimate.estimatedOutputBytes)}`}
          </span>
        </div>
        <div className="flex items-center justify-end gap-2 ml-auto shrink-0">
          {isBusy ? (
            <button
              type="button"
              data-testid="video-sequence-cancel-export-btn"
              onClick={() => void handleCancel()}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium text-red-200 hover:text-white bg-red-500/12 hover:bg-red-500/22 border border-red-400/40 rounded-lg transition-colors"
            >
              <Square className="w-3 h-3 fill-current" aria-hidden="true" />
              <span>Cancel Export</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-1.5 text-xs font-medium text-[#a0a5b4] hover:text-[#f5f5f8] transition-colors"
              >
                Close
              </button>
              {queueSummary.queued > 0 && (
                <button
                  type="button"
                  disabled={!job}
                  data-testid="video-export-run-queue-btn"
                  onClick={() => void handleRunRenderQueue()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 rounded-lg transition-colors whitespace-nowrap"
                >
                  <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                  <span>Render Queue ({queueSummary.queued})</span>
                </button>
              )}
              <button
                type="button"
                disabled={!job}
                data-testid="video-sequence-start-export-btn"
                onClick={() => void handleStartSequenceExport()}
                className="inline-flex items-center gap-2 px-4 py-1.5 text-xs font-bold text-white bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-strong)] disabled:opacity-40 disabled:pointer-events-none rounded-lg transition-colors whitespace-nowrap"
              >
                <Film className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {!job
                    ? 'Select a Video File First'
                    : status === 'done'
                      ? `Re-Export ${formatSpec.shortLabel}`
                      : `Export Video (${formatSpec.shortLabel})`}
                </span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
